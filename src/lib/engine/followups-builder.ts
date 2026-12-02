import type { BodyTailoringRule } from "@/data/kb-body-rules";
import { STYLE_EXPLORE_OPTION } from "@/data/kb-style-lexicon";
import type { DetectedColorsResult, ParsedIntentContext } from "@/lib/engine/intent-parser";
import type { BusinessMode, FollowUpQuestion, RequirementItem } from "@/lib/types";

function findRequirementId(
  requirements: RequirementItem[],
  predicate: (r: RequirementItem) => boolean
): string | undefined {
  return requirements.find(predicate)?.id;
}

export function buildTargetedFollowUps(
  mode: BusinessMode,
  ctx: ParsedIntentContext,
  colors: DetectedColorsResult,
  bodyRules: BodyTailoringRule[],
  requirements: RequirementItem[] = []
): FollowUpQuestion[] {
  const qs: FollowUpQuestion[] = [];

  // 1. 最高影响：旗袍外搭未说明旗袍领型
  if (ctx.isQipaoOvercoat && !ctx.hasQipaoCollarAnswer) {
    qs.push({
      id: "FQ-QIPAO-COLLAR",
      question: "旗袍是立领还是无领？（以及旗袍大概是什么颜色？）",
      whyItMatters: "旗袍若为立领，外套领型必须避让（用窄青果领或无扣交领），避免双层立领叠加显得局促。",
      impactRank: 1,
      quickAnswers: ["立领", "无领", "还没定"],
      requirementId: findRequirementId(requirements, (r) => r.ruleOrAssetId === "RULE-GEN-08" || /旗袍/.test(r.rawPhrase)),
      deferAnswers: ["还没定"],
    });
  }

  // 2. 需求冲突取舍（宽松 vs 显瘦）
  if (ctx.hasConflictLooseSlim) {
    qs.push({
      id: "FQ-CONFLICT-LOOSE-SLIM",
      question: "「宽松」和「显瘦」存在取舍，客户更偏哪一头？",
      whyItMatters: "决定采用无收腰 H 型直身（藏肉舒适优先）还是微收腰剪裁（轮廓显瘦优先）。",
      isConflict: true,
      impactRank: 2,
      quickAnswers: ["宽松舒适优先（H型直身）", "轮廓显瘦优先（微收腰）"],
      requirementId: findRequirementId(requirements, (r) => /宽松|显瘦/.test(r.rawPhrase + r.sourceSpan)),
      deferAnswers: [],
    });
  }

  // 3. 主观形容词界定（别太老气）
  if (ctx.isNotOld && !ctx.hasOldStyleAnswer) {
    qs.push({
      id: "FQ-OLD-STYLE",
      question: "“老气”更接近哪一种？",
      whyItMatters: "明确客户排斥的是色彩、满花还是廓形，直接决定三个方向的侧重。",
      impactRank: 3,
      quickAnswers: ["颜色暗沉", "花纹太满", "款式宽大"],
      requirementId: findRequirementId(requirements, (r) => /老气/.test(r.rawPhrase + r.sourceSpan)),
      answerTemplate: "老气更接近{answer}",
      deferAnswers: [],
    });
  }

  const conflict = ctx.styleConflict;
  if (conflict && !conflict.answer) {
    const source = ctx.detectedStyles.find(s => conflict.styleNames.includes(s.name));
    qs.push({
      id: "FQ-STYLE-CONFLICT-" + conflict.id, isConflict: true, impactRank: 2,
      question: conflict.question, whyItMatters: conflict.whyItMatters, quickAnswers: conflict.quickAnswers,
      requirementId: findRequirementId(requirements, r => r.rawPhrase === source?.matchedSpan),
      answerTemplate: "风格主调：{answer}",
      deferAnswers: [],
    });
  }

  // 3c. 有参考图但还没确认借鉴哪一处
  if (ctx.referenceImageCount > 0 && !ctx.referencePick && !ctx.hasVisionNote) {
    qs.push({
      id: "FQ-REF-PHOTO",
      question: "参考图最喜欢哪一处？",
      whyItMatters: "只借鉴参考图里客户真正想要的部分，其余按体型和场合重新设计。",
      impactRank: 2,
      quickAnswers: ["领型", "颜色", "面料", "廓形"],
      answerTemplate: "参考图最喜欢{answer}",
      deferAnswers: [],
    });
  }

  // 4. 手臂粗想遮，未定袖长
  if (bodyRules.some((r) => r.id === "RULE-GEN-02") && !ctx.hasSleeveLengthAnswer) {
    qs.push({
      id: "FQ-SLEEVE-LEN",
      question: "手臂想遮到哪里？",
      whyItMatters: "决定直筒袖止口定在手腕（长袖）还是露出细腕骨（九分袖）。",
      impactRank: 4,
      quickAnswers: ["长袖", "九分袖"],
      requirementId: findRequirementId(requirements, (r) => r.ruleOrAssetId === "RULE-GEN-02"),
      answerTemplate: "袖长选{answer}",
      deferAnswers: [],
    });
  }

  // 同等优先级下先问体征，再问风格。
  for (const [index, style] of ctx.detectedStyles.entries()) {
    if (style.pickedReading || style.pickedExplore) continue;
    const entry = style.entry;
    const secondFallback = style.isFallback && ctx.detectedStyles.slice(0, index).some(s => s.isFallback);
    qs.push({
      id: "FQ-STYLE-" + style.styleId + (secondFallback ? "-2" : ""),
      question: entry?.question ?? "资产库暂无「" + style.name + "」现成样衣，先看三个方向挑感觉吗？",
      whyItMatters: entry?.whyItMatters ?? "资产库暂无该风格现成样衣，直接按浓、中、淡三个方向出图给客户看图指认，再由设计师确定细节。",
      impactRank: 4,
      quickAnswers: [...(entry?.readings.map(r => r.label) ?? []), STYLE_EXPLORE_OPTION],
      requirementId: findRequirementId(requirements, r => r.rawPhrase === style.matchedSpan),
      answerTemplate: "风格确认（" + style.name + "）：{answer}",
      deferAnswers: [],
    });
  }

  // 客户选择先看图时，未提及的颜色与季节保留待定。
  if (!ctx.primaryExploreStyle && colors.colors.length === 0 && !colors.hasContrast && !colors.brightColorReq) {
    qs.push({
      id: "FQ-COLOR",
      question: "颜色有偏好或避讳吗？",
      whyItMatters: "未提及颜色时设计单暂记「无特殊需求」，确认后才能锁定面料现货色卡。",
      impactRank: 5,
      quickAnswers: ["玄黑 / 深藏青（稳重）", "米白 / 浅灰（温润）", "到店看实物色卡再定"],
      deferAnswers: ["到店看实物色卡再定"],
    });
  }

  // 6. 季节与室内外未说明
  if (!ctx.primaryExploreStyle && !ctx.hasSeasonOrVenue && mode === "bespoke") {
    qs.push({
      id: "FQ-SEASON",
      question: "主要在什么季节、室内还是户外穿？",
      whyItMatters: "决定面料克重以及加真丝里布还是薄夹棉。",
      impactRank: 6,
      quickAnswers: ["秋冬室内（中厚面料加里布）", "春秋为主", "夏季轻薄透气"],
      deferAnswers: [],
    });
  }

  // 7. 团装缺口
  if (mode === "uniform" && qs.length < 2) {
    qs.push({
      id: "FQ-UNI-VI",
      question: "企业有现成的品牌标准色吗？员工需不需要上门量体套号？",
      whyItMatters: "团装大货需要锁定潘通色号缸差，并统计特体员工人数。",
      impactRank: 5,
      quickAnswers: ["已备好潘通色卡，需要上门套号", "先看三档样衣方向再定色号"],
      deferAnswers: ["先看三档样衣方向再定色号"],
    });
  }

  qs.sort((a, b) => a.impactRank - b.impactRank);
  return qs.slice(0, 3);
}
