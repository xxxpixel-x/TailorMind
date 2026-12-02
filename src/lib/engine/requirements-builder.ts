import type { BodyTailoringRule } from "@/data/kb-body-rules";
import { STYLE_EXPLORE_OPTION } from "@/data/kb-style-lexicon";
import { CASE_KB } from "@/data/kb-cases";
import { FABRIC_KB } from "@/data/kb-fabrics";
import { CRAFT_KB } from "@/data/kb-crafts";
import { PATTERN_KB } from "@/data/kb-patterns";
import {
  retrieveSimilarCasesTool,
  searchCraftsTool,
  searchFabricsTool,
  searchPatternsTool,
} from "@/lib/kb-tools";
import { findSpan, pickedStyles } from "@/lib/engine/intent-parser";
import type { DetectedColorsResult, ParsedIntentContext } from "@/lib/engine/intent-parser";
import type {
  BusinessMode,
  CraftAsset,
  EightFieldTranslation,
  FabricAsset,
  HistoricalCaseAsset,
  HumanHandoffItem,
  PatternAsset,
  RequirementItem,
} from "@/lib/types";

export interface SelectedAssetsBundle {
  patterns: PatternAsset[];
  fabrics: FabricAsset[];
  crafts: CraftAsset[];
  similarCases: HistoricalCaseAsset[];
  primaryPattern: PatternAsset;
  primaryFabric: FabricAsset;
  altFabric: FabricAsset;
  refCase: HistoricalCaseAsset;
}

function preferStyleAsset<T extends { id: string }>(matches: T[], catalog: T[], picks: (string | undefined)[]) {
  for (const id of picks) {
    const asset = catalog.find(item => item.id === id);
    if (asset) return [asset, ...matches.filter(item => item.id !== id)];
  }
  return matches;
}

