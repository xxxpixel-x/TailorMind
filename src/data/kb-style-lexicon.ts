import type { BusinessMode, DirectionId } from "@/lib/types";

export const STYLE_EXPLORE_OPTION = "说不上来，看三个方向";

export interface StyleReading {
  label: string;
  solutionAction: string;
  patternCraftField: string;
  searchKeywords: string[];
  assetId?: string;
  imageUrl?: string;
  legacyAnswer?: string;
  sourceLevel: "verified_shangfu_case" | "asset_reference" | "designer_proposal";
  reviewed: boolean;
}

export interface StyleIntensity {
  directionId: DirectionId;
  level: "浓" | "中" | "淡";
  detail: string;
}

export interface StyleTension {
  id: string;
  occasionRegex?: RegExp;
  otherStyleIds?: string[];
  question: string;
  whyItMatters: string;
  quickAnswers: string[];
}

export interface StyleEntry {
  id: string;
  name: string;
  aliases: string[];
  triggerRegex: RegExp;
  ignorePhraseRegex?: RegExp; // 已有具体含义的局部短语
  skipIfExplicitRegex?: RegExp;
  bespokeOnly?: boolean;
  question: string;
  whyItMatters: string;
  readings: [StyleReading, StyleReading, StyleReading];
  intensity: [StyleIntensity, StyleIntensity, StyleIntensity];
  tensions: StyleTension[];
  reviewed: boolean;
}

function reading(label: string, solutionAction: string, keywords: string[], assetId?: string,
  reference?: Pick<StyleReading, "imageUrl" | "legacyAnswer" | "sourceLevel">): StyleReading {
  return {
    label, solutionAction, searchKeywords: keywords, patternCraftField: keywords.join("、"),
    assetId, sourceLevel: assetId ? "asset_reference" : "designer_proposal", reviewed: false, ...reference,
  };
}

// 三条做法依次对应稳妥、一处亮点、简洁现代。极简在现代方向最浓。
function tiers(classic: string, accent: string, modern: string, strongestModern = false): StyleEntry["intensity"] {
  return [
    { directionId: "classic", level: strongestModern ? "淡" : "浓", detail: classic },
    { directionId: "accent", level: "中", detail: accent },
    { directionId: "modern", level: strongestModern ? "浓" : "淡", detail: modern },
  ];
}

