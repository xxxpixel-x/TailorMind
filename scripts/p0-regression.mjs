import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const file = specifier.endsWith(".ts") ? specifier : specifier + ".ts";
      const target = path.join(rootDir, "src", file.slice(2));
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { runLiangYiAgent: runAgent } = await import("@/lib/agent-engine.ts");
const { CASE_KB } = await import("@/data/kb-cases.ts");
const { DEMO_PRESET_PROMPTS } = await import("@/data/demo-scenarios.ts");
const { STYLE_EXPLORE_OPTION, STYLE_LEXICON, detectFallbackStyle } = await import("@/data/kb-style-lexicon.ts");
const { searchStyleLexiconTool } = await import("@/lib/kb-tools.ts");
const { formatFollowUpAnswer, pendingAsks, questionSource } = await import("@/lib/workbench-asks.ts");
const { dimensionEvidence, emotionEvidence, resourceEvidence } = await import("@/lib/workbench-evidence.ts");
const { verifyRequirementCoverage } = await import("@/lib/verifier.ts");
const { sanitizeLlmAssetId } = await import("@/lib/engine/llm-runner.ts");
const { compileDirectionPrompt } = await import("@/lib/engine/directions-builder.ts");
const { localCommand } = await import("@/lib/workbench-commands.ts");
const { applyOrderCommand, undoOrderCommand } = await import("@/lib/workbench-orders.ts");
const runLiangYiAgent = params => runAgent({ ...params, customConfig: { localOnly: true } });

let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log("  [PASS]", msg);
  } else {
    console.error("  [FAIL]", msg);
    failed++;
  }
}

console.log("========================================");
console.log("P0 验收 1：婚礼旗袍外搭原话实测");
console.log("========================================");
const s1 =
  "我女儿下个月结婚，我想做一件穿在旗袍外面的外套，酒红色。我有点驼背，手臂也粗，想遮一下，但别太老气。";
const r1 = (await runLiangYiAgent({ mode: "bespoke", conversation: [{ role: "advisor", content: s1 }] })).plan;
console.log("  输入:", s1);
console.log("  引擎:", r1.modelUsed);
console.log(
  "  抽出的需求:",
  r1.requirements.map((x) => `${x.index}.${x.rawPhrase}[${x.status}|归属:${x.ownerRole}${x.needsMasterApproval ? "|待制版师核准" : ""}]`).join(" ; ")
);
console.log("  八项色彩:", r1.eightFields.color, "| 品类:", r1.eightFields.category, "| 领型:", r1.eightFields.collar);
console.log("  追问:", r1.followUpQuestions.map((q) => q.question).join(" / "));
console.log("  三个方向:", r1.proposal.directions.map((d) => `${d.tag} ${d.title} (${d.bullets.join("，")})`).join(" | "));
console.log("  核对器:", `allPassed=${r1.verification.allPassed}, 已落实=${r1.verification.passedCount}, 推断=${r1.verification.inferredCount}, 待追问=${r1.verification.pendingAskCount}, 未处理短句=${r1.verification.unhandledClauseCount}`);

const reqBlob1 = r1.requirements.map((x) => `${x.rawPhrase} ${x.sourceSpan}`).join(" ");
assert(/婚礼|结婚/.test(reqBlob1), "需求覆盖「婚礼」");
assert(/旗袍/.test(reqBlob1), "需求覆盖「旗袍外搭」");
assert(/酒红/.test(reqBlob1), "需求覆盖「酒红」");
assert(/驼背/.test(reqBlob1), "需求覆盖「驼背」");
assert(/手臂.{0,3}粗/.test(reqBlob1), "需求覆盖「手臂粗」");
assert(/老气/.test(reqBlob1), "需求覆盖「别老气」");
assert(r1.eightFields.color.includes("酒红"), "八项【色彩】锁定酒红");
assert(r1.eightFields.category.includes("旗袍"), "八项【品类】识别为旗袍外搭短外套");
assert(r1.followUpQuestions.some((q) => q.question.includes("旗袍") && q.question.includes("领")), "追问包含「旗袍是什么领」");
assert(r1.followUpQuestions.length <= 3, "追问数量不超过 3 个");
assert(r1.verification.allPassed === false, "存在待追问项时核对器不误报全部通过");
assert(r1.verification.unhandledClauseCount === 0, "原话所有短句均已被需求覆盖（无漏抽）");
const dirBlob1 = r1.proposal.directions.map((d) => `${d.title} ${d.bullets.join(" ")}`).join(" ");
assert(!/正式会议|日常商务|羊绒衫/.test(dirBlob1), "三个方向无无关商务套话");
const nonBodyMasterWrong = r1.requirements.filter(
  (r) => (r.category === "场合礼仪" || r.category === "审美风格") && (r.ownerRole === "制版师" || r.needsMasterApproval)
);
assert(nonBodyMasterWrong.length === 0, "场合与审美条目未错误归属制版师");
const bodyMasterRight = r1.requirements.filter((r) => /驼背|手臂/.test(r.rawPhrase));
assert(bodyMasterRight.every((r) => r.ownerRole === "制版师" && r.needsMasterApproval === true), "驼背与手臂粗正确归属制版师且标待制版师核准");

