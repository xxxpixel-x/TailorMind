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

export const OLD_SHANGHAI_ACCENTS: Record<string, { action: string; assetId: string }> = {
  盘扣点题: { action: "门襟用一组手工一字盘扣点题，其余不加装饰", assetId: "CRF-02" },
  暗纹面料: { action: "选用暗纹提花面料，远看素净、近看有纹，不加刺绣", assetId: "FAB-SF-03" },
  细嵌条滚边: { action: "领口与门襟走 1.5mm 异色细嵌条，其余保持素面", assetId: "CRF-03" },
};

export const OLD_SHANGHAI_RE = /老上海|上海味道|上海味儿|海派(?:味道|味儿|韵味|风情)|民国风/;

export function parseIntentContext(
  text: string,
  mode: BusinessMode,
  referenceImageCount = 0
): ParsedIntentContext {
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
  const isOldShanghai = OLD_SHANGHAI_RE.test(text);
  const oldShanghaiAccent = Array.from(text.matchAll(/盘扣点题|暗纹面料|细嵌条滚边/g)).at(-1)?.[0] ?? "";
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
  // 客户选定点题方式后只检索对应工艺，避免需求写盘扣、方案却配嵌条。
  if (isOldShanghai) {
    kws.push(
      ...({
        盘扣点题: ["一字盘扣", "盘扣"],
        暗纹面料: ["暗纹", "织花"],
        细嵌条滚边: ["嵌条", "滚边"],
      }[oldShanghaiAccent] ?? ["海派"])
    );
  }
  if (/(?:脖子|颈).{0,4}短|卡脖|领子?.{0,4}(?:不要|不能|别).{0,3}高/.test(text)) {
    kws.push("低立领", "短颈");
  }
  if (/肚腩|小肚子/.test(text)) kws.push("肚腩", "H型", "醋酸");
  if (/肩背.{0,4}宽|宽厚|身形偏高|压肩/.test(text)) kws.push("宽肩", "交领", "重磅真丝");
  if (mode === "uniform") kws.push("团装", "抗皱", "高管", "顾问", "迎宾");

  // 显式收集风格调性关键词，供六维解构自动回溯来源，无需在证据层重复维护风格正则。
  const styleKeywords: string[] = [];
  if (isOldShanghai) styleKeywords.push("老上海", "海派");
  if (isAnhuiHui) styleKeywords.push("徽派", "安徽");
  if (isMagnolia) styleKeywords.push("白玉兰", "江南");

  return {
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