export const STYLE_LEXICON: StyleEntry[] = [
  {
    id: "STY-HAIPAI", name: "海派", aliases: ["老上海", "上海味道", "上海味儿", "海派", "民国风"],
    triggerRegex: /老上海|上海味道|上海味儿|海派(?:味道|味儿|韵味|风情)|民国风/,
    question: "您喜欢的老上海味道，更像哪一种？",
    whyItMatters: "确认客户看重的是扣子、面料还是领边，整件只留一处点题。",
    readings: [
      reading("带点传统盘扣的韵味", "门襟用一组手工一字盘扣点题，其余不加装饰", ["手工一字盘扣", "素面门襟"], "CRF-02",
        { imageUrl: "/cases/shangfu/image5.jpeg", legacyAnswer: "盘扣点题", sourceLevel: "verified_shangfu_case" }),
      reading("远看素净、近看有暗花", "选用暗纹提花面料，远看素净、近看有纹，不加刺绣", ["同色暗纹提花", "不加刺绣"], "FAB-SF-03",
        { imageUrl: "/cases/shangfu/image12.jpeg", legacyAnswer: "暗纹面料", sourceLevel: "verified_shangfu_case" }),
      reading("领口门襟嵌一道细边", "领口与门襟走 1.5mm 异色细嵌条，其余保持素面", ["1.5mm 异色细嵌条", "素面衣身"], "CRF-03",
        { imageUrl: "/cases/shangfu/image7.jpeg", legacyAnswer: "细嵌条滚边", sourceLevel: "verified_shangfu_case" }),
    ],
    intensity: tiers("斜襟配同色盘扣，保留经典海派比例", "素面门襟只嵌一道细边", "保留柔和的领口弧线，门襟收净"),
    tensions: [], reviewed: false,
  },
  {
    id: "STY-RETRO", name: "复古", aliases: ["复古", "怀旧", "年代感", "港风", "vintage", "旧时光"],
    triggerRegex: /复古|怀旧|年代感|vintage|港风|旧时光/i,
    question: "您说的复古，更喜欢哪个年代的感觉？",
    whyItMatters: "年代感可以来自盘扣、布面或肩线，选定后才能决定打样重点。",
    readings: [
      reading("老上海那种优雅韵味", "斜襟用一组同色一字盘扣，保留老上海的柔和线条", ["同色一字盘扣", "柔和斜襟"], "CRF-02",
        { imageUrl: "/generated/dir-wedding-a.jpg", sourceLevel: "asset_reference" }),
      reading("温润低调的民国书卷气", "选哑光香云纱，靠布面的温润光泽表现书卷气", ["哑光香云纱", "温润布面"], "FAB-SF-02",
        { imageUrl: "/cases/shangfu/image7.jpeg", sourceLevel: "asset_reference" }),
      reading("90 年代港风的利落廓形", "肩线清晰，衣身宽直，资产库暂无对应母版，交设计师确定", ["平直肩线", "宽直衣身"]),
    ],
    intensity: tiers("斜襟与同色盘扣保留鲜明的年代轮廓", "只在门襟留一组复古扣", "用微弧领尖带出年代感，衣身保持利落"),
    tensions: [], reviewed: false,
  },
  {
    id: "STY-NEW-CHINESE", name: "新中式", aliases: ["新中式", "国风", "东方韵味"],
    triggerRegex: /新中式|国风|东方韵味/,
    ignorePhraseRegex: /民国风/g,
    skipIfExplicitRegex: /马头墙|徽派|梅花|交领|立领|香云纱|白玉兰|石库门|职业装|团装|工作制服|简约大气的新中式/,
    question: "您想穿出哪一种中式味道？", whyItMatters: "确定用领型、门襟还是拼色体现中式特点。",
    readings: [
      reading("端端正正的传统领子", "低立领配直身衣片，领边圆润", ["圆角低立领", "直身衣片"], "PAT-SF-01"),
      reading("素净利落的交叠领口", "交领无外露扣，衣身素净", ["无扣交领", "素净衣身"], "PAT-SF-06"),
      reading("用两块颜色拼出几何线条", "肩胸用阶梯形撞色分割，边缘清晰", ["阶梯撞色分割"], "CRF-04"),
    ],
    intensity: tiers("传统领口与斜襟呼应，轮廓端正", "仅在门襟保留交叠线条", "衣身走直线，仅留中式小弧领"),
    tensions: [], reviewed: false,
  },
  {
    id: "STY-MINIMAL", name: "极简", aliases: ["极简", "极素", "去装饰", "性冷淡", "简约"],
    triggerRegex: /极简|性冷淡|去装饰|极素|(?:日系|现代|特别|非常|偏)简约/,
    question: "您希望衣服简单到什么程度？", whyItMatters: "确认是去掉外露装饰、保留暗纹，还是让衣服更日常。",
    readings: [
      reading("看不到扣子，只留干净线条", "门襟做一体贴边，隐藏扣合，整件无外露装饰", ["无扣贴边", "干净直线"], "CRF-01"),
      reading("远看是素色，近看有暗花", "选同色织花绸，以暗花代替外加装饰", ["同色织花绸", "细小暗花"], "FAB-SF-03"),
      reading("布料垂顺，平时穿也自在", "用垂顺醋酸面料，减少隆重感", ["垂顺醋酸", "平整素面"], "FAB-SF-04"),
    ],
    intensity: tiers("素面衣身保留一处经典领边", "隐藏扣子，只留近看可见的同色纹理", "彻底无扣无饰，让连贯的裁剪线条成为焦点", true),
    tensions: [], reviewed: false,
  },
  {
    id: "STY-QUIET-LUXURY", name: "静奢", aliases: ["静奢", "老钱风", "知识分子风", "松弛感", "书卷气", "文人风"],
    triggerRegex: /老钱风?|静奢|知识分子风?|松弛感|书卷气|文人风?|清冷高级/, bespokeOnly: true,
    ignorePhraseRegex: /正式感与松弛感/g,
    question: "您喜欢的低调，更接近哪种穿在身上的感觉？", whyItMatters: "同样是素色，面料的光泽、厚度和弹性会改变穿着感受。",
    readings: [
      reading("布面温润，有点读书人的气质", "用哑光香云纱保留自然肌理", ["哑光香云纱", "自然肌理"], "FAB-SF-02"),
      reading("厚实有形，细看才看得到花纹", "用重磅织花绸撑起衣身，暗纹控制在同色系", ["重磅织花绸", "同色暗纹"], "FAB-SF-03"),
      reading("柔软有一点弹性，看着斯文", "用微弹肌理针织贴合动作，袖口收净", ["微弹针织", "平整袖口"], "FAB-SF-06"),
    ],
    intensity: tiers("大面积哑光面料配同色层次，衣身挺而不硬", "仅在近看处留温润的织纹", "素净衣身用柔和肩线带一点松弛感"),
    tensions: [], reviewed: false,
  },
  {
    id: "STY-ELEGANT-SOCIALITE", name: "名媛", aliases: ["名媛", "小香风", "千金风", "贵气", "礼服感"],
    triggerRegex: /名媛风?|小香风|千金风?|贵气|华丽感?|礼服感|富贵感/,
    question: "您希望精致感最先从哪里看出来？", whyItMatters: "确认整件的光泽强度和最醒目的细节。",
    readings: [
      reading("走动时有细碎的星光", "同色暗花中织入微光纬纱，走动时轻闪", ["星光暗纹", "微光纬纱"], "CRF-05"),
      reading("缎面有光，上镜有气场", "用高垂感亮面缎保留流动光泽", ["高垂亮缎", "流动光泽"], "FAB-SF-05"),
      reading("只在领边有一道精致细线", "用极细异色滚边勾出领缘，其余素面", ["极细领缘滚边", "素面衣身"], "CRF-03"),
    ],
    intensity: tiers("以连贯缎面光泽和垂顺比例体现礼服感", "仅在领边留一道细光", "用干净肩线和微光布面带出精致感"),
    tensions: [], reviewed: false,
  },
];