// P0-2 漏抽告警反向测试
const s1Leak = s1 + "另外我预算不能超过两千块。";
const r1Leak = (await runLiangYiAgent({ mode: "bespoke", conversation: [{ role: "advisor", content: s1Leak }] })).plan;
assert(r1Leak.verification.unhandledClauseCount >= 1 && r1Leak.verification.allPassed === false, "P0-2 反向测试：附加未覆盖短句「另外我预算不能超过两千块」触发未处理标红告警");

console.log("\n========================================");
console.log("P0 验收 2：换说法测试");
console.log("========================================");
const s2 = "我想要红一点的，酒红那种，胳膊有点粗，背有点驼。";
const r2 = (await runLiangYiAgent({ mode: "bespoke", conversation: [{ role: "advisor", content: s2 }] })).plan;
console.log("  输入:", s2);
console.log("  八项色彩:", r2.eightFields.color);
console.log("  命中规则:", r2.requirements.map((x) => `${x.rawPhrase}(${x.ruleOrAssetId || "-"})`).join(" ; "));
assert(r2.eightFields.color.includes("酒红"), "识别「我想要红一点的，酒红那种」→ 酒红");
assert(r2.requirements.some((x) => x.ruleOrAssetId === "RULE-GEN-02"), "识别「胳膊有点粗」→ RULE-GEN-02");
assert(r2.requirements.some((x) => x.ruleOrAssetId === "RULE-GEN-01"), "识别「背有点驼」→ RULE-GEN-01");

console.log("\n========================================");
console.log("P0 验收 3：没提颜色测试");
console.log("========================================");
const s3 = "想做一件中式外套，脖子短不能太高，有点肚腩喜欢宽松。";
const r3 = (await runLiangYiAgent({ mode: "bespoke", conversation: [{ role: "advisor", content: s3 }] })).plan;
console.log("  输入:", s3);
console.log("  八项色彩:", r3.eightFields.color);
console.log("  追问:", r3.followUpQuestions.map((q) => q.question).join(" / "));
assert(r3.eightFields.color === "无特殊需求", "没提颜色时八项【色彩】为「无特殊需求」");
assert(r3.followUpQuestions.some((q) => q.question.includes("颜色")), "没提颜色时生成颜色追问");

console.log("\n========================================");
console.log("P0 验收 4：上服 6 个官方真实案例回归测试");
console.log("========================================");
const official6 = CASE_KB.slice(0, 6);
const caseChecks = [
  (ef) =>
    ef.category.includes("外套") &&
    /H\s*型/.test(ef.structure) &&
    /无收腰/.test(ef.structure) &&
    /低立领/.test(ef.collar) &&
    /3cm/.test(ef.collar) &&
    ef.color === "无特殊需求" &&
    /臀中/.test(ef.lengthRatio) &&
    /腹/.test(ef.easeAllowance),
  (ef) =>
    ef.category.includes("外套") &&
    /微.*收腰/.test(ef.structure) &&
    /青果/.test(ef.collar) &&
    /宋锦/.test(ef.fabric) &&
    ef.color === "无特殊需求" &&
    /梅花|植物/.test(ef.patternCraft) &&
    /臀中/.test(ef.lengthRatio),
  (ef) =>
    /两件式|套装/.test(ef.category) &&
    /A\s*摆/.test(ef.structure) &&
    /斜襟/.test(ef.collar) &&
    /缎面/.test(ef.fabric) &&
    /亮粉|米白/.test(ef.color) &&
    /脚踝/.test(ef.lengthRatio) &&
    /抬臂|坐奏/.test(ef.easeAllowance),
  (ef) =>
    ef.category.includes("外套") &&
    /自然落肩/.test(ef.structure) &&
    /低立领/.test(ef.collar) &&
    /3cm/.test(ef.collar) &&
    /香云纱/.test(ef.fabric) &&
    ef.color === "无特殊需求" &&
    /腹/.test(ef.easeAllowance),
  (ef) =>
    ef.category.includes("外套") &&
    /微落平肩/.test(ef.structure) &&
    /低立领/.test(ef.collar) &&
    /针织/.test(ef.fabric) &&
    ef.color.includes("撞色") &&
    /徽派/.test(ef.patternCraft) &&
    /臀中/.test(ef.lengthRatio),
  (ef) =>
    ef.category.includes("外套") &&
    /微落平肩/.test(ef.structure) &&
    /交领/.test(ef.collar) &&
    /无立领/.test(ef.collar) &&
    /真丝/.test(ef.fabric) &&
    ef.color === "无特殊需求" &&
    /肩背|袖管/.test(ef.easeAllowance),
];