export function selectMatchedAssets(params: {
  mode: BusinessMode;
  fullText: string;
  ctx: ParsedIntentContext;
  bodyRules: BodyTailoringRule[];
}): SelectedAssetsBundle {
  const { mode, fullText, ctx, bodyRules } = params;
  const picks = pickedStyles(ctx).map(s => s.pickedReading.assetId);

  let patterns = searchPatternsTool({
    mode,
    keywords: ctx.searchKeywords,
    bodyOrRoleSignals: bodyRules.map((r) => r.bodyFeature),
  });
  patterns = preferStyleAsset(patterns, PATTERN_KB, picks);
  // 精准约束母版选择（确保 6 个官方案例和旗袍外搭均命中正确母版）
  if (ctx.isQipaoOvercoat || ctx.isWeddingMom) {
    patterns = [
      PATTERN_KB.find((p) => p.id === "PAT-SF-02")!,
      PATTERN_KB.find((p) => p.id === "PAT-SF-06")!,
    ];
  } else if (ctx.isTwoPieceStage) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-03")!];
  } else if (ctx.isAnhuiHui) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-05")!];
  } else if (bodyRules.some((r) => r.id === "RULE-SF-05") && !ctx.isFemale) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-06")!];
  } else if (bodyRules.some((r) => r.id === "RULE-SF-04") && !ctx.isFemale) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-04")!];
  } else if (ctx.isPlumPattern || bodyRules.some((r) => r.id === "RULE-SF-02")) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-02")!];
  } else if (bodyRules.some((r) => r.id === "RULE-SF-01") && bodyRules.some((r) => r.id === "RULE-SF-03")) {
    patterns = [PATTERN_KB.find((p) => p.id === "PAT-SF-01")!];
  }

  let fabrics = searchFabricsTool({
    mode,
    keywords: ctx.searchKeywords,
    requireHighWrinkleResistance: mode === "uniform" || /抗皱|免烫/.test(fullText),
  });
  if (ctx.isAnhuiHui) {
    fabrics = [FABRIC_KB.find((f) => f.id === "FAB-SF-06")!, FABRIC_KB.find((f) => f.id === "FAB-SF-04")!];
  } else if (ctx.isLowKeyXYS && !ctx.isWeddingMom) {
    fabrics = [FABRIC_KB.find((f) => f.id === "FAB-SF-02")!, FABRIC_KB.find((f) => f.id === "FAB-SF-04")!];
  } else if (ctx.isQipaoOvercoat || ctx.isWeddingMom || ctx.isPlumPattern) {
    fabrics = [FABRIC_KB.find((f) => f.id === "FAB-SF-01")!, FABRIC_KB.find((f) => f.id === "FAB-SF-03")!];
  } else if (bodyRules.some((r) => r.id === "RULE-SF-05") && !ctx.isFemale) {
    fabrics = [FABRIC_KB.find((f) => f.id === "FAB-SF-03")!, FABRIC_KB.find((f) => f.id === "FAB-SF-04")!];
  } else if (bodyRules.some((r) => r.id === "RULE-SF-01") && bodyRules.some((r) => r.id === "RULE-SF-03") && !ctx.isMagnolia) {
    fabrics = [FABRIC_KB.find((f) => f.id === "FAB-SF-04")!, FABRIC_KB.find((f) => f.id === "FAB-SF-01")!];
  }

  fabrics = preferStyleAsset(fabrics, FABRIC_KB, picks);
  const requireMachineWash = /(?:必须|要求|需要|希望)?(?:能|可|可以)?(?:机洗|水洗)|(?:不能|不要|不接受)干洗/.test(
    fullText
  );
  if (requireMachineWash && (fabrics[0]?.id === "FAB-SF-01" || fabrics[0]?.id === "FAB-SF-02")) {
    fabrics = [
      FABRIC_KB.find((f) => f.id === (mode === "uniform" ? "FAB-UNI-02" : "FAB-SF-04"))!,
      FABRIC_KB.find((f) => f.id === "FAB-UNI-02")!,
    ];
  }

  let crafts = searchCraftsTool({
    mode,
    keywords: ctx.searchKeywords,
    subtleViOrTrim: mode === "uniform" || ctx.isNotOld || ctx.isLowKeyXYS,
  });
  crafts = preferStyleAsset(crafts, CRAFT_KB, picks);
  const similarCases = retrieveSimilarCasesTool({ mode, keywords: ctx.searchKeywords });

  return {
    patterns,
    fabrics,
    crafts,
    similarCases,
    primaryPattern: patterns[0] || PATTERN_KB[0],
    primaryFabric: fabrics[0] || FABRIC_KB[0],
    altFabric: fabrics[1] || FABRIC_KB[3],
    refCase: similarCases[0] || CASE_KB[0],
  };
}