export interface StyleMatch {
  styleId: string;
  name: string;
  matchedSpan: string;
  isFallback: boolean;
  entry?: StyleEntry;
}

// 体感、面料属性、场合用语和通用衣着描述不单独发起风格追问。
export const FALLBACK_STYLE_STOP_WORDS = [
  "中式风", "新中式风", "商务风", "职业风", "海派风", "整体风", "整体的风", "服装风", "穿衣风",
  "正式感", "氛围感", "松弛感", "束缚感", "层次感", "肌理感", "质感", "骨感", "垂感",
  "压迫感", "仪式感", "上镜感", "立体感", "高级感", "卡脖感", "信任感", "线条感", "舒适感",
  "紧绷感", "手感", "触感", "体感", "肤感", "光感", "美感", "感觉", "动感", "量感", "厚重感",
  "轻盈感", "存在感", "安全感", "亲切感", "专业感", "设计感", "高级风", "整体感", "距离感",
  "防风", "通风", "挡风", "透风", "避风", "大风", "冷风", "有风",
];

// 回填句中的“港风”“老上海”等词只解释原需求，不作为新需求。
export function withoutStyleAnswers(text: string): string {
  return text.replace(/(?:风格确认|风格主调)(?:[（(][^）)]+[）)])?[:：][^；;。！？\n]*|老上海味道体现在(?:盘扣点题|暗纹面料|细嵌条滚边)/g, " ");
}

export function styleSourceText(text: string): string {
  return withoutStyleAnswers(text).replace(/(?:追问确认(?:[（(][^）)]+[）)])?|参考图识别)[:：][^；;\n]*/g, " ");
}

const COMMON_FALLBACK_STYLES = /法式|韩系|日系|先锋|解构|英伦|美式|欧美|中性|学院|工装|甜美|通勤|侘寂|森系|原宿|日杂|机能|暗黑|赛博|废土|波西米亚|巴洛克|洛可可|哥特|朋克|雅痞|多巴胺/;
const STYLE_SUFFIX = /风格|味道|味儿|风(?!格|头|景|险|衣|度|扇|口|雨)|感(?!觉|受|到|染|冒|动|谢)/;
const FALLBACK_PHRASE = new RegExp(
  "(?:" + COMMON_FALLBACK_STYLES.source + ")(?:" + STYLE_SUFFIX.source + ")?|酷$|" +
  "[\\p{Script=Han}a-zA-Z0-9]{1,8}?(?:" + STYLE_SUFFIX.source + ")", "gu",
);