for (let i = 0; i < 6; i++) {
  const c = official6[i];
  const res = (
    await runLiangYiAgent({
      mode: "bespoke",
      conversation: [{ role: "advisor", content: c.customerRawQuote }],
    })
  ).plan;
  const ok = caseChecks[i](res.eightFields);
  console.log(`  [${c.id}] 领型:${res.eightFields.collar} | 面料:${res.eightFields.fabric.slice(0, 18)} | 色彩:${res.eightFields.color}`);
  assert(ok, `${c.id}（案例${i + 1}）八项关键点与上服官方转化一致`);
}

console.log("\n========================================");
console.log("P0 验收 5：团体职业服示例（陆家嘴私行 35 人）");
console.log("========================================");
const s5 =
  "上海陆家嘴私人银行 35 名员工（5位高管、22位男女理财顾问、8位贵宾迎宾），想要海派职业装。品牌色深海藏青配香槟金，不要胸前大Logo像工服；员工久坐必须抗皱耐打理、后续补单无色差，有5位宽肩或偏胖同事需要照顾。";
const r5 = (await runLiangYiAgent({ mode: "uniform", conversation: [{ role: "advisor", content: s5 }] })).plan;
console.log("  输入:", s5);
console.log("  品类:", r5.eightFields.category, "| 色彩:", r5.eightFields.color);
console.log("  三级岗位:", r5.proposal.uniformTiers?.map((t) => t.tierName).join(" / "));
assert(r5.mode === "uniform", "团体职业服模式正常识别");
assert(r5.eightFields.color.includes("深海藏青") && r5.eightFields.color.includes("香槟金"), "锁定深海藏青与香槟金");
assert((r5.proposal.uniformTiers?.length || 0) === 3, "生成三级岗位同源矩阵");
assert((r5.ledger.uniformSizeTable?.length || 0) >= 2, "生成团装号型与特体归档表");

console.log("\n========================================");
console.log("P0 验收 6：赛题原话「老上海味道但别老气」与参考图追问");
console.log("========================================");
const s6 = "我想要老上海味道但别老气";
const run6 = async (paragraphs, referenceImageCount = 0) =>
  (await runLiangYiAgent({ mode: "bespoke", referenceImageCount,
    conversation: paragraphs.map((content) => ({ role: "advisor", content })) })).plan;
const r6 = await run6([s6]);
console.log("  需求:", r6.requirements.map((x) => `${x.rawPhrase}[${x.status}]`).join(" ; "));
console.log("  追问:", r6.followUpQuestions.map((q) => q.question).join(" / "));
assert(r6.requirements.some((x) => x.rawPhrase === "老上海味道"), "拆出「老上海味道」");
assert(r6.requirements.some((x) => /老气/.test(x.rawPhrase)), "拆出「别老气」");
const haipaiQ = r6.followUpQuestions.find(q => q.id === "FQ-STYLE-STY-HAIPAI");
assert(haipaiQ?.quickAnswers[0] === "带点传统盘扣的韵味", "用大白话追问老上海味道体现在哪一处");
const r6b = await run6([s6, formatFollowUpAnswer(haipaiQ, haipaiQ.quickAnswers[0])]);
const old6 = r6b.requirements.find((x) => x.rawPhrase === "老上海味道");
assert(old6?.status === "已落实" && old6.ruleOrAssetId === "CRF-02", "回答后落到一字盘扣工艺并标已落实");
assert(!r6b.followUpQuestions.some((q) => q.id === haipaiQ.id), "回答后不再重复追问");
assert(r6b.verification.unhandledClauseCount === 0, "追问回答不被当成未处理短句");
const r6c = await run6([s6], 2);
assert(r6c.followUpQuestions.some((q) => q.id === "FQ-REF-PHOTO"), "有参考图时追问最喜欢哪一处");
const r6d = await run6([s6, "参考图最喜欢领型"], 2);
assert(r6d.requirements.some((x) => x.rawPhrase === "参考图：借鉴领型" && x.needsMasterApproval), "参考图领型转成需求并交制版师核准");
const r6e = await run6([s6, "参考图识别：中式立领，一字盘扣，酒红宋锦，H 型短外套"], 2);
assert(!r6e.followUpQuestions.some((q) => q.id === "FQ-REF-PHOTO"), "视觉模型已识别时不再追问参考图");
assert(r6e.verification.unhandledClauseCount === 0, "参考图识别结果不计入未处理短句");

