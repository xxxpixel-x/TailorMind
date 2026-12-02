import { STYLE_EXPLORE_OPTION, styleSourceText, withoutStyleAnswers } from "@/data/kb-style-lexicon";
import type { StyleMatch, StyleReading, StyleTension } from "@/data/kb-style-lexicon";
import { searchStyleLexiconTool } from "@/lib/kb-tools";
import type { BusinessMode } from "@/lib/types";

export interface DetectedColor {
  nameCn: string;
  nameEn: string;
  hex: string;
  secondaryHex: string;
  matchedSpan: string;
}

export interface DetectedColorsResult {
  colors: DetectedColor[];
  hasContrast: boolean;
  brightColorReq: boolean;
}

const COLOR_DEFINITIONS: {
  regex: RegExp;
  nameCn: string;
  nameEn: string;
  hex: string;
  secondaryHex: string;
}[] = [
  {
    regex: /酒红(?:色|那种)?|绛红(?:色)?|勃艮第|红一点.{0,6}酒红/,
    nameCn: "酒红色",
    nameEn: "deep burgundy wine red",
    hex: "#6E1F2B",
    secondaryHex: "#57202A",
  },
  {
    regex: /枣红(?:色)?|暗红(?:色)?/,
    nameCn: "暗红色",
    nameEn: "muted dark crimson",
    hex: "#7A2426",
    secondaryHex: "#5E1C1E",
  },
  {
    regex: /正红(?:色)?|中国红|朱红(?:色)?/,
    nameCn: "朱砂正红",
    nameEn: "refined vermilion red",
    hex: "#A82D26",
    secondaryHex: "#87231D",
  },
  {
    regex: /深海藏青|深海蓝|藏青(?:色)?|海蓝(?:色)?|深蓝(?:色)?/,
    nameCn: "深海藏青",
    nameEn: "deep ocean navy blue",
    hex: "#1F304D",
    secondaryHex: "#2D4263",
  },
  {
    regex: /香槟金|香槟(?:色)?/,
    nameCn: "香槟金",
    nameEn: "muted champagne gold",
    hex: "#A98A4D",
    secondaryHex: "#C7AF7A",
  },
  {
    regex: /墨绿(?:色)?|黛绿(?:色)?|松绿(?:色)?/,
    nameCn: "黛墨绿",
    nameEn: "deep pine emerald green",
    hex: "#244339",
    secondaryHex: "#1B332B",
  },
  {
    regex: /米白(?:色)?|象牙白|月白(?:色)?/,
    nameCn: "米白色",
    nameEn: "warm ivory white",
    hex: "#EAE4D7",
    secondaryHex: "#D5CCBC",
  },
  {
    regex: /亮粉(?:色)?|玫粉(?:色)?|粉色/,
    nameCn: "亮粉色",
    nameEn: "vibrant rose pink",
    hex: "#D9578E",
    secondaryHex: "#F0A3C2",
  },
  {
    regex: /浅灰(?:色)?|水墨灰|银灰(?:色)?/,
    nameCn: "水墨浅灰",
    nameEn: "soft ink mist grey",
    hex: "#9B9891",
    secondaryHex: "#3C3A37",
  },
  {
    regex: /紫红(?:色)?|茄紫|紫色/,
    nameCn: "绛紫色",
    nameEn: "muted plum purple",
    hex: "#582C4D",
    secondaryHex: "#44213B",
  },
  {
    regex: /玄墨黑|墨黑(?:色)?|玄黑(?:色)?|黑色/,
    nameCn: "玄墨黑",
    nameEn: "midnight ink black",
    hex: "#1F1D1A",
    secondaryHex: "#383530",
  },
];

export function detectColors(text: string): DetectedColorsResult {
  const colors: DetectedColor[] = [];
  for (const def of COLOR_DEFINITIONS) {
    const m = text.match(def.regex);
    if (m) {
      colors.push({
        nameCn: def.nameCn,
        nameEn: def.nameEn,
        hex: def.hex,
        secondaryHex: def.secondaryHex,
        matchedSpan: m[0],
      });
    }
  }
  const hasContrast = /撞色/.test(text);
  const brightColorReq = /色彩.{0,4}明快|明快有活力/.test(text);
  return { colors, hasContrast, brightColorReq };
}