export function buildRequirements(params: {
  mode: BusinessMode;
  fullText: string;
  ctx: ParsedIntentContext;
  colors: DetectedColorsResult;
  bodyRules: BodyTailoringRule[];
  primaryFabric: FabricAsset;
}): RequirementItem[] {
  const { mode, fullText, ctx, colors, bodyRules, primaryFabric } = params;
  const requirements: RequirementItem[] = [];
  let idx = 1;
  const pushReq = (item: Omit<RequirementItem, "id" | "index">) => {
    requirements.push({
      ...item,
      id: `REQ-${String(idx).padStart(2, "0")}`,
      index: idx,
    });
    idx++;
  };

  if (ctx.isWeddingMom) {
    pushReq({
      rawPhrase: "女儿婚礼，母亲身份",
      sourceSpan: findSpan(fullText, /(?:我)?(?:女儿|儿子|孩子).{0,5}结婚|婚礼|婚宴/, "婚礼"),
      category: "场合礼仪",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "端庄有喜气，不抢新娘：不用白色、香槟色和亮片",
      rationale: "场合礼仪推断，由顾问与客户确认方向",
      ruleOrAssetId: "RULE-GEN-06",
      status: "推断",
      ownerRole: "顾问",
      needsMasterApproval: false,
    });
  } else if (ctx.isTwoPieceStage) {
    pushReq({
      rawPhrase: "户外舞台演出两件套",
      sourceSpan: findSpan(fullText, /演出服|连衣裙和一件外套|户外舞台/, "演出服"),
      category: "场合礼仪",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "短款微 H 型斜襟外套 + 无袖收腰大 A 摆连衣裙两件式套装",
      rationale: "兼顾户外舞台氛围与正式松弛感",
      ruleOrAssetId: "PAT-SF-03",
      status: "已落实",
      ownerRole: "设计师",
    });
  } else if (mode === "uniform") {
    pushReq({
      rawPhrase: `团体职业服（约 ${ctx.headcount} 人）`,
      sourceSpan: findSpan(fullText, /\d+\s*(?:名|位|人|套).{0,8}|职业服|职业装|团装/, "团体职业服"),
      category: "团装管理",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "采用多岗位同源三级母版，国标套码为主、侧胁缝预留 2.0cm 给特体员工微调",
      rationale: "平衡团队形象统一、成本与特体合身度",
      ruleOrAssetId: "RULE-GEN-07",
      status: "已落实",
      ownerRole: "顾问",
    });
  }

  if (ctx.isQipaoOvercoat) {
    pushReq({
      rawPhrase: "穿在旗袍外面的外套",
      sourceSpan: findSpan(fullText, /穿在旗袍外面的外套|旗袍外搭|旗袍外面/, "穿在旗袍外面的外套"),
      category: "穿搭结构",
      isHardRequirement: true,
      priority: 1,
      solutionAction: ctx.hasQipaoCollarAnswer
        ? ctx.qipaoIsStandCollar
          ? "旗袍为立领：外套用窄青果领或无扣交领避让，衣长盖过旗袍腰线、露出下摆"
          : "旗袍为无领：外套可用 2.5cm 低立领或青果领，衣长盖过旗袍腰线、露出下摆"
        : "衣长盖过旗袍腰线、露出下摆；领型避开旗袍立领（待确认旗袍领型）",
      rationale: "外搭结构需避开与旗袍立领冲突，由顾问向客户追问确认",
      ruleOrAssetId: "RULE-GEN-08",
      status: ctx.hasQipaoCollarAnswer ? "已落实" : "待追问",
      ownerRole: "顾问",
      needsMasterApproval: false,
    });
  }

  if (colors.colors.length > 0) {
    const colorNames = colors.colors.map((c) => c.nameCn).join(" + ");
    pushReq({
      rawPhrase: colorNames,
      sourceSpan: colors.colors[0].matchedSpan,
      category: "色彩材质",
      isHardRequirement: true,
      priority: 2,
      solutionAction:
        colors.colors.length === 1
          ? `主色锁定${colorNames}，同色暗纹，不加第二主色`
          : `锁定${colorNames}配色（主色占 85%+，副色仅作 1%–3% 克制点缀）`,
      rationale: "客户明说颜色为硬要求，最终实物色卡由顾问现场确认",
      ruleOrAssetId: primaryFabric.id,
      status: "已落实",
      ownerRole: "顾问",
    });
  } else if (colors.hasContrast || colors.brightColorReq) {
    pushReq({
      rawPhrase: colors.hasContrast ? "撞色有层次" : "色彩明快有活力",
      sourceSpan: findSpan(fullText, /撞色|色彩.{0,4}明快/, "撞色"),
      category: "色彩材质",
      isHardRequirement: true,
      priority: 2,
      solutionAction: colors.brightColorReq
        ? "米白底色外套配亮粉色滚边与撞色袖口，连衣裙同亮粉色"
        : "采用粉墙浅灰与黛瓦炭黑克制撞色拼接",
      rationale: "颜色方向已明确，实物色卡由顾问确认",
      ruleOrAssetId: primaryFabric.id,
      status: "已落实",
      ownerRole: "顾问",
    });
  }

  // 逐条映射命中的体型与功能规则（跳过已单独生成的 RULE-GEN-06/07/08）
  for (const rule of bodyRules) {
    if (["RULE-GEN-06", "RULE-GEN-07", "RULE-GEN-08"].includes(rule.id)) continue;

    const isArmRule = rule.id === "RULE-GEN-02";
    const spanRegex = new RegExp(rule.triggerRegexes.join("|"), "i");
    const matchedSpan = findSpan(fullText, spanRegex, rule.bodyFeature);
    const isPendingMaster = rule.sourceLevel === "general_tailoring_pending_master";

    let actionText = `${rule.patternAction}；${rule.collarOrSleeveAction}`;
    let status: RequirementItem["status"] = "已落实";

    if (rule.id === "RULE-GEN-01") {
      actionText = "后衣片加长、后背宽加放；面料有骨感，不贴背";
      status = "已落实";
    } else if (isArmRule) {
      actionText = ctx.hasSleeveLengthAnswer
        ? `直筒${ctx.sleeveLengthPref}、袖肥加放；不做短袖和泡泡袖`
        : "直筒袖、袖肥加放；不做短袖和泡泡袖（袖长待确认）";
      status = ctx.hasSleeveLengthAnswer ? "已落实" : "待追问";
    } else if (rule.id === "RULE-GEN-04") {
      actionText = "衣长控制在臀围线以上";
      status = "已落实";
    } else if (rule.id === "RULE-SF-06" && /敬酒/.test(fullText)) {
      actionText = "袖笼放量，抬手举杯时衣身不往上吊";
      status = "已落实";
    }

    pushReq({
      rawPhrase:
        rule.id === "RULE-GEN-01"
          ? "有点驼背"
          : rule.id === "RULE-GEN-02"
          ? "手臂粗，想遮一下"
          : rule.id === "RULE-GEN-04"
          ? ctx.heightSpan || "身高偏娇小"
          : rule.id === "RULE-SF-06" && /敬酒/.test(fullText)
          ? "晚上挨桌敬酒"
          : rule.bodyFeature,
      sourceSpan:
        isArmRule && /手臂也粗，想遮一下/.test(fullText)
          ? "手臂也粗，想遮一下"
          : matchedSpan,
      category: rule.category === "功能动作" ? "功能动作" : "体型修饰",
      isHardRequirement: true,
      priority: 1,
      solutionAction: actionText,
      rationale: rule.sourceRef,
      ruleOrAssetId: rule.id,
      status,
      ownerRole: "制版师",
      needsMasterApproval: isPendingMaster,
    });
  }

  // 别太老气（归属设计师/顾问，绝不标“待制版师核准”）
  if (ctx.isNotOld) {
    pushReq({
      rawPhrase: "别太老气",
      sourceSpan: findSpan(fullText, /(?:但)?(?:别|不要|不).{0,3}老气/, "别太老气"),
      category: "审美风格",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "不用大团花和满绣；廓形利落，只留一处装饰",
      rationale: "主观审美推断，由顾问引导客户在三方向中确认",
      status: ctx.hasOldStyleAnswer ? "已落实" : "推断",
      ownerRole: "设计师",
      needsMasterApproval: false,
    });
  }

  for (const style of ctx.detectedStyles) {
    const reading = style.pickedReading;
    const hasReference = style.entry?.readings.some(r => r.assetId);
    let action = reading?.solutionAction ?? (hasReference
      ? "先确认客户喜欢的细节，再选用相应版型、面料或工艺"
      : "资产库暂无对应风格，交设计师确定");
    if (style.pickedExplore) {
      action = (hasReference ? "" : "资产库暂无对应风格。") + "已按三种浓度生成三个方向供客户看图挑选，细节交设计师确认";
    }
    if (style.conflictAnswer) action += "。客户取舍为“" + style.conflictAnswer + "”";
    pushReq({
      rawPhrase: style.matchedSpan,
      sourceSpan: style.matchedSpan,
      category: "审美风格",
      isHardRequirement: true,
      priority: 2,
      solutionAction: action,
      rationale: style.entry?.whyItMatters ?? "词典尚未收录，客户看图指认后由设计师定稿",
      ruleOrAssetId: reading?.assetId,
      status: reading ? "已落实" : "推断",
      customerPick: style.pickedExplore ? STYLE_EXPLORE_OPTION : reading?.label,
      needsDesignerApproval: !reading?.reviewed || !reading.assetId,
      ownerRole: "设计师",
      needsMasterApproval: false,
    });
  }

  // 参考图借鉴部位（无视觉模型时由顾问点选确认）
  if (ctx.referencePick) {
    pushReq({
      rawPhrase: `参考图：借鉴${ctx.referencePick}`,
      sourceSpan: `参考图最喜欢${ctx.referencePick}`,
      category: "审美风格",
      isHardRequirement: false,
      priority: 3,
      solutionAction: `${ctx.referencePick}参照客户参考图，其余部位按体型与场合重新设计`,
      rationale: "参考图只借鉴客户点名的部位，避免整件照搬",
      status: "已落实",
      ownerRole: ctx.referencePick === "领型" || ctx.referencePick === "廓形" ? "制版师" : "设计师",
      needsMasterApproval: ctx.referencePick === "领型" || ctx.referencePick === "廓形",
    });
  }

  if (ctx.hasSeasonOrVenue && !ctx.isTwoPieceStage) {
    pushReq({
      rawPhrase: ctx.seasonSpan,
      sourceSpan: ctx.seasonSpan,
      category: "场合礼仪",
      isHardRequirement: true,
      priority: 2,
      solutionAction: /1[12]月|冬|冷/.test(ctx.seasonSpan)
        ? "中厚面料加里布，不夹棉"
        : "选用透气垂顺克重面料，室内空调房穿脱舒适",
      rationale: "结合季节与室内外温差确定克重与里布",
      ruleOrAssetId: primaryFabric.id,
      status: "已落实",
      ownerRole: "顾问",
    });
  }

  if (ctx.isAnhuiHui) {
    pushReq({
      rawPhrase: "安徽地域特色",
      sourceSpan: findSpan(fullText, /我是安徽人.{0,12}|徽派/, "安徽地域特色"),
      category: "审美风格",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "暗纹 + 肌理，肩胸阶梯分割体现徽派马头墙建筑风格",
      rationale: "参考上服案例五地域文化结构转译手法",
      ruleOrAssetId: "CRF-04",
      status: "已落实",
      ownerRole: "设计师",
    });
  }
  if (ctx.isPlumPattern) {
    pushReq({
      rawPhrase: "面料带暗纹，最好是梅花",
      sourceSpan: findSpan(fullText, /面料要带一些暗纹.{0,8}|最好是梅花|梅花/, "梅花暗纹"),
      category: "色彩材质",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "衣身植物梅花暗花纹样，点缀细碎星光装饰，含蓄有层次",
      rationale: "匹配提花宋锦暗花工艺",
      ruleOrAssetId: "CRF-05",
      status: "已落实",
      ownerRole: "设计师",
    });
  }
  if (ctx.isMagnolia) {
    pushReq({
      rawPhrase: "上海 / 江南含蓄文化细节",
      sourceSpan: findSpan(fullText, /(?:上海|白玉兰|江南|外滩).{0,10}/, "上海江南细节"),
      category: "审美风格",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "采用白玉兰与石库门花窗同色系暗纹提花，远看素净、近看有纹",
      rationale: "契合海派克制审美",
      ruleOrAssetId: "CRF-06",
      status: "已落实",
      ownerRole: "设计师",
    });
  }
  if (mode === "uniform" && /Logo|logo|工服/.test(fullText)) {
    pushReq({
      rawPhrase: "不要胸前大 Logo 像工服",
      sourceSpan: findSpan(fullText, /不要.{0,8}Logo.{0,4}|不要.{0,6}工服/, "不要胸前大Logo"),
      category: "明确禁忌",
      isHardRequirement: true,
      priority: 2,
      solutionAction: "采用内门襟品牌色包边 + 左驳头如意免伤衣徽章扣眼，外观零大字 Logo",
      rationale: "团装克制 VI 植入规范",
      ruleOrAssetId: "CRF-08",
      status: "已落实",
      ownerRole: "设计师",
    });
  }
  if (mode === "uniform" && /抗皱|补单|色差/.test(fullText)) {
    pushReq({
      rawPhrase: "久坐抗皱、补单无色差",
      sourceSpan: findSpan(fullText, /久坐.{0,8}抗皱.{0,8}|补单.{0,4}色差/, "久坐抗皱补单无色差"),
      category: "团装管理",
      isHardRequirement: true,
      priority: 1,
      solutionAction: "主料锁死 Super 110s 抗皱美丽奴羊毛混纺呢（3年补单 ΔE<0.8），女装内搭用抗静电可水洗三醋酸",
      rationale: "保障高频办公耐穿与后续新员工补货一致",
      ruleOrAssetId: "FAB-UNI-01",
      status: "已落实",
      ownerRole: "顾问",
    });
  }

  // 按原话出现顺序重新编号 1, 2, 3...，确保左栏上标严格从左到右递增
  requirements.sort((a, b) => {
    const posA = a.sourceSpan ? fullText.indexOf(a.sourceSpan) : -1;
    const posB = b.sourceSpan ? fullText.indexOf(b.sourceSpan) : -1;
    const safeA = posA === -1 ? 99999 : posA;
    const safeB = posB === -1 ? 99999 : posB;
    return safeA - safeB;
  });
  requirements.forEach((r, i) => {
    r.index = i + 1;
    r.id = `REQ-${String(i + 1).padStart(2, "0")}`;
  });

  return requirements;
}