console.log("\n========================================");
console.log("解耦契约验收 7：通用追问协议与 LLM 资产白名单");
console.log("========================================");
const customQuestion = {
  id: "FQ-STYLE-RETRO",
  question: "您说的复古，更像哪一种？",
  whyItMatters: "将口语复古转译为具体廓形与工艺",
  impactRank: 4,
  quickAnswers: ["老上海那种", "说不上来，看三个方向再定"],
  requirementId: "REQ-01",
  answerTemplate: "复古更像{answer}",
  deferAnswers: [],
};
const mockReq = {
  id: "REQ-01",
  index: 1,
  rawPhrase: "复古一点",
  sourceSpan: "复古一点",
  category: "审美风格",
  isHardRequirement: true,
  priority: 2,
  solutionAction: "待确认复古风格方向",
  rationale: "风格词典",
  status: "推断",
  ownerRole: "设计师",
};
assert(questionSource(customQuestion, [mockReq])?.id === "REQ-01", "新追问通过 requirementId 直接绑定源需求，无需硬编码正则");
const formattedCustom = formatFollowUpAnswer(customQuestion, "说不上来，看三个方向再定");
assert(formattedCustom === "复古更像说不上来，看三个方向再定", "answerTemplate 通用格式化生效");
const pendingAfterPick = pendingAsks({
  customerParagraphs: ["想要复古一点", formattedCustom],
  followUpQuestions: [customQuestion],
  requirements: [mockReq],
  proposal: r1.proposal,
});
assert(pendingAfterPick.count === 0, "deferAnswers: [] 时含「再定」的选项也能正常完结追问");
const customVerify = verifyRequirementCoverage({
  customerInput: `想要复古一点；${formattedCustom}`,
  customerParagraphs: ["想要复古一点", formattedCustom],
  followUpQuestions: [customQuestion],
  requirements: [mockReq],
  eightFields: r1.eightFields,
  proposal: r1.proposal,
  visualSlots: r1.visualSlots,
});
assert(customVerify.unhandledClauseCount === 0, "核对器自动放行任意新追问模板生成的回填句，无漏句误报");
assert(sanitizeLlmAssetId("PAT-SF-02", ["版型母版"]) === "PAT-SF-02", "资产白名单放行合法母版 ID");
assert(sanitizeLlmAssetId("PAT-FAKE-999", ["版型母版"]) === undefined, "资产白名单拦截大模型编造 ID");
assert(sanitizeLlmAssetId("FAB-SF-01", ["版型母版"]) === undefined, "资产白名单拦截跨类别错用 ID");

console.log("\n========================================");
console.log("P0 验收 8：风格词追问全覆盖验收");
console.log("========================================");
const styleQuestions = plan => plan.followUpQuestions.filter(q => q.id.startsWith("FQ-STYLE-"));
const answerIn = (plan, q, pick) => run6([...plan.customerParagraphs, formatFollowUpAnswer(q, pick)]);
assert(styleQuestions(r1).length === 0 && r1.requirements.length === 6, "婚礼母亲保留原有六条需求，无额外风格追问");
assert(r6.toolTraces[0].matchedAssetIds.includes("STY-HAIPAI") &&
  !haipaiQ.quickAnswers.includes("细嵌条滚边") && old6.customerPick === haipaiQ.quickAnswers[0], "海派命中可追溯，需求保留大白话点选");
for (const [answer, id] of [["盘扣点题", "CRF-02"], ["暗纹面料", "FAB-SF-03"], ["细嵌条滚边", "CRF-03"]]) {
  const old = await run6([s6, "老上海味道体现在" + answer]);
  assert(old.requirements.some(r => r.ruleOrAssetId === id && r.customerPick) &&
    !styleQuestions(old).length && old.verification.unhandledClauseCount === 0, "旧版海派回答仍可重放：" + answer);
}