// “很酷”和“造型酷一点”都在说风格，“跑酷”“严酷”等词保留原义。
function isCoolStyle(phrase: string, following: string): boolean {
  return /(?:^|很|挺|真|更|够|非常|特别|比较|看起来|显得)酷$/.test(phrase) ||
    (/^一[点些]/.test(following) && !/[跑优残严冷苛]酷$/.test(phrase));
}

function blankSpan(span: string): string {
  return " ".repeat(span.length);
}

function fallbackNames(source: string): Map<string, number> {
  const names = new Map<string, number>();
  // 口语引导词换成等长空格，命中位置仍能对应原话。
  const chunks = source.replace(/[\s，,、。；;：:！？!?“”「」（）()]+|想尝试|我想要|我想|想要|喜欢|希望|偏向|偏好|带着|带点|带有|有点|那种|那股|那份|来点|来个|加点|再加|做件|换成|一点|一些|想走|想试试|想做|想穿|兼顾|以及|但是|同时|不要|需要|要|和|与|又|但|的|也|偏|有/g, blankSpan);
  for (const chunk of chunks.matchAll(/\S+/g)) {
    const phrase = chunk[0].replace(/^(?:(?:一?个|一?件|一?套|走|做|尝试|试试|定制|比较|很|更|带点))+/, "");
    const start = chunk.index + chunk[0].length - phrase.length;
    for (const match of phrase.matchAll(FALLBACK_PHRASE)) {
      const name = match[0];
      const index = start + match.index;
      if (name === "酷" && !isCoolStyle(phrase, source.slice(index + 1, index + 3))) continue;
      if (FALLBACK_STYLE_STOP_WORDS.some(word => name.replace(/风格$/, "风").endsWith(word))) continue;
      if (STYLE_LEXICON.some(entry => entry.triggerRegex.test(name) || entry.aliases.includes(name))) continue;
      if (!names.has(name)) names.set(name, index);
    }
  }
  return names;
}

function findStyleMatches(text: string, mode: BusinessMode): StyleMatch[] {
  const source = styleSourceText(text);
  const remaining = source.split("");
  const hits: { index: number; style: StyleMatch }[] = [];
  for (const entry of STYLE_LEXICON) {
    if ((entry.bespokeOnly && mode !== "bespoke") || entry.skipIfExplicitRegex?.test(source)) continue;
    const candidate = entry.ignorePhraseRegex ? source.replace(entry.ignorePhraseRegex, blankSpan) : source;
    const pattern = new RegExp("(?:" + entry.triggerRegex.source + ")(?:的?(?:味道|味儿|风格))?", entry.triggerRegex.flags + "g");
    const matches = [...candidate.matchAll(pattern)];
    const first = matches[0];
    if (!first) continue;
    // 同一词条只报首次，但每个命中片段都要留给词典，避免兜底拆词。
    for (const match of matches) remaining.fill(" ", match.index, match.index + match[0].length);
    hits.push({ index: first.index, style: { styleId: entry.id, name: entry.name, matchedSpan: first[0], isFallback: false, entry } });
  }
  for (const [name, index] of fallbackNames(remaining.join(""))) {
    hits.push({ index, style: { styleId: "FALLBACK", name, matchedSpan: name, isFallback: true } });
  }
  return hits.sort((a, b) => a.index - b.index).map(hit => hit.style);
}

export function detectFallbackStyle(text: string): string | undefined {
  return findStyleMatches(text, "bespoke").find(style => style.isFallback)?.name;
}

export function matchStyleLexicon(text: string, mode: BusinessMode): StyleMatch[] {
  return findStyleMatches(text, mode).slice(0, 2);
}

export function exploreTiers(style: StyleMatch): StyleEntry["intensity"] {
  return style.entry?.intensity ?? tiers(
    "用整体轮廓和面料一起表现" + style.name,
    "只在门襟或领口留一处" + style.name + "细节",
    "保持素净轮廓，仅用一处同色细节轻轻呼应" + style.name,
  );
}