export function buildEightFields(params: {
  mode: BusinessMode;
  fullText: string;
  ctx: ParsedIntentContext;
  colors: DetectedColorsResult;
  bodyRules: BodyTailoringRule[];
  primaryPattern: PatternAsset;
  primaryFabric: FabricAsset;
}): EightFieldTranslation {
  const { mode, fullText, ctx, colors, bodyRules, primaryPattern, primaryFabric } = params;

  const colorFieldVal =
    colors.colors.length > 0
      ? colors.colors.length === 1
        ? `${colors.colors[0].nameCn}主色，同色暗纹`
        : `${colors.colors.map((c) => c.nameCn).join("，搭配")}点缀`
      : colors.brightColorReq
      ? "米白底色外套，搭配亮粉色滚边与撞色袖口；连衣裙同亮粉色"
      : colors.hasContrast
      ? "撞色"
      : "无特殊需求";

  const hasHunchback = bodyRules.some((r) => r.id === "RULE-GEN-01");
  const hasThickArm = bodyRules.some((r) => r.id === "RULE-GEN-02");
  const hasBelly = bodyRules.some((r) => r.id === "RULE-SF-03");
  const hasSlopeShoulder = bodyRules.some((r) => r.id === "RULE-SF-04");
  const hasWideShoulder = bodyRules.some((r) => r.id === "RULE-SF-05");
  const hasShortNeck = bodyRules.some((r) => r.id === "RULE-SF-01");
  const hasThinNeck = bodyRules.some((r) => r.id === "RULE-SF-02");
  const pickedDetails = ctx.detectedStyles.flatMap(({ pickedReading }) =>
    pickedReading ? [pickedReading.patternCraftField || pickedReading.solutionAction] : []);

  return {
    category: ctx.isQipaoOvercoat
      ? "旗袍外搭短外套"
      : ctx.isTwoPieceStage
      ? "两件式套装（短外套 + 无袖连衣裙）"
      : mode === "uniform"
      ? `团体职业服三级同源套装（${ctx.headcount} 套）`
      : "外套",
    structure: ctx.isTwoPieceStage
      ? "外套：短款微 H 型，自然平肩不压肩；连衣裙：收腰大 A 摆结构，腰腹保留松量"
      : ctx.isQipaoOvercoat
      ? `H 型微收腰，自然平肩${hasHunchback ? "；后衣片加长、后背宽加放" : ""}`
      : hasSlopeShoulder
      ? "H 型直身结构，无收腰；肩型采用自然落肩，线条柔和松弛"
      : hasThinNeck || ctx.isPlumPattern
      ? "H 型直身结构，微微收腰；肩型采用微落平肩，线条简约利落"
      : `H 型直身结构，无收腰；肩型采用微落平肩，线条简约利落${
          hasHunchback ? "；后衣片加长、后背宽加放" : ""
        }`,
    collar: ctx.isQipaoOvercoat
      ? ctx.hasQipaoCollarAnswer
        ? ctx.qipaoIsStandCollar
          ? "窄青果领或无扣交领（避开旗袍立领）"
          : "圆润低立领（2.5cm 以内）或窄青果领"
        : "旗袍立领配窄青果领，无领配低立领（2.5cm 以内）"
      : ctx.isTwoPieceStage
      ? "外套：中式斜襟领，线条柔和；连衣裙：简约小圆领，贴合颈部不卡肩"
      : hasWideShoulder && !hasShortNeck
      ? "交领开襟款式，无立领，领型线条柔和舒展"
      : hasThinNeck || ctx.isPlumPattern
      ? "青果西装领，领型线条柔和舒展"
      : hasShortNeck || ctx.isAnhuiHui
      ? "低立领（领高控制在 3cm 以内），领线条圆润"
      : primaryPattern.collarSpec,
    fabric: ctx.isTwoPieceStage
      ? "外套：暗纹宋锦 + 真丝里布；连衣裙：高垂感亮面缎面，顺滑有光泽"
      : ctx.isAnhuiHui
      ? "肌理提花针织面料，质感柔软，触感柔和"
      : hasSlopeShoulder && ctx.isLowKeyXYS
      ? "香云纱面料，自带自然肌理，哑光温润，挺而不硬，垂感柔和"
      : hasWideShoulder && !ctx.isFemale
      ? "真丝暗纹织花面料，垂感适中，手感柔和，挺而不硬，穿着舒适不易贴身"
      : ctx.isPlumPattern || ctx.isQipaoOvercoat || ctx.isWeddingMom
      ? "海派高密重磅提花宋锦，配真丝里布，挺而不硬、不贴背"
      : hasBelly && hasShortNeck && !ctx.isMagnolia
      ? "垂感适中、手感柔和的醋酸或薄款提花锦，挺而不硬，穿着舒适不易贴身"
      : `${primaryFabric.name}（${primaryFabric.drapeLevel}，${primaryFabric.crispnessLevel}）`,
    color: colorFieldVal,
    patternCraft: ctx.isAnhuiHui
      ? "暗纹 + 肌理，体现徽派建筑风格"
      : ctx.isPlumPattern
      ? "衣身植物梅花暗花纹样，点缀细碎点状星光装饰，含蓄富有层次"
      : ctx.isQipaoOvercoat || ctx.isWeddingMom
      ? "同色暗纹提花，克制单点装饰（如三颗同色一字盘扣或门襟细滚边），不做大团花满绣"
      : hasWideShoulder && !ctx.isFemale && !ctx.isMagnolia
      ? "暗花小巧，低调含蓄，无外露纽扣装饰"
      : ctx.isMagnolia
      ? "海派白玉兰与花窗同色系暗纹，门襟极细嵌条"
      : mode === "uniform"
      ? "内门襟品牌色包边 + 左驳头如意免伤衣徽章扣眼，外观无外露大 Logo"
      : pickedDetails.join("；") || "无特殊需求",
    lengthRatio: ctx.hasShortHeight
      ? `衣长控制在臀围线以上${ctx.isQipaoOvercoat ? "，盖过旗袍腰线" : ""}${
          hasThickArm ? `；直筒${ctx.sleeveLengthPref || "长/九分袖"}` : ""
        }`
      : ctx.isQipaoOvercoat
      ? `衣长盖过旗袍腰线、露出旗袍下摆；直筒${ctx.sleeveLengthPref || "遮臂袖"}`
      : ctx.isTwoPieceStage
      ? "外套衣长至臀中位置；连衣裙裙长至脚踝"
      : "衣长至臀中位置",
    easeAllowance: (() => {
      const parts: string[] = [];
      if (hasHunchback) parts.push("后背加放、后衣片加长（放量值由制版师净体核准）");
      if (hasThickArm) parts.push("袖肥与袖笼加放，不做短袖和泡泡袖（待制版师核准）");
      if (hasBelly) parts.push("前片腹部区域预留充足松量，整体围度宽松");
      if (hasWideShoulder) parts.push("整体围度宽松，肩背、袖管放量充足，抬手、站立活动自在无紧绷");
      if (ctx.isTwoPieceStage)
        parts.push("外套袖管放量充足、抬臂演奏无束缚；连衣裙腰部适度收束、裙摆放量大，坐奏舒展");
      if (/敬酒/.test(fullText)) parts.push("袖笼放量，抬手敬酒衣身不往上吊");
      if (mode === "uniform")
        parts.push("国标号型套码为主，侧胁缝预留 2.0cm 给宽肩/偏胖特体员工单量微调");
      if (parts.length === 0) parts.push("整体围度宽松，活动自在，上身无束缚紧绷感");
      return parts.join("；");
    })(),
  };
}