export function findSpan(text: string, regex: RegExp, fallback: string): string {
  const m = text.match(regex);
  return m ? m[0].trim() : fallback;
}

export interface ParsedIntentContext {
  detectedStyles: DetectedStyle[];
  styleConflict?: StyleConflict;
  primaryExploreStyle?: DetectedStyle;
  isFemale: boolean;
  isWeddingMom: boolean;
  isQipaoOvercoat: boolean;
  isTwoPieceStage: boolean;
  isNotOld: boolean;
  isOldShanghai: boolean;
  oldShanghaiAccent: string;
  referenceImageCount: number;
  referencePick: string;
  hasVisionNote: boolean;
  isAnhuiHui: boolean;
  isPlumPattern: boolean;
  isMagnolia: boolean;
  isLowKeyXYS: boolean;
  isFormal: boolean;
  isBusinessCasual: boolean;
  hasSeasonOrVenue: boolean;
  seasonSpan: string;
  hasQipaoCollarAnswer: boolean;
  qipaoIsStandCollar: boolean;
  hasSleeveLengthAnswer: boolean;
  sleeveLengthPref: string;
  hasOldStyleAnswer: boolean;
  hasShortHeight: boolean;
  heightSpan: string;
  hasConflictLooseSlim: boolean;
  headcount: number;
  searchKeywords: string[];
  styleKeywords: string[];
}

export interface DetectedStyle extends StyleMatch {
  pickedReading?: StyleReading;
  pickedExplore: boolean;
  tensionId?: string;
  tensionAnswer?: string;
  conflictAnswer?: string;
}

export interface StyleConflict extends Pick<StyleTension, "id" | "question" | "whyItMatters" | "quickAnswers"> {
  styleNames: string[];
  answer?: string;
  primaryStyleName?: string;
}

export function pickedStyles(ctx: ParsedIntentContext) {
  const main = ctx.styleConflict?.primaryStyleName;
  return ctx.detectedStyles.filter((s): s is DetectedStyle & { pickedReading: StyleReading } => !!s.pickedReading)
    .sort((a, b) => Number(b.name === main) - Number(a.name === main));
}

function parseStyleChoices(text: string, mode: BusinessMode) {
  const paragraphs = text.split(/[；;。！？\n]/).map(p => p.trim());
  const detectedStyles: DetectedStyle[] = searchStyleLexiconTool({ rawText: text, mode }).map(style => {
    let pickedReading: StyleReading | undefined;
    let pickedExplore = false;
    for (const paragraph of paragraphs) {
      const reply = paragraph.match(/风格确认[（(]([^）)]+)[）)][:：]\s*(.+)$/);
      if (reply && (reply[1] === style.name || style.entry?.aliases.includes(reply[1]))) {
        const answer = reply[2].trim();
        pickedReading = style.entry?.readings.find(r => r.label === answer || r.legacyAnswer === answer);
        pickedExplore = answer === STYLE_EXPLORE_OPTION;
      } else if (!reply) {
        const legacy = style.entry?.readings.find(r => r.legacyAnswer && paragraph.includes(r.legacyAnswer));
        if (legacy) { pickedReading = legacy; pickedExplore = false; }
      }
    }
    return { ...style, pickedReading, pickedExplore };
  });

  const source = styleSourceText(text);
  const conflicts: StyleConflict[] = [];
  for (const style of detectedStyles) {
    for (const tension of style.entry?.tensions ?? []) {
      const other = detectedStyles.find(s => tension.otherStyleIds?.includes(s.styleId));
      if (tension.occasionRegex?.test(source) || other) {
        conflicts.push({ ...tension, styleNames: other ? [other.name, style.name] : [style.name] });
      }
    }
  }
  if (detectedStyles.length === 2 && !conflicts.some(c => c.styleNames.length === 2)) {
    const names = detectedStyles.map(s => s.name);
    conflicts.push({ id: "PAIR", styleNames: names, question: "「" + names.join("」和「") + "」，您更想突出哪一种？",
      whyItMatters: "主调决定整体轮廓，另一种只在局部呼应。", quickAnswers: names.map(name => name + "为主") });
  }
  const answers = paragraphs.map(p => p.match(/风格主调[:：]\s*(.+)$/)?.[1]);
  for (const conflict of conflicts) {
    const answer = answers.findLast(a => a && conflict.quickAnswers.includes(a));
    if (answer) {
      conflict.answer = answer;
      if (conflict.styleNames.length === 2) conflict.primaryStyleName = conflict.styleNames[conflict.quickAnswers.indexOf(answer)];
    }
  }
  const styleConflict = conflicts.find(c => !c.answer) ?? conflicts.at(-1);
  for (const style of detectedStyles) {
    const relevant = conflicts.filter(c => c.styleNames.includes(style.name));
    const current = relevant.find(c => !c.answer) ?? relevant.at(-1);
    style.tensionId = current?.id;
    style.tensionAnswer = current?.answer;
    style.conflictAnswer = relevant.map(c => c.answer).filter(Boolean).join("，") || undefined;
  }
  const explored = detectedStyles.filter(s => s.pickedExplore);
  const primaryExploreStyle = explored.find(s => s.name === styleConflict?.primaryStyleName) ?? explored[0];
  return { detectedStyles, styleConflict, primaryExploreStyle };
}