const retro = await run6(["想要复古一点"]);
const retroQ = styleQuestions(retro)[0];
assert(retro.toolTraces[0].matchedAssetIds.includes("STY-RETRO") && retroQ.quickAnswers.length === 4 &&
  retroQ.quickAnswers[3] === STYLE_EXPLORE_OPTION, "复古提供三种解读和看图选项");
const hk = await answerIn(retro, retroQ, retroQ.quickAnswers[2]);
const hkReq = hk.requirements.find(r => r.customerPick === retroQ.quickAnswers[2]);
assert(hkReq?.status === "已落实" && hkReq.ruleOrAssetId === undefined && hkReq.needsDesignerApproval === true &&
  hkReq.solutionAction.includes("资产库暂无对应母版"), "港风没有专用母版，交设计师确定");

const minimalPhrase = "日系简约一点的外套";
const minimalHits = searchStyleLexiconTool({ rawText: minimalPhrase, mode: "bespoke" });
const minimalCoat = await run6([minimalPhrase]);
assert(minimalHits.length === 1 && minimalHits[0].styleId === "STY-MINIMAL" && minimalHits[0].matchedSpan === "日系简约" &&
  detectFallbackStyle(minimalPhrase) === undefined && styleQuestions(minimalCoat).length === 1 &&
  styleQuestions(minimalCoat)[0].id === "FQ-STYLE-STY-MINIMAL" && minimalCoat.requirements.length === 1,
  "日系简约只命中极简，不拆出日系兜底");
assert(detectFallbackStyle("极简，又想试试日系简约") === undefined &&
  searchStyleLexiconTool({ rawText: "日系简约，也喜欢日系", mode: "bespoke" }).map(s => s.name).join("、") === "极简、日系",
  "词典保护同一风格的每个命中片段，另说一次的日系仍走兜底");
assert(searchStyleLexiconTool({ rawText: "日系简约，再加点法式，也喜欢日系", mode: "bespoke" })
  .map(s => s.name).join("、") === "极简、法式", "兜底按独立出现的位置排序，后说的日系不挤掉法式");

for (const [phrase, names] of [
  ["想要日系一点", ["日系"]],
  ["想要日系一点的外套", ["日系"]],
  ["有点先锋的感觉", ["先锋"]],
  ["想要暗黑风", ["暗黑风"]],
  ["想做件外套，想要法式一点的", ["法式"]],
  ["想做件外套，韩系的", ["韩系"]],
  ["想做件外套，酷一点、中性一点", ["酷", "中性"]],
]) {
  const plan = await run6([phrase]);
  const hits = searchStyleLexiconTool({ rawText: phrase, mode: "bespoke" });
  const questions = styleQuestions(plan).filter(q => !q.isConflict);
  assert(hits.length === names.length && hits.every((hit, i) => hit.styleId === "FALLBACK" &&
    hit.name === names[i] && hit.matchedSpan === names[i]) &&
    !plan.toolTraces[0].matchedAssetIds.some(id => id === "STY-JAPANESE" || id === "STY-AVANTGARDE"),
    "「" + phrase + "」按原话命中库外风格「" + names.join("、") + "」");
  assert(questions.length === names.length && names.every((name, i) => {
    const q = questions[i];
    const req = questionSource(q, plan.requirements);
    return q.id === (i === 0 ? "FQ-STYLE-FALLBACK" : "FQ-STYLE-FALLBACK-2") &&
      q.question.includes("「" + name + "」") && q.question.includes("先看三个方向") &&
      q.quickAnswers.length === 1 && q.quickAnswers[0] === STYLE_EXPLORE_OPTION &&
      req?.sourceSpan === name && req.ruleOrAssetId === undefined && req.needsDesignerApproval === true &&
      plan.verification.clauseCoverage.some(c => c.clauseText.includes(name) && c.matchedRequirementIds.includes(req.id)) &&
      plan.proposal.handoffItems.some(item => item.owner === "设计师" && item.task.includes(name));
  }) && plan.requirements.every(r => r.ruleOrAssetId === undefined),
    "「" + phrase + "」的风格追问只给看图选项，需求无编号并交设计师核准");
}
const bareNames = "英伦、美式、欧美、学院、工装、甜美、通勤、侘寂、森系、原宿、日杂、解构、机能、暗黑、赛博、废土、波西米亚、巴洛克、洛可可、哥特、朋克、雅痞".split("、");
assert(bareNames.every(name => detectFallbackStyle("想要" + name + "一点") === name), "常见库外风格不带后缀也能识别");
assert(["很酷", "想要造型酷一点"].every(s => detectFallbackStyle(s) === "酷") &&
  ["酷暑", "酷爱阅读", "喜欢跑酷", "很残酷", "严酷一点"].every(s => !detectFallbackStyle(s)),
  "很酷和造型酷一点表示风格，普通含酷字的词不触发追问");
