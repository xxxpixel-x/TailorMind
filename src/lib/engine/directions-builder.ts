import type { BodyTailoringRule } from "@/data/kb-body-rules";
import { exploreTiers } from "@/data/kb-style-lexicon";
import { pickedStyles, type DetectedColorsResult, type ParsedIntentContext } from "@/lib/engine/intent-parser";
import type {
  BusinessMode,
  DesignDirectionOption,
  EightFieldTranslation,
  FabricAsset,
  LiangYiPlanPackage,
  PatternAsset,
  VisualPromptSlot,
} from "@/lib/types";

export function compileDirectionPrompt(
  dir: DesignDirectionOption,
  pkg: Pick<LiangYiPlanPackage, "eightFields">
) {
  const colorLabel = pkg.eightFields.color.includes("无特殊需求")
    ? dir.swatches[0]?.label || "东方素雅深色"
    : pkg.eightFields.color;
  const styling = dir.styleVisualCue || "遵循海派克制审美，无大面积繁复刺绣与亮片";
  const cn = `${dir.title}设计效果图，挂拍或半身商业棚拍，暖米色宣纸背景。色彩严格为${colorLabel}，面料为${dir.fabricSuggestion}，结构卖点：${dir.bullets.join("，")}；${dir.commandEdits?.sleeveLength || ""}${pkg.eightFields.easeAllowance}。${styling}，细节工整清晰。`;
  const en = `${dir.styleVisualCue ? "" : "Haipai Neo-Chinese "}bespoke garment "${dir.title}", studio fashion presentation on warm rice paper background, fabric: ${dir.fabricSuggestion}, ${dir.styleVisualCue || "restrained tailoring with clean lines"}, natural soft studio lighting, ultra detailed --ar 4:5 --v 6.1`;
  const neg = "颜色跑偏, 大面积金花满绣, 廉价亮片, 紧身短袖, 泡泡袖, 卡通插画感";
  return { cn, en, neg };
}

interface DirectionInputs {
  mode: BusinessMode;
  ctx: ParsedIntentContext;
  colors: DetectedColorsResult;
  primaryPattern: PatternAsset;
  primaryFabric: FabricAsset;
  altFabric: FabricAsset;
  bodyRules: BodyTailoringRule[];
}

export function buildDirections(params: DirectionInputs & { eightFields: EightFieldTranslation }): DesignDirectionOption[] {
  const directions = baseDirections(params);
  const { ctx, eightFields } = params;
  const explored = ctx.primaryExploreStyle;
  const tiers = explored && exploreTiers(explored);
  const picked = pickedStyles(ctx);
  const readings = picked.map(s => s.pickedReading);
  const mainReading = readings[0];
  const conflicts = [...new Set(ctx.detectedStyles.flatMap(s => s.conflictAnswer ? [s.conflictAnswer] : []))];
  if (!explored && !mainReading && !conflicts.length) return directions;

  const ids = readings.map(r => r.assetId);
  const craftId = ids.find(id => id?.startsWith("CRF-"));
  const patternId = ids.some(id => id?.startsWith("PAT-")) ? params.primaryPattern.id : undefined;
  const fabric = ids.some(id => id?.startsWith("FAB-")) ? params.primaryFabric : undefined;
  const styleNames = picked.map(s => s.name).join("与");
  return directions.map(dir => {
    const tier = tiers?.find(t => t.directionId === dir.id);
    const name = explored && tier ? explored.name + " · " + tier.level : styleNames;
    const tag = tier ? dir.tag + " · " + tier.level : dir.tag;
    const detail = [tier?.detail, ...readings.map(r => r.patternCraftField), ...conflicts].filter(Boolean).join("；");
    if (!tier && !mainReading) return { ...dir, positioning: dir.positioning + "，" + detail, styleVisualCue: detail };
    const title = [name, dir.id === "accent" && mainReading ? mainReading.label : dir.tag.split(" · ")[1], eightFields.category].join(" · ");
    const fabricSuggestion = fabric?.name ?? dir.fabricSuggestion;
    const secondColor = params.colors.colors[1];
    const detailSwatch = secondColor ? { hex: secondColor.hex, label: secondColor.nameCn }
      : params.colors.hasContrast || params.colors.brightColorReq ? dir.swatches[1]
      : { hex: dir.swatches[0].hex, label: "同色细节参考" };
    return {
      ...dir, title, tag, styleVisualCue: detail,
      positioning: name + "，" + detail,
      bullets: [tier?.detail ?? mainReading.patternCraftField, fabricSuggestion, eightFields.lengthRatio],
      restraintNote: detail, collarAndCraftDiff: detail, garmentSummary: title + "，" + eightFields.structure,
      patternId: patternId ?? dir.patternId, fabricId: fabric?.id ?? dir.fabricId, fabricSuggestion,
      craftId: mainReading ? craftId : dir.craftId,
      swatches: [dir.swatches[0], detailSwatch],
      suitableFor: tier ? "希望尝试" + name + "这一档浓度的客户" : "偏好「" + mainReading.label + "」的客户",
      referenceImageUrl: dir.id === "accent" && mainReading?.imageUrl ? mainReading.imageUrl : dir.referenceImageUrl,
      referenceImageCaption: dir.id === "accent" && mainReading?.imageUrl
        ? "风格细节参考 · " + mainReading.label
        : dir.referenceImageCaption,
    };
  });
}

