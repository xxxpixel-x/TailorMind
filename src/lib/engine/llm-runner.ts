import { ASSET_BY_ID } from "@/lib/asset-catalog";
import { styleSourceText } from "@/data/kb-style-lexicon";
import type { AssetCategory } from "@/lib/asset-catalog";
import { designerHandoff } from "@/lib/engine/requirements-builder";
import { validateDesignAgainstKG } from "@/lib/craft-kg-validator";
import {
  AGENT_OPENAI_TOOLS,
  retrieveSimilarCasesTool,
  searchBodyRulesTool,
  searchCraftsTool,
  searchFabricsTool,
  searchPatternsTool,
  searchStyleLexiconTool,
} from "@/lib/kb-tools";
import { clientApiKey, endpointPath, parseClientEndpoint } from "@/lib/safe-endpoint";
import { buildPatternRoomTechPack } from "@/lib/tech-pack-builder";
import { verifyRequirementCoverage } from "@/lib/verifier";
import type {
  BusinessMode,
  CraftAsset,
  DesignDirectionOption,
  EightFieldTranslation,
  FabricAsset,
  FollowUpQuestion,
  HistoricalCaseAsset,
  LiangYiPlanPackage,
  PatternAsset,
  RequirementItem,
  ToolCallTraceStep,
  VisualPromptSlot,
} from "@/lib/types";

export interface CustomLlmConfig {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  localOnly?: boolean;
}

export interface ConversationInputTurn {
  role: "advisor" | "agent";
  content: string;
}

export interface AgentRunResponse {
  plan: LiangYiPlanPackage;
  advisorReply: string;
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 5);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
}

// 资产白名单守卫：拦截大模型编造或跨类错用的资产编号，只放行 ASSET_BY_ID 中已登记的资产。
export function sanitizeLlmAssetId(
  id: unknown,
  allowedCategories?: AssetCategory[]
): string | undefined {
  if (typeof id !== "string") return undefined;
  const clean = id.trim();
  if (!clean) return undefined;
  const asset = ASSET_BY_ID.get(clean);
  if (!asset) return undefined;
  if (allowedCategories && !allowedCategories.includes(asset.category)) return undefined;
  return clean;
}

