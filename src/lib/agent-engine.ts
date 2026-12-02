import { validateDesignAgainstKG } from "@/lib/craft-kg-validator";
import { withoutStyleAnswers } from "@/data/kb-style-lexicon";
import { buildDirections, buildVisualSlots } from "@/lib/engine/directions-builder";
import { buildTargetedFollowUps } from "@/lib/engine/followups-builder";
import { detectColors, parseIntentContext } from "@/lib/engine/intent-parser";
import { runLiveLlmAgent } from "@/lib/engine/llm-runner";
import type { AgentRunResponse, ConversationInputTurn, CustomLlmConfig } from "@/lib/engine/llm-runner";
import {
  buildEightFields,
  buildHandoffItems,
  buildLockedHardBadges,
  buildRequirements,
  selectMatchedAssets,
} from "@/lib/engine/requirements-builder";
import { searchBodyRulesTool } from "@/lib/kb-tools";
import { buildPatternRoomTechPack } from "@/lib/tech-pack-builder";
import type {
  BusinessMode,
  LiangYiPlanPackage,
  ThreeDimMatchScore,
  ToolCallTraceStep,
} from "@/lib/types";
import { verifyRequirementCoverage } from "@/lib/verifier";

export type { AgentRunResponse, ConversationInputTurn, CustomLlmConfig };

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 5);
}

function nowDateTimeStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function runLocalRuleEngine(params: {
  mode: BusinessMode;
  conversation: ConversationInputTurn[];
  modelLabel?: string;
  isInitialSeed?: boolean;
  referenceImageCount?: number;
}): AgentRunResponse {
  const { mode, conversation, isInitialSeed = false, referenceImageCount = 0 } = params;
  const advisorParagraphs = conversation
    .filter((m) => m.role === "advisor")
    .map((m) => m.content.trim())
    .filter(Boolean);
  const fullText = advisorParagraphs.join("；");

  const ctx = parseIntentContext(fullText, mode, referenceImageCount);
  const designText = withoutStyleAnswers(fullText);
  const colors = detectColors(designText);
  const bodyRules = searchBodyRulesTool({
    rawText: designText,
    bodyOrOccasionKeywords: [],
  });

  const { patterns, crafts, primaryPattern, primaryFabric, altFabric, refCase } =
    selectMatchedAssets({ mode, fullText: designText, ctx, bodyRules });

  const requirements = buildRequirements({
    mode,
    fullText,
    ctx,
    colors,
    bodyRules,
    primaryFabric,
  });

  const eightFields = buildEightFields({
    mode,
    fullText,
    ctx,
    colors,
    bodyRules,
    primaryPattern,
    primaryFabric,
  });

  const followUpQuestions = buildTargetedFollowUps(
    mode,
    ctx,
    colors,
    bodyRules,
    requirements
  );

  const directions = buildDirections({
    mode,
    ctx,
    colors,
    primaryPattern,
    primaryFabric,
    altFabric,
    bodyRules,
    eightFields,
  });

  const lockedHardBadges = buildLockedHardBadges({
    mode,
    fullText,
    ctx,
    colors,
    bodyRules,
  });

  const handoffItems = buildHandoffItems({ mode, bodyRules, requirements });

  const visualSlots = buildVisualSlots({
    mode,
    ctx,
    colors,
    primaryPattern,
    primaryFabric,
    eightFields,
    bodyRules,
    directions,
  });

  const activeDir = directions[0];
  const proposal = {
    proposalTitle: activeDir.title,
    clientShortLabel: ctx.isWeddingMom
      ? "陈女士 · 婚礼母亲外套"
      : mode === "uniform"
      ? `企业团装 · ${ctx.headcount} 人职业服`
      : ctx.isTwoPieceStage
      ? "舞台演奏 · 两件式演出服"
      : `个人定制 · ${eightFields.category}`,
    occasionShortLabel: ctx.isWeddingMom
      ? `女儿婚礼${ctx.seasonSpan ? ` · ${ctx.seasonSpan}` : ""}`
      : mode === "uniform"
      ? "企业四季职业形象"
      : ctx.seasonSpan || "正式定制场合",
    themeConcept: activeDir.positioning,
    stylePositioning: `${activeDir.tag} · ${activeDir.positioning}`,
    primaryPatternPlan: `${eightFields.structure}；${eightFields.easeAllowance}（基础母版 ${primaryPattern.id}）`,
    primaryFabricPlan: `${eightFields.fabric}；色彩：${eightFields.color}（面料 ${primaryFabric.id}）`,
    craftCombinationPlan: `${eightFields.patternCraft}`,
    sceneStylingAdvice: ctx.isQipaoOvercoat
      ? "外搭在旗袍外穿着，室内穿脱顺滑不钩挂旗袍面料。"
      : mode === "uniform"
      ? "跨季节模块化叠穿，兼顾日常办公与贵宾接待。"
      : "配简约素色内搭，突出领型与面料肌理。",
    designHighlights: activeDir.bullets,
    lockedHardBadges,
    directions,
    selectedDirectionId: "classic" as const,
    handoffItems,
    ...(mode === "uniform"
      ? {
          uniformTiers: [
            {
              tierName: "Tier 1 · 行政高管层",
              headcountNote: `约 ${Math.max(2, Math.round(ctx.headcount * 0.15))} 人`,
              garmentCombo: "缺角微立领外套 + 同料西裤/过膝裙",
              patternId: "PAT-UNI-01",
              fabricId: "FAB-UNI-01",
              viDesignTouch: "内门襟品牌色包边 + 如意免伤衣徽章眼",
              sizingStrategy: "净体单量，侧胁缝预留 2.0cm 微调余量",
            },
            {
              tierName: "Tier 2 · 核心业务顾问层",
              headcountNote: `约 ${Math.max(4, Math.round(ctx.headcount * 0.65))} 人`,
              garmentCombo: "东方折角窄驳领西装 + ±2cm隐形腰调西裤",
              patternId: "PAT-UNI-02",
              fabricId: "FAB-UNI-01",
              viDesignTouch: "袖叉末粒扣眼暗绣品牌色",
              sizingStrategy: "国标套码 + 特体定向改版",
            },
            {
              tierName: "Tier 3 · 贵宾迎宾礼仪层",
              headcountNote: `约 ${Math.max(2, Math.round(ctx.headcount * 0.2))} 人`,
              garmentCombo: "云肩斜襟短外套 + 抗静电玉兰暗纹过膝裙",
              patternId: "PAT-UNI-03",
              fabricId: "FAB-UNI-02",
              viDesignTouch: "偏斜襟 1.5mm 品牌色极细滚边",
              sizingStrategy: "国标女装套码，后中暗箱褶开衩防走光",
            },
          ],
        }
      : {}),
    feasibilityAlerts: {
      leadTimeEstimate:
        mode === "uniform"
          ? "参考周期 18–22 个工作日（产前封样 + 套号特体 + 批量精做）"
          : "参考周期 10–14 个工作日（CAD制版 + 初样试穿微调 + 成衣）",
      fittingCheckpoints: bodyRules.slice(0, 3).map((r) => r.masterConfirmNote),
      riskAndCareNotes: [
        `洗护说明：${primaryFabric.careInstruction}`,
        "实物面料色卡与合身度以线下确认和打样试穿为准。",
      ],
    },
    humanBoundaryNotice:
      "本设计单为前端需求梳理草稿。量体数值、富怡/ET 放量纸样、实物面料色卡、最终报价、交期与排产均由人工确认签字后生效。",
  };

  // 多智能体阶段 2：海派工艺图谱校验 Agent
  const kgValidation = validateDesignAgainstKG(
    {
      customerText: fullText,
      collarText: eightFields.collar,
      patternId: activeDir.patternId,
      fabricId: activeDir.fabricId,
      craftId: activeDir.craftId,
      mode,
      requirements,
    },
    directions
  );

  // 执行 P0-2 核对器（含原话短句覆盖检查）
  const verification = verifyRequirementCoverage({
    customerInput: fullText,
    customerParagraphs: advisorParagraphs,
    followUpQuestions,
    requirements,
    eightFields,
    proposal,
    visualSlots,
  });

  const assetMatches: ThreeDimMatchScore[] = [
    ...bodyRules.slice(0, 3).map((r) => ({
      assetId: r.id,
      assetName: r.bodyFeature,
      assetType: "体型规则" as const,
      matchReason: r.sourceRef,
      styleFit: r.collarOrSleeveAction,
      tactileFit: r.fabricConstraint,
      bodyOrRoleFit: r.patternAction,
      isPrimary: true,
    })),
    {
      assetId: primaryPattern.id,
      assetName: primaryPattern.name,
      assetType: "版型母版",
      matchReason: primaryPattern.category,
      styleFit: primaryPattern.styleTags.join("、"),
      tactileFit: primaryPattern.collarSpec,
      bodyOrRoleFit: primaryPattern.bodyAdaptationRules[0] || primaryPattern.usageNotes,
      isPrimary: true,
    },
    {
      assetId: primaryFabric.id,
      assetName: primaryFabric.name,
      assetType: "特色面料",
      matchReason: `${primaryFabric.crispnessLevel}`,
      styleFit: primaryFabric.styleFitDesc,
      tactileFit: primaryFabric.tactileFitDesc,
      bodyOrRoleFit: primaryFabric.bodyFitDesc,
      isPrimary: true,
    },
  ];

  const ts = isInitialSeed ? "14:02" : nowTimeStr();
  const LOCAL_DURATION = null;
  const ledgerNo = isInitialSeed
    ? "LY-20261120-003"
    : `LY-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(
        Math.floor(100 + Math.random() * 899)
      )}`;
  const createdAt = isInitialSeed ? "2026-11-20 14:02" : nowDateTimeStr();

  // 多智能体阶段 4：版房工艺单 Agent
  const baseLedger: LiangYiPlanPackage["ledger"] = {
    ledgerNo,
    createdAt,
    updatedAt: createdAt,
    projectName: proposal.proposalTitle,
    mode,
    clientOrOrgName: ctx.isWeddingMom ? "陈女士" : mode === "uniform" ? "意向团装企业" : "定制客户",
    contactDeptOrPerson: "上服定制顾问",
    headcountOrQty: mode === "uniform" ? `${ctx.headcount} 套` : "1 套",
    currentStage: 1,
    demandSummary: fullText.slice(0, 140),
    selectedPatternIds: activeDir.styleVisualCue ? [activeDir.patternId] : patterns.map((p) => p.id),
    selectedFabricIds: [activeDir.styleVisualCue ? activeDir.fabricId : primaryFabric.id],
    selectedCraftIds: activeDir.styleVisualCue
      ? (activeDir.craftId ? [activeDir.craftId] : [])
      : crafts.slice(0, 1).map((c) => c.id),
    referenceCaseIds: [refCase.id],
    estimatedTierNote: "待业务人员核价",
    fittingMemo: bodyRules.map((r) => r.masterConfirmNote).slice(0, 2).join("；") || "待净体量体",
    specialistName: "严顾问",
    reviewStatus: "待审核",
    ...(mode === "uniform"
      ? {
          uniformSizeTable: [
            {
              roleGroup: "管理与业务男装",
              gender: "男款",
              standardSizes: `48A–54A（约 ${Math.max(2, Math.round(ctx.headcount * 0.4))} 套）`,
              specialFitCount: Math.max(1, Math.round(ctx.headcount * 0.08)),
              specialFitNotes: "宽肩/偏胖特体启用胁片 2.0cm 放量单量微调",
            },
            {
              roleGroup: "顾问与迎宾女装",
              gender: "女款",
              standardSizes: `160/84A–170/92A（约 ${Math.max(2, Math.round(ctx.headcount * 0.5))} 套）`,
              specialFitCount: Math.max(1, Math.round(ctx.headcount * 0.05)),
              specialFitNotes: "按身高与领肩比例微调，配抗静电三醋酸内搭",
            },
          ],
        }
      : {}),
    auditLogs: [
      { id: "L-1", timestamp: ts, actor: "衣语 Agent", action: "对话解构 Agent · 录入客户原话", detail: fullText.slice(0, 60) },
      {
        id: "L-2",
        timestamp: ts,
        actor: "衣语 Agent",
        action: `对话解构 Agent · 拆出 ${requirements.length} 条需求`,
        detail: `已落实 ${verification.passedCount}，推断 ${verification.inferredCount}，待追问 ${verification.pendingAskCount}`,
      },
      {
        id: "L-3",
        timestamp: ts,
        actor: "衣语 Agent",
        action: "工艺图谱校验 Agent · 约束校验与归拔绑定",
        detail: kgValidation.summary,
      },
      { id: "L-4", timestamp: ts, actor: "衣语 Agent", action: "视觉企划 Agent · 生成方向 A / B / C", detail: directions.map((d) => d.title).join("；") },
    ],
  };

  const techPack = buildPatternRoomTechPack({
    mode,
    customerInput: fullText,
    requirements,
    eightFields,
    proposal,
    ledger: baseLedger,
    kgValidation,
  });

  baseLedger.auditLogs.push({
    id: "L-5",
    timestamp: ts,
    actor: "衣语 Agent",
    action: "版房工艺单 Agent · 生成工艺单草稿",
    detail: `${techPack.techPackNo}（${techPack.cadPieces.length} 项裁片，${techPack.shapingInstructions.length} 项归拔工艺）`,
  });

  const styleHits = ctx.detectedStyles.map(s => s.isFallback ? s.name : s.styleId);
  const styleSummary = ctx.detectedStyles.map(s => s.isFallback ? s.name + "（未收录）" : s.name + "（" + s.styleId + "）");
  const toolTraces: ToolCallTraceStep[] = [
    {
      stepIndex: 1,
      agentRole: "dialogue",
      agentName: "对话解构 Agent",
      toolName: "parse_requirements_and_conflicts",
      toolLabel: "拆解口语需求与追问缺口",
      inputArgs: { mode, paragraphs: advisorParagraphs.length },
      matchedAssetIds: [...bodyRules.map((r) => r.id), ...styleHits],
      resultSummary: `拆出 ${requirements.length} 条需求，命中 ${bodyRules.length} 条体征规则，生成 ${followUpQuestions.length} 个追问` +
        (styleSummary.length ? "，风格词：" + styleSummary.join("、") : ""),
      durationMs: LOCAL_DURATION,
      timestamp: ts,
    },
    {
      stepIndex: 2,
      agentRole: "kg_validator",
      agentName: "工艺图谱校验 Agent",
      toolName: "search_patterns",
      toolLabel: "检索海派母版、面料与工艺资产",
      inputArgs: { mode },
      matchedAssetIds: [primaryPattern.id, primaryFabric.id, ...(crafts[0] ? [crafts[0].id] : [])],
      resultSummary: `匹配母版 ${primaryPattern.id}、面料 ${primaryFabric.id}${crafts[0] ? `、工艺 ${crafts[0].id}` : ""}`,
      durationMs: LOCAL_DURATION,
      timestamp: ts,
    },
    {
      stepIndex: 3,
      agentRole: "kg_validator",
      agentName: "工艺图谱校验 Agent",
      toolName: "validate_craft_knowledge_graph",
      toolLabel: "海派工艺图谱硬约束校验",
      inputArgs: { nodes: kgValidation.checkedNodesCount },
      matchedAssetIds: [
        ...kgValidation.requiredShaping.map((s) => s.id),
        ...kgValidation.blockedConflicts.map((c) => c.edgeId),
      ],
      resultSummary: kgValidation.summary,
      durationMs: LOCAL_DURATION,
      timestamp: ts,
    },
    {
      stepIndex: 4,
      agentRole: "visual_director",
      agentName: "视觉企划 Agent",
      toolName: "compose_visual_directions",
      toolLabel: "生成三方向方案与四分镜提示词",
      inputArgs: { directions: directions.length, visualSlots: visualSlots.length },
      matchedAssetIds: [refCase.id],
      resultSummary: `输出 ${directions.map((d) => d.tag.split(" ")[0]).join("/")} 三方向及 4 组视觉提示词`,
      durationMs: LOCAL_DURATION,
      timestamp: ts,
    },
    {
      stepIndex: 5,
      agentRole: "tech_pack",
      agentName: "版房工艺单 Agent",
      toolName: "build_pattern_room_tech_pack",
      toolLabel: "编排版房工艺单与短句覆盖终检",
      inputArgs: { cadPieces: techPack.cadPieces.length, clauses: verification.clauseCoverage.length },
      matchedAssetIds: [techPack.patternId, primaryFabric.id],
      resultSummary: `生成 ${techPack.cadPieces.length} 项裁片与 ${techPack.bomItems.length} 项 BOM；已落实 ${verification.passedCount}，待追问 ${verification.pendingAskCount}，漏句 ${verification.unhandledClauseCount}`,
      durationMs: LOCAL_DURATION,
      timestamp: ts,
    },
  ];

  const kgFilterNote =
    kgValidation.filteredInfeasibleRequests.length > 0
      ? `海派工艺图谱已自动过滤 ${kgValidation.filteredInfeasibleRequests.length} 项不可制造诉求（${kgValidation.filteredInfeasibleRequests[0].pathText}）。`
      : "";
  const advisorReply = `已拆出 ${requirements.length} 条需求（已落实 ${verification.passedCount}，推断 ${verification.inferredCount}，待追问 ${verification.pendingAskCount}${
    verification.unhandledClauseCount > 0
      ? `，另有 ${verification.unhandledClauseCount} 句原话未处理需人工复核`
      : ""
  }）。${kgFilterNote}${
    followUpQuestions.length > 0
      ? `建议先确认下方 ${followUpQuestions.length} 个问题。`
      : "当前需求信息完整，可直接查看三个方向与版房工艺单。"
  }`;

  const plan: LiangYiPlanPackage = {
    scenarioId: isInitialSeed ? "INIT-SEED" : `SESS-${Date.now()}`,
    mode,
    engineSource: "local_rule_engine",
    modelUsed: params.modelLabel || "本地多智能体规则引擎（未配置大模型 Key）",
    customerInput: fullText,
    customerParagraphs: advisorParagraphs,
    conversationSummary: advisorReply,
    requirements,
    followUpQuestions,
    verification,
    toolTraces,
    sixDimensions: {
      styleTone: {
        dimensionName: "风格调性",
        completeness: 80,
        keywords: ctx.styleKeywords,
        analysis: proposal.themeConcept,
      },
      silhouette: { dimensionName: "廓形要求", completeness: 85, keywords: [], analysis: eightFields.structure },
      fabricTexture: { dimensionName: "面料质感", completeness: 80, keywords: [], analysis: eightFields.fabric },
      craftDetail: { dimensionName: "工艺细节", completeness: 75, keywords: [], analysis: eightFields.patternCraft },
      colorSystem: {
        dimensionName: "色彩体系",
        completeness: colors.colors.length > 0 || colors.hasContrast ? 95 : 20,
        keywords: [],
        analysis: eightFields.color,
      },
      sceneFitness: {
        dimensionName: "场景适配度",
        completeness: ctx.hasSeasonOrVenue ? 90 : 60,
        keywords: [],
        analysis: proposal.occasionShortLabel,
      },
    },
    eightFields,
    emotionalReport: {
      personaSummary: proposal.clientShortLabel,
      explicitNeeds: requirements.map((r) => `${r.rawPhrase} → ${r.solutionAction}`),
      implicitEmotions: [proposal.themeConcept],
      tabooRedlines: bodyRules.map((r) => r.taboo),
      advisorFollowUps: followUpQuestions.map((q) => q.question),
    },
    assetMatches,
    proposal,
    visualSlots,
    ledger: baseLedger,
    kgValidation,
    techPack,
  };

  return { plan, advisorReply };
}

export async function runLiangYiAgent(params: {
  mode: BusinessMode;
  conversation: ConversationInputTurn[];
  customConfig?: CustomLlmConfig;
  referenceImageCount?: number;
}): Promise<AgentRunResponse> {
  const { mode, conversation, customConfig, referenceImageCount = 0 } = params;
  const fallback = runLocalRuleEngine({ mode, conversation, referenceImageCount });
  return runLiveLlmAgent({ mode, conversation, customConfig, fallback });
}