function baseDirections(params: DirectionInputs): DesignDirectionOption[] {
  const { mode, ctx, colors, primaryPattern, primaryFabric, altFabric } = params;
  const mainColor = colors.colors[0];
  const colorLabel = mainColor
    ? mainColor.nameCn.replace(/色$/, "")
    : colors.hasContrast
    ? "撞色"
    : "深色";
  const mainHex = mainColor?.hex || "#1F1D1A";
  const secHex = mainColor?.secondaryHex || "#4B4740";

  // 场景 1：团体职业服
  if (mode === "uniform") {
    return [
      {
        id: "classic",
        tag: "A · 稳妥",
        title: `${colorLabel}精纺呢三级同源套装`,
        swatches: [
          { hex: mainHex, label: mainColor?.nameCn || "深海藏青" },
          { hex: "#A98A4D", label: "内里香槟金包边" },
        ],
        bullets: [
          "高管微立领，顾问折角窄驳领",
          "110 支抗皱羊毛呢，3 年补单零色差",
          "左驳头如意扣眼，不扎伤面料",
        ],
        referenceImageUrl: "/generated/dir-bank-a.jpg",
        referenceImageCaption: "深海藏青缺角微立领精纺呢效果图",
        patternId: "PAT-UNI-01",
        fabricId: "FAB-UNI-01",
        craftId: "CRF-08",
        positioning: "金融政企稳重克制序列",
        restraintNote: "主色占 85% 以上，企业色藏于内门襟与袖叉暗眼",
        garmentSummary: "三档同源母版，大部队套码、特体胁片预留放量",
        collarAndCraftDiff: "缺角微立领 / 窄青果驳领 + 免伤衣如意扣眼",
        fabricSuggestion: "Super 110s 高支抗皱美丽奴羊毛混纺呢",
        suitableFor: "强调国际专业信任感的金融机构与集团总部",
        hardReqGuarantee: "已锁定品牌主色、高抗皱免打理、特体预留缝份",
      },
      {
        id: "accent",
        tag: "B · 一处亮点",
        title: `${colorLabel}海派细滚边职业套服`,
        swatches: [
          { hex: mainHex, label: mainColor?.nameCn || "深海藏青" },
          { hex: "#A98A4D", label: "1.5mm 香槟金细边" },
        ],
        bullets: [
          "迎宾与女装斜襟嵌一道 1.5mm 金边",
          "女装内搭玉兰暗纹抗静电三醋酸",
          "远看统一严谨，近看有海派辨识度",
        ],
        referenceImageUrl: "/generated/dir-bank-b.jpg",
        referenceImageCaption: "深海藏青斜襟香槟金细滚边效果图",
        patternId: "PAT-UNI-03",
        fabricId: "FAB-UNI-02",
        craftId: "CRF-03",
        positioning: "门厅一眼可辨的海派轻仪式感",
        restraintNote: "全衣仅领缘一道极细嵌条，杜绝外露大 Logo",
        garmentSummary: "高管/顾问/迎宾三档视觉梯度更分明",
        collarAndCraftDiff: "偏斜襟 1.5mm 细滚边 + 袖叉末粒金线锁眼",
        fabricSuggestion: "精纺羊毛混纺 + 抗静电可机洗三醋酸职业缎",
        suitableFor: "注重贵宾厅第一眼东方气韵的私行或高端场馆",
        hardReqGuarantee: "已锁定品牌色、抗静电不吸腿、可机洗内搭",
      },
      {
        id: "modern",
        tag: "C · 简洁现代",
        title: `${colorLabel}几何分割轻弹职业装`,
        swatches: [
          { hex: mainHex, label: mainColor?.nameCn || "水墨深灰" },
          { hex: "#D5D1C8", label: "浅灰阶梯拼色" },
        ],
        bullets: [
          "建筑线条分割替代传统盘扣",
          "索罗娜弹力呢，久坐肘膝不鼓包",
          "去工服化剪裁，下班社交无违和",
        ],
        referenceImageUrl: "/generated/dir-bank-c.jpg",
        referenceImageCaption: "建筑几何分割轻弹职业装效果图",
        patternId: "PAT-UNI-02",
        fabricId: "FAB-UNI-03",
        craftId: "CRF-04",
        positioning: "现代轻商务去工服化方向",
        restraintNote: "以建筑比例分割出层次，零繁琐装饰",
        garmentSummary: "全天候机洗免烫，5 件起快反补单",
        collarAndCraftDiff: "低立领暗门襟 + 几何拼色结构线",
        fabricSuggestion: "索罗娜生物基弹力微肌理斜纹呢",
        suitableFor: "年轻化或文创、科创类高审美团队",
        hardReqGuarantee: "已锁定高频耐穿、久坐微弹、免烫易打理",
      },
    ];
  }

  // 场景 2：婚礼母亲 / 旗袍外搭（完全贴合该客户，零商务套话）
  if (ctx.isQipaoOvercoat || ctx.isWeddingMom) {
    return [
      {
        id: "classic",
        tag: "A · 稳妥",
        title: `${colorLabel}暗纹宋锦短外套`,
        swatches: [
          { hex: mainHex, label: colorLabel },
          { hex: secHex, label: "同色梅枝暗纹" },
        ],
        bullets: [
          "H 型微收腰，盖过旗袍腰线",
          "远看素净，近看有同色暗花",
          "三颗同色一字盘扣，端庄不老气",
        ],
        referenceImageUrl: "/generated/dir-wedding-a.jpg",
        referenceImageCaption: "酒红梅枝暗纹宋锦短外套效果图",
        patternId: "PAT-SF-02",
        fabricId: "FAB-SF-01",
        craftId: "CRF-05",
        positioning: "稳妥端庄的主婚人礼服短外套",
        restraintNote: "同色暗纹替代满绣大花，不抢新娘风头",
        garmentSummary: `${colorLabel}提花宋锦短外套，后片加长、直筒袖加放袖肥`,
        collarAndCraftDiff: "窄青果领避让旗袍立领，三颗同色盘扣",
        fabricSuggestion: "海派高密重磅提花宋锦 + 真丝里布",
        suitableFor: "希望喜庆得体、稳妥不出错的婚礼母亲",
        hardReqGuarantee: `已锁定${colorLabel}、后背与袖肥放量、拒绝大花满绣`,
      },
      {
        id: "accent",
        tag: "B · 一处亮点",
        title: `${colorLabel}香云纱外套 · 金边门襟`,
        swatches: [
          { hex: mainHex, label: colorLabel },
          { hex: "#A98A4D", label: "古金嵌条" },
        ],
        bullets: [
          "哑光温润，酒店灯光下不刺眼",
          "门襟一道 1.5mm 古金细边点睛",
          "自然落肩，柔和弱化肩背弧线",
        ],
        referenceImageUrl: "/generated/dir-wedding-b.jpg",
        referenceImageCaption: "酒红哑光香云纱古金细边效果图",
        patternId: "PAT-SF-04",
        fabricId: "FAB-SF-02",
        craftId: "CRF-03",
        positioning: "温润贵气、仅留一道金边焦点",
        restraintNote: "全身只留门襟 1.5mm 细滚边一处亮点",
        garmentSummary: `${colorLabel}自然落肩哑光外套，后背宽加放不贴背`,
        collarAndCraftDiff: "门襟极细古金滚边 + 柔和肩袖过渡",
        fabricSuggestion: "重磅哑光香云纱（或哑光三醋酸提花）",
        suitableFor: "喜欢低调贵气、怕亮面面料显胖的母亲",
        hardReqGuarantee: `已锁定${colorLabel}、遮手臂直筒袖、哑光不显老`,
      },
      {
        id: "modern",
        tag: "C · 简洁现代",
        title: `${colorLabel}织花绸交领外套`,
        swatches: [
          { hex: mainHex, label: colorLabel },
          { hex: secHex, label: "小团花暗纹" },
        ],
        bullets: [
          "无扣交领，绝不碰旗袍立领",
          "一体贴边，线条最干净利落",
          "肩背与袖管放量最足，敬酒轻松",
        ],
        referenceImageUrl: "/generated/dir-wedding-c.jpg",
        referenceImageCaption: "酒红织花绸无扣交领短外套效果图",
        patternId: "PAT-SF-06",
        fabricId: "FAB-SF-03",
        craftId: "CRF-01",
        positioning: "最现代利落、彻底摆脱传统妈妈装感",
        restraintNote: "零外露纽扣、零花哨刺绣，靠真丝垂感取胜",
        garmentSummary: `${colorLabel}无扣交领短外套，一体式门襟贴边`,
        collarAndCraftDiff: "无立领交领彻底规避与旗袍立领冲突",
        fabricSuggestion: "重磅桑蚕丝小团花暗纹织花绸（或三醋酸）",
        suitableFor: "审美现代、最在意不老气和抬手自在的母亲",
        hardReqGuarantee: `已锁定${colorLabel}、后片加长、宽直筒袖`,
      },
    ];
  }

  // 场景 3：舞台演出两件套
  if (ctx.isTwoPieceStage) {
    return [
      {
        id: "classic",
        tag: "A · 稳妥",
        title: "米白宋锦斜襟短外套 + 亮粉大摆裙",
        swatches: [
          { hex: "#EAE4D7", label: "米白宋锦" },
          { hex: "#D9578E", label: "亮粉亮面缎" },
        ],
        bullets: [
          "短款平肩外套配高垂感大 A 摆裙",
          "袖管放量足，抬手坐奏不紧绷",
          "滚边与撞色袖口呼应，户外极上镜",
        ],
        referenceImageUrl: "/cases/shangfu/image5.jpeg",
        referenceImageCaption: "案例三实物",
        patternId: "PAT-SF-03",
        fabricId: "FAB-SF-05",
        craftId: "CRF-02",
        positioning: "上服舞台演奏两件套实证方案",
        restraintNote: "素雅米白压住亮粉明度，舞台醒目不杂乱",
        garmentSummary: "斜襟短外套配脚踝长无袖大摆裙",
        collarAndCraftDiff: "斜襟一字盘扣配真丝流苏 + 翻折撞色袖口",
        fabricSuggestion: "暗纹宋锦 + 高垂感亮面缎面",
        suitableFor: "户外舞台独奏或室内音乐会演出的演奏者",
        hardReqGuarantee: "已锁定两件套、抬臂坐奏放量与明快上镜色",
      },
      {
        id: "accent",
        tag: "B · 一处亮点",
        title: "月白暗纹外套 · 撞色宽袖口套装",
        swatches: [
          { hex: "#E5E7EB", label: "月白提花" },
          { hex: "#C84B7A", label: "胭脂粉翻折袖" },
        ],
        bullets: [
          "抬手演奏时宽幅撞色袖口成焦点",
          "连衣裙腰腹留松量，坐奏不勒腰",
          "真丝里布顺滑，长时间演出透气",
        ],
        referenceImageUrl: "/cases/shangfu/image6.jpeg",
        referenceImageCaption: "案例三连衣裙实物",
        patternId: "PAT-SF-03",
        fabricId: "FAB-SF-01",
        craftId: "CRF-09",
        positioning: "强化手部演奏动态视觉记忆",
        restraintNote: "仅袖口与内搭裙用明色，其余保持月白素净",
        garmentSummary: "外柔内亮，演奏与谢幕动作舒展",
        collarAndCraftDiff: "6.5cm 宽幅翻折撞色袖口",
        fabricSuggestion: "提花宋锦 + 高垂亮缎",
        suitableFor: "古筝、琵琶、提琴等手部镜头多的舞台演奏",
        hardReqGuarantee: "已锁定抬手松量、坐奏大摆与上镜光泽",
      },
      {
        id: "modern",
        tag: "C · 简洁现代",
        title: "素雅青果领短外套 + 亮缎长裙",
        swatches: [
          { hex: "#EAE4D7", label: "玉兰米白" },
          { hex: "#D9578E", label: "玫瑰亮粉" },
        ],
        bullets: [
          "窄青果领替代盘扣，现代大气",
          "去掉流苏挂饰，演奏零缠绕隐患",
          "演出后外套可日常单穿复穿率高",
        ],
        referenceImageUrl: "/cases/shangfu/image3.jpeg",
        referenceImageCaption: "案例二实物",
        patternId: "PAT-SF-02",
        fabricId: "FAB-SF-05",
        craftId: "CRF-01",
        positioning: "现代极简礼服感，零饰品干扰演奏",
        restraintNote: "无盘扣流苏，纯靠缎面光泽与廓形出彩",
        garmentSummary: "利落短外套配工字褶长裙",
        collarAndCraftDiff: "无扣窄青果领，轻盈无束缚",
        fabricSuggestion: "三醋酸提花 + 高垂亮面缎",
        suitableFor: "偏爱现代音乐厅礼服风格、忌装饰钩挂琴弦的客户",
        hardReqGuarantee: "已锁定抬手坐奏松量与明快上镜效果",
      },
    ];
  }

  // 场景 4：通用个人高级私定外套（按客户特征精准定制）
  const colorTitle = mainColor ? mainColor.nameCn.replace(/色$/, "") : "素雅";
  const fabricShort =
    primaryFabric.name.match(/提花宋锦|宋锦|香云纱|织花绸|三醋酸提花|三醋酸|真丝暗纹|真丝|肌理针织|针织|羊毛呢|亮面缎|醋酸/)?.[0] ||
    primaryFabric.name.replace(/（.*?）/g, "").slice(0, 6);
  return [
    {
      id: "classic",
      tag: "A · 稳妥",
      title: `${colorTitle}低立领 H 型${fabricShort}外套`,
      swatches: [
        { hex: mainHex, label: mainColor?.nameCn || "待定主色" },
        { hex: secHex, label: "同色暗纹" },
      ],
      bullets: [
        `${primaryPattern.silhouetteType.slice(0, 12)}`,
        `${primaryPattern.collarSpec.slice(0, 14)}`,
        `面料挺而不硬，久穿不贴身`,
      ],
      referenceImageUrl:
        primaryPattern.id === "PAT-SF-02"
          ? "/cases/shangfu/image4.jpeg"
          : primaryPattern.id === "PAT-SF-04"
          ? "/generated/dir-forum-b.jpg"
          : primaryPattern.id === "PAT-SF-05"
          ? "/cases/shangfu/image10.jpeg"
          : primaryPattern.id === "PAT-SF-06"
          ? "/generated/dir-forum-c.jpg"
          : "/generated/dir-forum-a.jpg",
      referenceImageCaption:
        primaryPattern.id === "PAT-SF-02"
          ? "案例二实物"
          : primaryPattern.id === "PAT-SF-04"
          ? "哑光香云纱细嵌条效果图"
          : primaryPattern.id === "PAT-SF-05"
          ? "案例五实物"
          : primaryPattern.id === "PAT-SF-06"
          ? "重磅真丝无扣交领效果图"
          : "海派低立领玉兰暗纹外套效果图",
      patternId: primaryPattern.id,
      fabricId: primaryFabric.id,
      craftId: "CRF-06",
      positioning: "上服经典海派比例，出错率最低",
      restraintNote: "同色系暗纹为主，H 型衣长至臀中",
      garmentSummary: `${primaryPattern.silhouetteType}，${primaryPattern.shoulderSpec}`,
      collarAndCraftDiff: primaryPattern.collarSpec,
      fabricSuggestion: primaryFabric.name,
      suitableFor: "看重正式端庄与体态修饰稳妥度的客户",
      hardReqGuarantee: "已覆盖全部体征松量与领型约束",
    },
    {
      id: "accent",
      tag: "B · 一处亮点",
      title: ctx.isAnhuiHui
        ? "徽派马头墙撞色肌理针织外套"
        : `${colorTitle}哑光香云纱 · 细嵌条外套`,
      swatches: ctx.isAnhuiHui
        ? [
            { hex: "#9B9891", label: "粉墙浅灰" },
            { hex: "#353432", label: "黛瓦炭灰" },
          ]
        : [
            { hex: mainHex, label: mainColor?.nameCn || "深乌金褐" },
            { hex: "#A8432F", label: "1.5mm 细嵌条" },
          ],
      bullets: ctx.isAnhuiHui
        ? [
            "肩胸马头墙阶梯撞色，有地域特色",
            "肌理提花针织，柔软微弹不拘束",
            "3cm 以内圆角低立领不卡脖",
          ]
        : [
            "门襟一道 1.5mm 极细滚边提神",
            "自然落肩柔和舒展，哑光内敛",
            "远看素净，近距离显手工细节",
          ],
      referenceImageUrl: ctx.isAnhuiHui
        ? "/cases/shangfu/image10.jpeg"
        : "/generated/dir-forum-b.jpg",
      referenceImageCaption: ctx.isAnhuiHui ? "案例五实物" : "哑光香云纱细嵌条效果图",
      patternId: ctx.isAnhuiHui ? "PAT-SF-05" : "PAT-SF-04",
      fabricId: ctx.isAnhuiHui ? "FAB-SF-06" : "FAB-SF-02",
      craftId: ctx.isAnhuiHui ? "CRF-04" : "CRF-03",
      positioning: "留出一处克制文化或工艺记忆点",
      restraintNote: "全身只保留一处结构分割或极细滚边",
      garmentSummary: ctx.isAnhuiHui ? "马头墙阶梯分割低立领夹克" : "自然落肩哑光细嵌条外套",
      collarAndCraftDiff: ctx.isAnhuiHui ? "阶梯撞色分割 + 菱格肌理" : "1.5mm 极细门襟滚边",
      fabricSuggestion: ctx.isAnhuiHui ? "肌理提花针织" : "非遗香云纱",
      suitableFor: "希望衣服有含蓄文化质感与故事性的客户",
      hardReqGuarantee: "已覆盖全部领型、松量与色彩要求",
    },
    {
      id: "modern",
      tag: "C · 简洁现代",
      title: `${colorTitle}无扣交领织花绸外套`,
      swatches: [
        { hex: mainHex, label: mainColor?.nameCn || "待定主色" },
        { hex: secHex, label: "小巧团花暗纹" },
      ],
      bullets: [
        "无立领交领开襟，颈肩零压迫",
        "一体式门襟贴边，无外露纽扣",
        "肩背与袖管放量充足，活动自在",
      ],
      referenceImageUrl: "/generated/dir-forum-c.jpg",
      referenceImageCaption: "重磅真丝无扣交领效果图",
      patternId: "PAT-SF-06",
      fabricId: altFabric.id,
      craftId: "CRF-01",
      positioning: "极简无扣海派现代廓形",
      restraintNote: "零多余装饰，靠重磅面料垂感与剪裁线条立住气场",
      garmentSummary: "无扣交领开襟 + 下摆两侧挡布开衩",
      collarAndCraftDiff: "交领一体贴边，无立领无外露扣",
      fabricSuggestion: altFabric.name,
      suitableFor: "偏爱极简大气、排斥高立领和纽扣束缚的客户",
      hardReqGuarantee: "已覆盖全部体征松量与场合要求",
    },
  ];
}