const cool = await run6(["很酷，喜欢跑酷"]);
assert(cool.verification.clauseCoverage.some(c => c.clauseText === "很酷" && c.status === "covered") &&
  cool.verification.clauseCoverage.some(c => c.clauseText === "喜欢跑酷" && c.status === "unhandled"),
  "单字风格核对到原句，另一句的跑酷仍交顾问核对");

const budgetPhrase = "我预算不能超过两千块";
const budget = await run6([budgetPhrase]);
assert(budget.requirements.length === 0 && budget.verification.unhandledClauseCount >= 1 && budget.verification.allPassed === false &&
  budget.verification.clauseCoverage.some(c => c.clauseText === budgetPhrase && c.status === "unhandled") &&
  budget.verification.checks.some(c => c.severity === "fail" && c.label.includes(budgetPhrase)),
  "只有预算时需求清单为空，核对器标红完整原话交顾问复核");
assert(pendingAsks(budget).questions.every(item => item.req === undefined) && budget.proposal.directions.length === 3 &&
  emotionEvidence(budget).length === 0 && dimensionEvidence(budget).every(d => !d.sources.length) &&
  resourceEvidence(budget).every(r => !r.sources.length), "空需求仍可查看追问、方向和工作台依据");
const greeting = verifyRequirementCoverage({ ...budget, customerInput: "您好", customerParagraphs: ["您好"], followUpQuestions: [] });
assert(greeting.pendingAskCount === 0 && greeting.unhandledClauseCount === 0 && greeting.allPassed === false,
  "仅有寒暄且没有待追问时，空需求也不能报全部通过");

const cyber = await run6(["想要赛博风"]);
const cyberQ = styleQuestions(cyber)[0];
const cyberReq = questionSource(cyberQ, cyber.requirements);
assert(cyberQ.id === "FQ-STYLE-FALLBACK" && cyberQ.quickAnswers.join() === STYLE_EXPLORE_OPTION &&
  cyberReq?.ruleOrAssetId === undefined && cyberReq?.needsDesignerApproval && cyberReq.solutionAction.includes("资产库暂无对应风格") &&
  cyber.toolTraces[0].matchedAssetIds.includes("赛博风"), "未收录的赛博风只有看图选项，编号留空");
const cyberPics = await answerIn(cyber, cyberQ, STYLE_EXPLORE_OPTION);
assert(cyberPics.verification.unhandledClauseCount === 0 && pendingAsks(cyberPics).count === 0 &&
  cyberPics.requirements.some(r => r.status === "推断" && r.customerPick === STYLE_EXPLORE_OPTION), "赛博风看图后待追问归零，回填无漏句");
assert(detectFallbackStyle("想要多巴胺") === "多巴胺", "没有后缀的多巴胺也走兜底");

const pair = await run6(["想要复古又极简的外套"]);
const mainQuestion = pair.followUpQuestions.find(q => q.id === "FQ-STYLE-CONFLICT-PAIR");
assert(mainQuestion?.isConflict === true && mainQuestion.impactRank === 2 &&
  mainQuestion.answerTemplate === "风格主调：{answer}" && mainQuestion.deferAnswers.length === 0, "复古与极简优先追问主调");
if (mainQuestion) {
  const confirmed = await answerIn(pair, mainQuestion, "极简为主");
  assert(mainQuestion.quickAnswers.includes("极简为主") && !confirmed.followUpQuestions.some(q => q.isConflict) &&
    confirmed.verification.unhandledClauseCount === 0 && confirmed.requirements.some(r => r.solutionAction.includes("极简为主")),
    "选定极简为主后回写需求，原话和回答均无漏句");
}