export function parseIntentContext(
  rawText: string,
  mode: BusinessMode,
  referenceImageCount = 0
): ParsedIntentContext {
  const styles = parseStyleChoices(rawText, mode);
  const text = withoutStyleAnswers(rawText);
  const isQipaoOvercoat =
    /(?:穿在|搭在|配在?).{0,4}旗袍.{0,4}外|旗袍.{0,4}外搭|旗袍外套/.test(text);
  const isWeddingMom =
    /(?:女儿|儿子|孩子).{0,5}结婚|婚礼|婚宴|主婚人|母亲外套/.test(text);
  const isTwoPieceStage =
    /演出服|演奏|坐奏|连衣裙.{0,4}外套|外套.{0,4}连衣裙/.test(text);
  const isFemale =
    isQipaoOvercoat ||
    isWeddingMom ||
    /妈妈|母亲|女式|女装|连衣裙|套裙|婆婆|丈母娘|梅花|青果|优雅/.test(text);
  const isNotOld = /(?:别|不要|不).{0,3}老气|显年轻/.test(text);
  const haipai = styles.detectedStyles.find(s => s.styleId === "STY-HAIPAI");
  const isOldShanghai = !!haipai;
  const oldShanghaiAccent = haipai?.pickedReading?.legacyAnswer ?? "";
  const hasVisionNote = /参考图识别[:：]/.test(text);
  const referencePick = Array.from(text.matchAll(/参考图最喜欢(领型|颜色|面料|廓形)/g)).at(-1)?.[1] ?? "";
  const isAnhuiHui = /安徽|徽派|马头墙/.test(text);
  const isPlumPattern = /梅花/.test(text);
  const isMagnolia = /白玉兰|玉兰|外滩|石库门|江南/.test(text);
  const isLowKeyXYS = /内敛|低调|香云纱|溜肩/.test(text);
  const isFormal = /正式|端庄|论坛|演讲|礼服|大场合/.test(text);
  const isBusinessCasual = /商务|休闲|肌理/.test(text);

  const seasonMatch = text.match(
    /(?:1[012]|[1-9])\s*月(?:底|初|中)?(?:[，,、\s]*(?:酒店|室内|户外))?|(?:春|夏|秋|冬)(?:季|末|初)?(?:[，,、\s]*(?:酒店|室内|户外|草坪|宴会))?|酒店室内|户外舞台/
  );
  const hasSeasonOrVenue = Boolean(seasonMatch);
  const seasonSpan = seasonMatch ? seasonMatch[0] : "";

  // 面谈可补录或改口。「还没定」保留缺口，以最后一次明确记录更新领型。
  const collarAnswer = Array.from(text.matchAll(/(?:旗袍[^，。；\n]{0,4}?|客户回复[:：]\s*)(立领|无领|还没定)/g)).at(-1)?.[1];
  const hasQipaoCollarAnswer = collarAnswer === "立领" || collarAnswer === "无领";
  const qipaoIsStandCollar = collarAnswer === "立领";

  const sleeveMatch = Array.from(text.matchAll(/长袖|九分袖|七分袖/g)).at(-1);
  const hasSleeveLengthAnswer = Boolean(sleeveMatch);
  const sleeveLengthPref = sleeveMatch ? sleeveMatch[0] : "";

  const hasOldStyleAnswer = /颜色暗沉|花纹太满|款式宽大/.test(text);

  const heightMatch = text.match(/身高\s*1[45]\d|个子.{0,2}矮|娇小/);
  const hasShortHeight = Boolean(heightMatch);
  const heightSpan = heightMatch ? heightMatch[0] : "";

  const hasConflictLooseSlim = /宽松/.test(text) && /显瘦/.test(text);
  const headcountMatch = text.match(/(\d+)\s*(?:名|位|人|套)/);
  const headcount = headcountMatch ? Number(headcountMatch[1]) : mode === "uniform" ? 30 : 1;

  const kws: string[] = [];
  if (isQipaoOvercoat) kws.push("旗袍", "短外套", "青果西装领", "提花宋锦");
  if (isWeddingMom) kws.push("婚礼", "女式", "提花宋锦", "端庄");
  if (isTwoPieceStage) kws.push("两件式套装", "演出服", "亮面缎", "斜襟");
  if (isAnhuiHui) kws.push("徽派马头墙", "阶梯撞色", "肌理提花针织");
  if (isPlumPattern) kws.push("梅花暗纹", "提花宋锦", "青果西装领");
  if (isMagnolia) kws.push("上海白玉兰", "石库门窗棂");
  if (isLowKeyXYS) kws.push("香云纱", "自然落肩", "内敛低调");
  if (/(?:脖子|颈).{0,4}短|卡脖|领子?.{0,4}(?:不要|不能|别).{0,3}高/.test(text)) {
    kws.push("低立领", "短颈");
  }
  if (/肚腩|小肚子/.test(text)) kws.push("肚腩", "H型", "醋酸");
  if (/肩背.{0,4}宽|宽厚|身形偏高|压肩/.test(text)) kws.push("宽肩", "交领", "重磅真丝");
  if (mode === "uniform") kws.push("团装", "抗皱", "高管", "顾问", "迎宾");

  // 显式收集风格调性关键词，供六维解构自动回溯来源，无需在证据层重复维护风格正则。
  const styleKeywords = styles.detectedStyles.flatMap(s => [
    s.name, s.matchedSpan, ...(s.pickedReading?.searchKeywords ?? []),
  ]);
  kws.push(...styleKeywords);
  if (isAnhuiHui) styleKeywords.push("徽派", "安徽");
  if (isMagnolia) styleKeywords.push("白玉兰", "江南");

  return {
    ...styles,
    isFemale,
    isWeddingMom,
    isQipaoOvercoat,
    isTwoPieceStage,
    isNotOld,
    isOldShanghai,
    oldShanghaiAccent,
    referenceImageCount,
    referencePick,
    hasVisionNote,
    isAnhuiHui,
    isPlumPattern,
    isMagnolia,
    isLowKeyXYS,
    isFormal,
    isBusinessCasual,
    hasSeasonOrVenue,
    seasonSpan,
    hasQipaoCollarAnswer,
    qipaoIsStandCollar,
    hasSleeveLengthAnswer,
    sleeveLengthPref,
    hasOldStyleAnswer,
    hasShortHeight,
    heightSpan,
    hasConflictLooseSlim,
    headcount,
    searchKeywords: Array.from(new Set(kws)),
    styleKeywords: Array.from(new Set(styleKeywords)),
  };
}