export function buildVisualSlots(params: {
  mode: BusinessMode;
  ctx: ParsedIntentContext;
  colors: DetectedColorsResult;
  primaryPattern: PatternAsset;
  primaryFabric: FabricAsset;
  eightFields: EightFieldTranslation;
  bodyRules: BodyTailoringRule[];
  directions: DesignDirectionOption[];
}): VisualPromptSlot[] {
  const { mode, ctx, colors, primaryPattern, primaryFabric, eightFields, bodyRules, directions } =
    params;

  const lockedColorCn =
    colors.colors.length > 0
      ? colors.colors.map((c) => c.nameCn).join("、")
      : colors.hasContrast
      ? "撞色"
      : "素雅深色（待客户确认色卡）";
  const lockedColorEn =
    colors.colors.length > 0
      ? colors.colors.map((c) => c.nameEn).join(" and ")
      : "refined muted oriental tone";

  const taboos = bodyRules.map((r) => r.taboo).join(", ");
  const firstDir = directions[0];
  const styleCue = ctx.primaryExploreStyle
    ? "三款并列对照，" + directions.map(d => d.tag + "：" + d.styleVisualCue).join("；")
    : firstDir?.styleVisualCue;

  return [
    {
      slotId: "design_effect",
      titleCn: "成衣正背面设计图",
      titleEn: "DESIGN EFFECT",
      subLabel: `${eightFields.category} · ${lockedColorCn}`,
      seedreamPromptCn: `${eightFields.category}设计效果图，正背面平铺在暖米色纸面背景。主色为${lockedColorCn}，面料为${primaryFabric.name}，${eightFields.structure}，${eightFields.collar}，${eightFields.lengthRatio}，${eightFields.easeAllowance}。${styleCue || "遵循克制海派风格，无多余装饰"}，商业柔光棚拍。`,
      midjourneyPromptEn: `${
        ctx.isQipaoOvercoat
          ? "Haipai Neo-Chinese cropped jacket designed to layer over a qipao"
          : mode === "uniform"
          ? "Haipai coordinated corporate uniform collection"
          : "Haipai Neo-Chinese tailored jacket"
      }, front and back flatlay on warm rice paper background, strictly in ${lockedColorEn}, structured soft drape fabric, ${styleCue || "clean silhouette"}, soft studio light --ar 4:3 --v 6.1`,
      negativePrompt: `满身大红大花, 亮片网纱, 老气刺绣, ${taboos}`,
      cameraLightingSpec: "85mm 平视商业棚拍 | 柔和双侧漫射光",
      imageUrl: firstDir?.referenceImageUrl || "/cases/shangfu/image4.jpeg",
      imageSource: "preset_reference",
      visualCheckNote: `参考图取自「${firstDir?.referenceImageCaption || "上服实物"}」，提示词已锁定「${lockedColorCn}」与本次版型松量`,
    },
    {
      slotId: "details",
      titleCn: "领口 · 袖型 · 工艺细节",
      titleEn: "CRAFT DETAILS",
      subLabel: `${eightFields.collar.slice(0, 22)}`,
      seedreamPromptCn: `${eightFields.category}局部工艺微距三联图（主色${lockedColorCn}）：1. ${eightFields.collar}；2. ${eightFields.easeAllowance}（直筒袖与肩袖顺滑走线）；3. ${styleCue || eightFields.patternCraft}。细节工整清晰。`,
      midjourneyPromptEn: `Close-up tailoring craftsmanship triptych strictly in ${lockedColorEn}: refined collar edge, relaxed flattering sleeve armhole, ${styleCue || "subtle tone-on-tone jacquard detail"} --ar 4:3 --v 6.1`,
      negativePrompt: "线头毛糙, 泡泡袖, 紧身短袖, 廉价亮片",
      cameraLightingSpec: "100mm 微距 f/5.6 | 45° 侧逆光",
      imageUrl:
        mode === "uniform"
          ? "/generated/asset-crf-08.jpg"
          : ctx.isMagnolia
          ? "/generated/asset-crf-06.jpg"
          : directions[1]?.referenceImageUrl || "/generated/dir-wedding-b.jpg",
      imageSource: "preset_reference",
    },
    {
      slotId: "fabric_pattern",
      titleCn: "面料肌理与色卡",
      titleEn: "FABRIC SWATCH",
      subLabel: `${primaryFabric.name} · ${lockedColorCn}`,
      seedreamPromptCn: `高定面料色卡微距摄影：严格呈现${lockedColorCn}的${primaryFabric.name}，左侧展示挺而不硬的自然垂坠折痕，右侧放大呈现${styleCue || "同色系克制暗纹经纬肌理"}，D65标准显色光。`,
      midjourneyPromptEn: `Macro textile swatch flatlay strictly in ${lockedColorEn}, ${primaryFabric.composition}, structured soft drape folds and ${styleCue || "subtle tone-on-tone jacquard weave close-up"}, D65 studio light --ar 4:3 --v 6.1`,
      negativePrompt: "刺眼反光, 大面积明花印花, 色偏",
      cameraLightingSpec: "垂直俯拍 | D65 标准显色光源",
      imageUrl:
        mode === "uniform"
          ? "/generated/swatch-navy-wool.jpg"
          : ctx.isQipaoOvercoat || ctx.isWeddingMom
          ? "/generated/swatch-burgundy-songjin.jpg"
          : primaryFabric.id === "FAB-UNI-02"
          ? "/generated/swatch-magnolia-triacetate.jpg"
          : primaryFabric.id === "FAB-UNI-03"
          ? "/generated/swatch-sorona-twill.jpg"
          : ctx.isMagnolia
          ? "/generated/asset-crf-06.jpg"
          : directions[2]?.referenceImageUrl || "/cases/shangfu/image12.jpeg",
      imageSource: "preset_reference",
    },
    {
      slotId: "lookbook",
      titleCn: "场合上身穿搭参考",
      titleEn: "SCENE LOOKBOOK",
      subLabel: "仅作风格与色彩方向参考，合身以打样为准",
      seedreamPromptCn: `${
        ctx.isQipaoOvercoat || ctx.isWeddingMom
          ? `50岁左右气质温婉的中国母亲在温馨酒店婚礼现场自然微笑，身穿${lockedColorCn}${primaryFabric.name}海派短外套搭在旗袍外面，宽松遮臂袖型，后背平整不贴身，端庄现代不老气`
          : mode === "uniform"
          ? `现代上海金融与商务空间内的团队群像，身穿统一${lockedColorCn}海派同源职业装，姿态专业得体`
          : `气质儒雅的客户在目标场合穿着${lockedColorCn}${primaryFabric.name}海派定制${primaryPattern.category}，穿着舒展松弛`
      }，${styleCue ? styleCue + "，" : ""}自然柔和光影，真实商业人像。`,
      midjourneyPromptEn: `${
        ctx.isQipaoOvercoat || ctx.isWeddingMom
          ? `Graceful 52-year-old Chinese mother at an upscale hotel wedding wearing a ${lockedColorEn} tailored Haipai cropped jacket layered over a qipao, flattering relaxed sleeves, modern restrained elegance`
          : `Editorial portrait in modern Shanghai wearing a tailored ${lockedColorEn} Haipai bespoke garment, comfortable drape`
      }, ${styleCue ? styleCue + ", " : ""}natural soft lighting --ar 3:4 --v 6.1`,
      negativePrompt: `紧绷勒肉, 显胖短袖, 满身金花亮片, ${taboos}`,
      cameraLightingSpec: "50mm 人像定焦 f/2.8 | 自然环境漫射光",
      imageUrl:
        ctx.isQipaoOvercoat || ctx.isWeddingMom
          ? "/generated/lookbook-wedding.jpg"
          : mode === "uniform"
          ? "/generated/lookbook-bank.jpg"
          : !ctx.isFemale
          ? "/generated/lookbook-forum.jpg"
          : "/cases/shangfu/image3.jpeg",
      imageSource: "preset_reference",
    },
  ];
}