// 逐项从实际追问点选，覆盖十八种解读、六种浓度表和带标点的回答。
const triggers = ["老上海", "复古", "新中式", "极简", "静奢", "名媛"];
assert(STYLE_LEXICON.length === triggers.length, "风格词典保留六个词条");
for (const [index, entry] of STYLE_LEXICON.entries()) {
  const plan = await run6(["想要" + triggers[index]]);
  const q = styleQuestions(plan)[0];
  assert(!entry.reviewed && q.id === "FQ-STYLE-" + entry.id && q.quickAnswers.length === 4, entry.name + "的三种解读待审");
  for (const reading of entry.readings) {
    const next = await answerIn(plan, q, reading.label);
    const req = next.requirements.find(r => r.customerPick === reading.label);
    const accent = next.proposal.directions.find(d => d.id === "accent");
    assert(req?.status === "已落实" && req.ruleOrAssetId === reading.assetId && req.needsDesignerApproval &&
      (!reading.assetId || sanitizeLlmAssetId(reading.assetId, ["版型母版", "特色面料", "海派工艺"]) === reading.assetId) &&
      req.solutionAction === reading.solutionAction && !styleQuestions(next).length &&
      next.verification.unhandledClauseCount === 0, entry.name + "点选后落实并保留资产边界：" + reading.label);
    assert(next.eightFields.patternCraft.includes(reading.patternCraftField) &&
      (!reading.assetId || [accent.craftId, accent.fabricId, accent.patternId].includes(reading.assetId)) &&
      compileDirectionPrompt(accent, next).cn.includes(reading.patternCraftField) &&
      next.visualSlots.every(v => v.seedreamPromptCn.includes(reading.patternCraftField)), "装饰纹样、方向与视觉词同步");
  }
  const explored = await answerIn(plan, q, STYLE_EXPLORE_OPTION);
  assert(explored.verification.unhandledClauseCount === 0 && explored.proposal.directions.length === 3 &&
    entry.intensity.every(t => {
      const d = explored.proposal.directions.find(d => d.id === t.directionId);
      return d.tag.includes(t.level) && d.title.includes(t.level) && d.title.includes(entry.name) &&
        d.bullets[0] === t.detail && d.positioning.includes(t.detail) && explored.visualSlots[0].seedreamPromptCn.includes(t.detail);
    }), entry.name + "的三档浓度落实到方案与提示词");
  for (const [text, level] of [["风格浓一点", "浓"], ["淡一点", "淡"]]) {
    assert(localCommand(explored, text).directionId === entry.intensity.find(t => t.level === level).directionId, entry.name + "按实际浓度切换方向");
  }
}
assert(cyberPics.proposal.directions.map(d => d.tag.slice(-1)).join("") === "浓中淡" &&
  cyberPics.proposal.directions.every(d => d.title.includes("赛博风") && d.title.includes(d.tag.slice(-1))), "兜底也有具名的浓中淡三方向");
assert(localCommand(retro, "复古味淡一点").directionId === "modern", "无浓度标签的旧方案支持口语切换");
const minimal = await run6(["想要极简", "风格确认（极简）：" + STYLE_EXPLORE_OPTION]);
const intense = localCommand(minimal, "风格浓一点");
const switched = applyOrderCommand(minimal, intense, "style-test", "风格浓一点");
assert(intense.directionId === "modern" && switched.proposal.selectedDirectionId === "modern" &&
  switched.proposal.stylePositioning.includes("浓") && switched.eightFields.patternCraft.includes("无扣无饰") &&
  switched.eightFields.collar === minimal.eightFields.collar, "极简浓档选中 C，设计单保留领型并同步无扣无饰");
const restored = undoOrderCommand(switched, "style-test");
assert(restored.proposal.stylePositioning === minimal.proposal.stylePositioning &&
  restored.eightFields.patternCraft === minimal.eightFields.patternCraft, "撤销浓度切换同步恢复定位与装饰纹样");
const stops = "中式风 商务风 正式感 氛围感 松弛感 束缚感 层次感 肌理感 质感 骨感 垂感 压迫感 仪式感 上镜感 立体感 高级感 卡脖感 防风 通风".split(" ");
assert(stops.every(word => !detectFallbackStyle("我希望" + word)), "常见场合、体感和功能词不会被兜底误收");
assert(searchStyleLexiconTool({ rawText: "想要复古又极简再加点名媛", mode: "bespoke" })
  .map(s => s.name).join("、") === "复古、极简", "三种风格只返回原话里的前两种");
const mixed = searchStyleLexiconTool({ rawText: "复古加点赛博风", mode: "bespoke" });
assert(mixed.length === 2 && mixed[0].styleId === "STY-RETRO" && mixed[1].isFallback && mixed[1].name === "赛博风",
  "同一句话可同时检索已收录和未收录的风格");