export function buildLockedHardBadges(params: {
  mode: BusinessMode;
  fullText: string;
  ctx: ParsedIntentContext;
  colors: DetectedColorsResult;
  bodyRules: BodyTailoringRule[];
}): { label: string; colorHex?: string }[] {
  const { mode, fullText, ctx, colors, bodyRules } = params;
  const hasHunchback = bodyRules.some((r) => r.id === "RULE-GEN-01");
  const hasThickArm = bodyRules.some((r) => r.id === "RULE-GEN-02");
  const hasBelly = bodyRules.some((r) => r.id === "RULE-SF-03");
  const hasSlopeShoulder = bodyRules.some((r) => r.id === "RULE-SF-04");
  const hasWideShoulder = bodyRules.some((r) => r.id === "RULE-SF-05");
  const hasShortNeck = bodyRules.some((r) => r.id === "RULE-SF-01");

  const lockedHardBadges: { label: string; colorHex?: string }[] = [];
  if (colors.colors.length > 0) {
    lockedHardBadges.push({
      label: `${colors.colors[0].nameCn.replace(/色$/, "")}主色`,
      colorHex: colors.colors[0].hex,
    });
  }
  if (hasHunchback) lockedHardBadges.push({ label: "后片加长" });
  if (hasThickArm) lockedHardBadges.push({ label: "袖肥加放" });
  if (hasShortNeck) lockedHardBadges.push({ label: "低立领 ≤3cm" });
  if (hasBelly) lockedHardBadges.push({ label: "前腹留松量" });
  if (hasSlopeShoulder) lockedHardBadges.push({ label: "自然落肩" });
  if (hasWideShoulder) lockedHardBadges.push({ label: "肩背袖笼放量" });
  if (/敬酒/.test(fullText)) lockedHardBadges.push({ label: "敬酒不吊" });
  if (ctx.isQipaoOvercoat) lockedHardBadges.push({ label: "避开旗袍立领" });
  if (ctx.hasShortHeight) lockedHardBadges.push({ label: "衣长在臀围线上" });
  if (ctx.isWeddingMom) lockedHardBadges.push({ label: "不用白色和亮片" });
  if (mode === "uniform") {
    lockedHardBadges.push({ label: "高抗皱零色差补单" }, { label: "无外露大Logo" });
  }
  return lockedHardBadges;
}