export async function runLiveLlmAgent(params: {
  mode: BusinessMode;
  conversation: ConversationInputTurn[];
  customConfig?: CustomLlmConfig;
  fallback: AgentRunResponse;
}): Promise<AgentRunResponse> {
  const { mode, conversation, customConfig, fallback } = params;

  const ownKey = clientApiKey(customConfig);
  const apiKey = ownKey || process.env.LIANGYI_LLM_API_KEY?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
  const clientBase = ownKey && customConfig?.baseUrl !== undefined
    ? parseClientEndpoint(customConfig.baseUrl)
    : undefined;
  const model = (
    (ownKey && customConfig?.model) ||
    process.env.LIANGYI_LLM_MODEL ||
    "deepseek-chat"
  ).trim();

  if (customConfig?.localOnly || !apiKey) {
    return fallback;
  }

  try {
    const localStyles = fallback.plan.requirements.filter(r => r.needsDesignerApproval !== undefined);
    const hasStyles = localStyles.length > 0;
    const base = clientBase ?? new URL(process.env.LIANGYI_LLM_BASE_URL?.trim() || "https://api.deepseek.com/v1");
    const endpoint = endpointPath(base, "chat/completions");
    const systemPrompt = `你是上海服装集团「衣语 TailorMind」海派定制 AI 企划助手。
请严格遵守：
1. 先调用工具检索体型/外搭规则库（search_body_rules）与版型/面料/工艺/案例库，再输出方案，严禁编造资产编号。
2. 把客户原话拆成逐条 RequirementItem[]，每条必须附 sourceSpan（原话精确子串），状态只能是「已落实 / 推断 / 待追问」之一。
3. 责任归属必须准确：体型放量归「制版师」（超出上服6案例的通用体型规则标 needsMasterApproval: true）；场合与外搭领型确认归「顾问」；审美方向归「设计师」；颜色未提时【色彩】必须写「无特殊需求」，绝不擅自定色。
4. 追问只问改变方案的缺口或冲突，已答过的不问，最多 3 个。
5. 三个方向（A · 稳妥 / B · 一处亮点 / C · 简洁现代）必须全部满足硬要求，卖点写成 3 条针对本客户的短句，绝不出现与场景无关的商务套话。
6. 遇到风格词必须先调用 search_style_lexicon。只用词典给出的大白话选项追问，先问主调取舍。未收录时只请客户看三个方向，严禁编造或借用无关资产编号。记录客户点选原文 customerPick，未经核准或没有对应资产时标记 needsDesignerApproval。
当前模式：${mode === "uniform" ? "团体职业服" : "海派高级私定"}。`;

    const messages: Record<string, unknown>[] = [
      { role: "system", content: systemPrompt },
      ...conversation.map((t) => ({
        role: t.role === "advisor" ? "user" : "assistant",
        content: t.content,
      })),
    ];

    const liveTraces: ToolCallTraceStep[] = [];
    const collectedPatterns = new Map<string, PatternAsset>();
    const collectedFabrics = new Map<string, FabricAsset>();
    const collectedCrafts = new Map<string, CraftAsset>();
    const collectedCases = new Map<string, HistoricalCaseAsset>();

    for (let round = 0; round < 3; round++) {
      const res = await fetch(endpoint, {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          tools: AGENT_OPENAI_TOOLS,
          tool_choice: round === 0 && hasStyles
            ? { type: "function", function: { name: "search_style_lexicon" } }
            : round === 0 ? "required" : "auto",
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!res.ok) throw new Error(`LLM Tool Round ${round + 1} HTTP ${res.status}`);
      const data = await res.json();
      const assistantMsg = data?.choices?.[0]?.message;
      const toolCalls = assistantMsg?.tool_calls;
      if (!Array.isArray(toolCalls) || toolCalls.length === 0) break;

      messages.push(assistantMsg);
      for (const tc of toolCalls) {
        const fnName = tc?.function?.name as string;
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc?.function?.arguments || "{}");
        } catch {
          parsedArgs = {};
        }

        const tTool = Date.now();
        let toolOutput: unknown = [];
        let matchedIds: string[] = [];

        if (fnName === "search_style_lexicon") {
          const args = { rawText: fallback.plan.customerInput, mode };
          const hits = searchStyleLexiconTool(args);
          parsedArgs = args;
          toolOutput = hits;
          matchedIds = hits.map(s => s.isFallback ? s.name : s.styleId);
        } else if (fnName === "search_body_rules") {
          const r = searchBodyRulesTool({
            rawText: conversation.map((c) => c.content).join(" "),
            bodyOrOccasionKeywords: (parsedArgs.bodyOrOccasionKeywords as string[]) || [],
          });
          toolOutput = r;
          matchedIds = r.map((x) => x.id);
        } else if (fnName === "search_patterns") {
          const r = searchPatternsTool({
            mode: (parsedArgs.mode as BusinessMode) || mode,
            keywords: (parsedArgs.keywords as string[]) || [],
            bodyOrRoleSignals: (parsedArgs.bodyOrRoleSignals as string[]) || [],
          });
          r.forEach((x) => collectedPatterns.set(x.id, x));
          toolOutput = r;
          matchedIds = r.map((x) => x.id);
        } else if (fnName === "search_fabrics") {
          const r = searchFabricsTool({
            mode: (parsedArgs.mode as BusinessMode) || mode,
            keywords: (parsedArgs.keywords as string[]) || [],
            requireHighWrinkleResistance: Boolean(parsedArgs.requireHighWrinkleResistance),
          });
          r.forEach((x) => collectedFabrics.set(x.id, x));
          toolOutput = r;
          matchedIds = r.map((x) => x.id);
        } else if (fnName === "search_crafts") {
          const r = searchCraftsTool({
            mode: (parsedArgs.mode as BusinessMode) || mode,
            keywords: (parsedArgs.keywords as string[]) || [],
            subtleViOrTrim: Boolean(parsedArgs.subtleViOrTrim),
          });
          r.forEach((x) => collectedCrafts.set(x.id, x));
          toolOutput = r;
          matchedIds = r.map((x) => x.id);
        } else if (fnName === "retrieve_similar_cases") {
          const r = retrieveSimilarCasesTool({
            mode: (parsedArgs.mode as BusinessMode) || mode,
            keywords: (parsedArgs.keywords as string[]) || [],
          });
          r.forEach((x) => collectedCases.set(x.id, x));
          toolOutput = r;
          matchedIds = r.map((x) => x.id);
        }

        liveTraces.push({
          stepIndex: liveTraces.length + 1,
          toolName: fnName as ToolCallTraceStep["toolName"],
          toolLabel: `调用 ${fnName}`,
          inputArgs: parsedArgs,
          matchedAssetIds: matchedIds,
          resultSummary: `返回 ${matchedIds.join("、") || "0 条"}`,
          durationMs: Date.now() - tTool,
          timestamp: nowTimeStr(),
        });

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolOutput, (_key, value) => value instanceof RegExp ? value.source : value),
        });
      }
    }

    if (hasStyles && liveTraces[0]?.toolName !== "search_style_lexicon") return fallback;

    const synthesisPrompt = `请仅输出严格 JSON（不加 Markdown 解释），结构如下：
{
  "advisorReply": "一两句简明回复，不用粗体",
  "requirements": [
    {
      "id": "REQ-01",
      "index": 1,
      "rawPhrase": "精简客户说的",
      "sourceSpan": "原话中的精确子串",
      "category": "体型修饰|功能动作|场合礼仪|色彩材质|审美风格|明确禁忌|穿搭结构|团装管理",
      "isHardRequirement": true,
      "priority": 1,
      "solutionAction": "简明具体做法",
      "rationale": "规则来源",
      "ruleOrAssetId": "规则或资产ID",
      "status": "已落实|推断|待追问",
      "ownerRole": "制版师|顾问|设计师|业务人员",
      "needsMasterApproval": false,
      "customerPick": "仅填写客户已经点选的原文，未选时省略",
      "needsDesignerApproval": false
    }
  ],
  "followUpQuestions": [
    { "id": "FQ-1", "question": "具体追问", "whyItMatters": "影响说明", "isConflict": false, "impactRank": 1, "quickAnswers": ["选项1","选项2"], "requirementId": "REQ-01" }
  ],
  "eightFields": {
    "category": "", "structure": "", "collar": "", "fabric": "", "color": "", "patternCraft": "", "lengthRatio": "", "easeAllowance": ""
  },
  "directions": [
    { "id": "classic", "tag": "A · 稳妥", "title": "方向名", "swatches": [{"hex":"#6E1F2B","label":"酒红"},{"hex":"#57202A","label":"同色暗纹"}], "bullets": ["短卖点1","短卖点2","短卖点3"], "patternId": "PAT-SF-02", "fabricId": "FAB-SF-01", "craftId": "CRF-05" },
    { "id": "accent", "tag": "B · 一处亮点", "title": "...", "swatches": [], "bullets": ["","",""], "patternId": "", "fabricId": "" },
    { "id": "modern", "tag": "C · 简洁现代", "title": "...", "swatches": [], "bullets": ["","",""], "patternId": "", "fabricId": "" }
  ],
  "visualPrompts": [
    { "slotId": "design_effect", "seedreamPromptCn": "...", "midjourneyPromptEn": "...", "negativePrompt": "..." },
    { "slotId": "details", "seedreamPromptCn": "...", "midjourneyPromptEn": "...", "negativePrompt": "..." },
    { "slotId": "fabric_pattern", "seedreamPromptCn": "...", "midjourneyPromptEn": "...", "negativePrompt": "..." },
    { "slotId": "lookbook", "seedreamPromptCn": "...", "midjourneyPromptEn": "...", "negativePrompt": "..." }
  ]
}`;

    messages.push({ role: "user", content: synthesisPrompt });
    const tSyn = Date.now();
    const resFinal = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.25,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!resFinal.ok) throw new Error(`LLM Synthesis HTTP ${resFinal.status}`);
    const finalData = await resFinal.json();
    const parsed = extractJsonObject(finalData?.choices?.[0]?.message?.content || "");
    if (!parsed) throw new Error("大模型返回 JSON 解析失败");

    const modelReqs =
      Array.isArray(parsed.requirements) && parsed.requirements.length > 0
        ? (parsed.requirements as RequirementItem[]).map((r, i) => ({
            ...r,
            index: r.index || i + 1,
            id: r.id || `REQ-${String(i + 1).padStart(2, "0")}`,
            ruleOrAssetId: sanitizeLlmAssetId(r.ruleOrAssetId),
            customerPick: typeof r.customerPick === "string" ? r.customerPick : undefined,
            needsDesignerApproval: typeof r.needsDesignerApproval === "boolean" ? r.needsDesignerApproval : undefined,
          }))
        : fallback.plan.requirements;

    // 本地风格条目保存原话、真实资产和点选结果，模型可以补充其余需求。
    let llmReqs = modelReqs;
    const extraIds = new Map<string, string>();
    if (hasStyles) {
      const source = styleSourceText(fallback.plan.customerInput);
      const remaining = new Set(modelReqs);
      llmReqs = fallback.plan.requirements.map(base => {
        const same = [...remaining].find(r => r.rawPhrase === base.rawPhrase || r.sourceSpan === base.sourceSpan);
        if (same) remaining.delete(same);
        return !same || localStyles.includes(base) ? base : { ...same, id: base.id, index: base.index };
      });
      for (const req of remaining) {
        if (!req.sourceSpan || !source.includes(req.sourceSpan)) continue;
        if (req.category === "审美风格" && localStyles.some(s =>
          req.sourceSpan.includes(s.sourceSpan) || s.sourceSpan.includes(req.sourceSpan))) continue;
        const index = llmReqs.length + 1;
        const id = "REQ-" + String(index).padStart(2, "0");
        extraIds.set(req.id, id);
        llmReqs.push({ ...req, id, index });
      }
    }
    const reqIds = new Set(llmReqs.map((r) => r.id));
    const parsedFollowUps = Array.isArray(parsed.followUpQuestions)
      ? (parsed.followUpQuestions as FollowUpQuestion[]).filter(q => !q.id?.startsWith("FQ-STYLE-")).slice(0, 3).map((q) => ({
          ...q,
          requirementId: q.requirementId ? extraIds.get(q.requirementId) ??
            (reqIds.has(q.requirementId) ? q.requirementId : undefined) : undefined,
        }))
      : fallback.plan.followUpQuestions;
    // 参考图追问依赖照片数量，大模型看不到照片，由本地引擎补上。
    const refQuestion = fallback.plan.followUpQuestions.find((q) => q.id === "FQ-REF-PHOTO");
    const additional = new Set(extraIds.values());
    const llmFollowUps = hasStyles
      ? [...fallback.plan.followUpQuestions, ...parsedFollowUps.filter(q => q.requirementId && additional.has(q.requirementId))]
        .sort((a, b) => a.impactRank - b.impactRank).slice(0, 3)
      : refQuestion && !parsedFollowUps.some((q) => q.id === refQuestion.id)
        ? [refQuestion, ...parsedFollowUps].slice(0, 3)
        : parsedFollowUps;

    const llmEightFields: EightFieldTranslation = {
      ...fallback.plan.eightFields,
      ...((parsed.eightFields as Partial<EightFieldTranslation>) || {}),
    };
    if (localStyles.some(s => s.customerPick)) llmEightFields.patternCraft = fallback.plan.eightFields.patternCraft;

    const llmDirsRaw = Array.isArray(parsed.directions)
      ? (parsed.directions as Partial<DesignDirectionOption>[])
      : [];
    const mergedDirs: DesignDirectionOption[] = fallback.plan.proposal.directions.map((baseDir, i) => {
      const override = llmDirsRaw.find((d) => d.id === baseDir.id) || llmDirsRaw[i];
      if (!override || baseDir.styleVisualCue) return baseDir;
      return {
        ...baseDir,
        tag: override.tag || baseDir.tag,
        title: override.title || baseDir.title,
        swatches:
          Array.isArray(override.swatches) && override.swatches.length >= 2
            ? override.swatches.slice(0, 2)
            : baseDir.swatches,
        bullets:
          Array.isArray(override.bullets) && override.bullets.length >= 3
            ? override.bullets.slice(0, 3)
            : baseDir.bullets,
        patternId: sanitizeLlmAssetId(override.patternId, ["版型母版"]) || baseDir.patternId,
        fabricId: sanitizeLlmAssetId(override.fabricId, ["特色面料"]) || baseDir.fabricId,
        craftId: override.craftId
          ? sanitizeLlmAssetId(override.craftId, ["海派工艺"]) ?? baseDir.craftId
          : baseDir.craftId,
      };
    });

    const llmVis = Array.isArray(parsed.visualPrompts)
      ? (parsed.visualPrompts as Partial<VisualPromptSlot>[])
      : [];
    const mergedVisualSlots = fallback.plan.visualSlots.map((slot) => {
      const ov = llmVis.find((v) => v.slotId === slot.slotId);
      if (!ov || mergedDirs.some(d => d.styleVisualCue)) return slot;
      return {
        ...slot,
        seedreamPromptCn: ov.seedreamPromptCn || slot.seedreamPromptCn,
        midjourneyPromptEn: ov.midjourneyPromptEn || slot.midjourneyPromptEn,
        negativePrompt: ov.negativePrompt || slot.negativePrompt,
      };
    });

    const mergedProposal = {
      ...fallback.plan.proposal,
      proposalTitle: mergedDirs[0]?.title || fallback.plan.proposal.proposalTitle,
      directions: mergedDirs,
      handoffItems: [...fallback.plan.proposal.handoffItems.filter(i => !i.task.startsWith("核准风格转译")), ...designerHandoff(llmReqs)],
    };

    const verification = verifyRequirementCoverage({
      customerInput: fallback.plan.customerInput,
      customerParagraphs: fallback.plan.customerParagraphs,
      followUpQuestions: llmFollowUps,
      requirements: llmReqs,
      eightFields: llmEightFields,
      proposal: mergedProposal,
      visualSlots: mergedVisualSlots,
    });

    const liveKgValidation = validateDesignAgainstKG(
      {
        customerText: fallback.plan.customerInput,
        collarText: llmEightFields.collar,
        patternId: mergedDirs[0]?.patternId,
        fabricId: mergedDirs[0]?.fabricId,
        craftId: mergedDirs[0]?.craftId,
        mode,
        requirements: llmReqs,
      },
      mergedDirs
    );

    const liveLedger = {
      ...fallback.plan.ledger,
      projectName: mergedProposal.proposalTitle,
      selectedPatternIds: !mergedDirs[0]?.styleVisualCue && collectedPatterns.size
        ? Array.from(collectedPatterns.keys())
        : fallback.plan.ledger.selectedPatternIds,
      selectedFabricIds: !mergedDirs[0]?.styleVisualCue && collectedFabrics.size
        ? Array.from(collectedFabrics.keys())
        : fallback.plan.ledger.selectedFabricIds,
      selectedCraftIds: !mergedDirs[0]?.styleVisualCue && collectedCrafts.size
        ? Array.from(collectedCrafts.keys())
        : fallback.plan.ledger.selectedCraftIds,
      referenceCaseIds: collectedCases.size
        ? Array.from(collectedCases.keys())
        : fallback.plan.ledger.referenceCaseIds,
    };

    const liveTechPack = buildPatternRoomTechPack({
      mode,
      customerInput: fallback.plan.customerInput,
      requirements: llmReqs,
      eightFields: llmEightFields,
      proposal: mergedProposal,
      ledger: liveLedger,
      kgValidation: liveKgValidation,
    });

    liveTraces.push(
      {
        stepIndex: liveTraces.length + 1,
        agentRole: "kg_validator",
        agentName: "工艺图谱校验 Agent",
        toolName: "validate_craft_knowledge_graph",
        toolLabel: "海派工艺图谱硬约束校验",
        inputArgs: { nodes: liveKgValidation.checkedNodesCount },
        matchedAssetIds: liveKgValidation.requiredShaping.map((s) => s.id),
        resultSummary: liveKgValidation.summary,
        durationMs: 2,
        timestamp: nowTimeStr(),
      },
      {
        stepIndex: liveTraces.length + 2,
        agentRole: "tech_pack",
        agentName: "版房工艺单 Agent",
        toolName: "verify_requirements_coverage",
        toolLabel: "编排版房工艺单与短句覆盖终检",
        inputArgs: { model, cadPieces: liveTechPack.cadPieces.length },
        matchedAssetIds: Array.from(collectedPatterns.keys()).concat(
          Array.from(collectedFabrics.keys()),
          Array.from(collectedCrafts.keys())
        ),
        resultSummary: `生成 ${liveTechPack.cadPieces.length} 项裁片；核对完成：已落实 ${verification.passedCount}，待追问 ${verification.pendingAskCount}，未处理短句 ${verification.unhandledClauseCount}`,
        durationMs: Date.now() - tSyn,
        timestamp: nowTimeStr(),
      }
    );

    const advisorReply =
      typeof parsed.advisorReply === "string" && parsed.advisorReply.trim()
        ? parsed.advisorReply.trim()
        : fallback.advisorReply;

    return {
      advisorReply,
      plan: {
        ...fallback.plan,
        engineSource: "live_llm_tool_call",
        modelUsed: `${model}（实时调用）`,
        conversationSummary: advisorReply,
        requirements: llmReqs,
        followUpQuestions: llmFollowUps,
        verification,
        toolTraces: liveTraces,
        eightFields: llmEightFields,
        proposal: mergedProposal,
        visualSlots: mergedVisualSlots,
        ledger: liveLedger,
        kgValidation: liveKgValidation,
        techPack: liveTechPack,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "调用失败";
    return {
      plan: {
        ...fallback.plan,
        modelUsed: `本地规则引擎（模型回退：${msg}）`,
      },
      advisorReply: fallback.advisorReply,
    };
  }
}