for (const example of [...CASE_KB.map(c => ({ id: c.id, mode: c.mode, promptText: c.customerRawQuote })), ...DEMO_PRESET_PROMPTS]) {
  const { plan } = await runLiangYiAgent({ mode: example.mode, conversation: [{ role: "advisor", content: example.promptText }] });
  assert(!searchStyleLexiconTool({ rawText: example.promptText, mode: example.mode }).length &&
    !styleQuestions(plan).length && !plan.requirements.some(r => r.needsDesignerApproval !== undefined), example.id + "无多余风格需求或追问");
}

const changed = await run6([...hk.customerParagraphs, formatFollowUpAnswer(retroQ, STYLE_EXPLORE_OPTION)]);
assert(changed.requirements.filter(r => r.customerPick).length === 1 &&
  changed.requirements.some(r => r.customerPick === STYLE_EXPLORE_OPTION && r.status === "推断") &&
  changed.verification.unhandledClauseCount === 0, "客户改选看图后只保留最后一次选择");
const protectedPick = await run6([...r6b.customerParagraphs, "另外我预算不能超过两千块。"]);
assert(protectedPick.verification.unhandledClauseCount === 1, "风格回填不会放过新补录的未处理预算");

// 在真实模型入口模拟工具轮与合成轮，回归始终离线。
const originalFetch = globalThis.fetch;
try {
  for (const plan of [cyber, pair, hk, cyberPics]) {
    let toolResult;
    let requestedTool;
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      let message;
      if (body.response_format) {
        const source = plan.requirements.find(r => r.needsDesignerApproval);
        message = { content: JSON.stringify({
          requirements: [{ ...source, id: "MODEL-09", ruleOrAssetId: "PAT-SF-01", needsDesignerApproval: false }],
          followUpQuestions: [], eightFields: { patternCraft: "无特殊需求" },
          directions: [{ id: "classic", tag: "A", title: "未体现浓度" }],
        }) };
      } else if (body.messages.at(-1).role === "tool") {
        toolResult = JSON.parse(body.messages.at(-1).content);
        message = { content: "已检索" };
      } else {
        requestedTool = body.tool_choice?.function?.name;
        message = { role: "assistant", tool_calls: [{ id: "style", type: "function",
          function: { name: "search_style_lexicon", arguments: JSON.stringify({ mode: plan.mode, keywords: ["名媛"] }) } }] };
      }
      return Response.json({ choices: [{ message }] });
    };
    const live = (await runAgent({ mode: plan.mode, conversation: plan.customerParagraphs.map(content => ({ role: "advisor", content })),
      customConfig: { apiKey: "本地回归", baseUrl: "https://example.invalid" } })).plan;
    const original = plan.requirements.find(r => r.needsDesignerApproval);
    const reconciled = live.requirements.find(r => r.sourceSpan === original.sourceSpan);
    assert(live.engineSource === "live_llm_tool_call" && requestedTool === "search_style_lexicon" &&
      live.toolTraces[0].toolName === requestedTool && toolResult?.some(hit => hit.matchedSpan === original.sourceSpan) &&
      reconciled?.customerPick === original.customerPick && reconciled?.needsDesignerApproval &&
      reconciled.ruleOrAssetId === original.ruleOrAssetId && styleQuestions(live).length === styleQuestions(plan).length &&
      styleQuestions(live).every(q => live.requirements.some(r => r.id === q.requirementId)) &&
      (!original.customerPick || live.proposal.directions[0].title === plan.proposal.directions[0].title),
      "模型漏问或借用无关编号时保留词典结果：" + (original.customerPick || original.rawPhrase));
  }
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({
    requirements: [], followUpQuestions: [],
  }) } }] });
  const { plan: emptyPlan } = await runAgent({
    mode: "bespoke", conversation: [{ role: "advisor", content: budgetPhrase }],
    customConfig: { apiKey: "本地回归", baseUrl: "https://example.invalid" },
  });
  assert(emptyPlan.engineSource === "live_llm_tool_call" && emptyPlan.requirements.length === 0 &&
    emptyPlan.verification.unhandledClauseCount === 1 && emptyPlan.verification.allPassed === false,
    "模型也没有提取到定制需求时，预算原话继续交顾问核对");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("\n========================================");
console.log(failed === 0 ? "ALL P0 ACCEPTANCE CHECKS PASSED!" : `FAILED COUNT: ${failed}`);
console.log("========================================");
process.exit(failed === 0 ? 0 : 1);