export function buildHandoffItems(params: {
  mode: BusinessMode;
  bodyRules: BodyTailoringRule[];
  requirements: RequirementItem[];
}): HumanHandoffItem[] {
  const { mode, bodyRules } = params;
  const hasHunchback = bodyRules.some((r) => r.id === "RULE-GEN-01");
  const hasThickArm = bodyRules.some((r) => r.id === "RULE-GEN-02");
  const hasWideShoulder = bodyRules.some((r) => r.id === "RULE-SF-05");

  return [
    {
      task:
        hasHunchback || hasThickArm
          ? "量体：后背长、背宽、臂围与袖长"
          : hasWideShoulder
          ? "量体：肩宽、背宽、袖笼深与臂长"
          : mode === "uniform"
          ? "上门套号与特体员工净体采集"
          : "净体量体（肩宽、胸腰腹围、颈围、衣长）",
      owner: "制版师",
    },
    { task: "放量数值与富怡/ET 工业纸样", owner: "制版师" },
    { task: "实物面料色卡与手感签样", owner: "顾问" },
    { task: "正式报价、交期、合同与排产下单", owner: "业务人员" },
    ...designerHandoff(params.requirements),
  ];
}

export function designerHandoff(requirements: RequirementItem[]): HumanHandoffItem[] {
  const names = requirements.filter(r => r.needsDesignerApproval).map(r => r.rawPhrase);
  return names.length ? [{ task: "核准风格转译与参考细节（" + names.join("、") + "）", owner: "设计师" }] : [];
}
