import type { FollowUpQuestion, LiangYiPlanPackage, RequirementItem } from "@/lib/types";

type AskContext = Pick<LiangYiPlanPackage, "customerParagraphs" | "planParagraphIndices" | "followUpQuestions" | "requirements" | "proposal">;

export function planParagraphs(pkg: Pick<AskContext, "customerParagraphs" | "planParagraphIndices">) {
  return pkg.planParagraphIndices?.map(i => pkg.customerParagraphs[i]).filter(p => p !== undefined) ?? pkg.customerParagraphs;
}

export function isSleeveQuestion(q: FollowUpQuestion) {
  return q.id === "FQ-SLEEVE-LEN" || /袖长|手臂想遮到哪里/.test(q.question);
}

function formatLegacyFollowUpAnswer(id: string, answer: string) {
  if (id === "FQ-QIPAO-COLLAR") return answer === "还没定" ? "旗袍领型还没定" : `旗袍是${answer}`;
  if (id === "FQ-SLEEVE-LEN") return `袖长选${answer}`;
  if (id === "FQ-OLD-STYLE") return `老气更接近${answer}`;
  if (id === "FQ-OLD-SHANGHAI") return `老上海味道体现在${answer}`;
  if (id === "FQ-REF-PHOTO") return `参考图最喜欢${answer}`;
  return answer;
}

type FormattableQuestion = string | Pick<FollowUpQuestion, "id" | "answerTemplate">;

export function formatFollowUpAnswer(questionOrId: FormattableQuestion, answer: string) {
  if (typeof questionOrId === "string") {
    return formatLegacyFollowUpAnswer(questionOrId, answer);
  }
  if (questionOrId.answerTemplate) {
    return questionOrId.answerTemplate.replace(/\{answer\}/g, answer);
  }
  return formatLegacyFollowUpAnswer(questionOrId.id, answer);
}

// 历史追问回填句式与通用追问回复句式集中在此维护，供核对器复用，避免多处硬编码。
const FOLLOWUP_ANSWER_CLAUSE_PATTERNS: RegExp[] = [
  /^旗袍是(?:立领|无领)$/,
  /^旗袍领型还没定$/,
  /^袖长选(?:长袖|九分袖|七分袖)$/,
  /^老气更接近(?:颜色暗沉|花纹太满|款式宽大)$/,
  /^老上海味道体现在(?:盘扣点题|暗纹面料|细嵌条滚边)$/,
  /^参考图最喜欢(?:领型|颜色|面料|廓形)$/,
  /^(?:风格确认|风格主调|追问确认)(?:[（(][^）)]+[）)])?[:：]/,
  /^(?:说不上来|看三个方向|先看三个方向)$/,
];

export function isFollowUpAnswerClause(clause: string, followUpQuestions: FollowUpQuestion[] = []): boolean {
  if (FOLLOWUP_ANSWER_CLAUSE_PATTERNS.some(rx => rx.test(clause))) return true;
  for (const q of followUpQuestions) {
    for (const raw of q.quickAnswers || []) {
      const formatted = formatFollowUpAnswer(q, raw);
      if (clause === raw || clause === formatted) return true;
      const parts = formatted.split(/[。！？；，、,.;!?\n]+/).map(s => s.trim()).filter(Boolean);
      if (parts.includes(clause)) return true;
    }
  }
  return false;
}

// 兜底主题匹配：仅用于旧版存档或大模型未填 requirementId 的追问。
const questionTopics: Record<string, RegExp> = {
  "FQ-QIPAO-COLLAR": /旗袍/, "FQ-SLEEVE-LEN": /手臂|胳膊|袖长/,
  "FQ-OLD-STYLE": /老气/, "FQ-OLD-SHANGHAI": /老上海|上海味|海派|民国/, "FQ-REF-PHOTO": /参考图/, "FQ-CONFLICT-LOOSE-SLIM": /宽松|显瘦/,
  "FQ-COLOR": /主色|颜色|色彩/, "FQ-SEASON": /季节|室内|户外/,
  "FQ-UNI-VI": /品牌|企业色|套号/,
};

export function questionSource(q: FollowUpQuestion, requirements: RequirementItem[]) {
  if (q.requirementId) {
    const direct = requirements.find(r => r.id === q.requirementId);
    if (direct) return direct;
  }
  const topic = questionTopics[q.id];
  return requirements.find(r => topic ? topic.test(r.rawPhrase + r.sourceSpan) : q.question.includes(r.sourceSpan) && r.sourceSpan.length >= 2);
}

function unansweredQuestions(pkg: AskContext) {
  const paragraphs = planParagraphs(pkg);
  return pkg.followUpQuestions.filter(q => {
    if (isSleeveQuestion(q) && pkg.proposal.directions.some(d => d.commandEdits?.sleeveLength)) return false;
    const options = (q.quickAnswers || []).map(raw => ({ raw, formatted: formatFollowUpAnswer(q, raw) }));
    const formattedToRaw = new Map(options.map(o => [o.formatted, o.raw]));
    const lastAnswer = paragraphs.findLast(p => formattedToRaw.has(p));
    if (!lastAnswer) return true;
    if (q.deferAnswers !== undefined) {
      const raw = formattedToRaw.get(lastAnswer);
      return raw !== undefined && q.deferAnswers.includes(raw);
    }
    return /还没定|再定/.test(lastAnswer);
  });
}

// 「待追问」全站唯一口径：没回答的追问 + 没有追问覆盖、但仍标为待追问的需求。
// 需求挂着没回答的追问就算待追问；顾问手动改过它的状态，视为这条追问已处理。
export function pendingAsks(pkg: AskContext) {
  const questions = unansweredQuestions(pkg)
    .map(question => ({ question, req: questionSource(question, pkg.requirements) }))
    .filter(({ req }) => !req?.advisorEdits?.status || req.advisorEdits.status === "待追问");
  const asked = new Set(questions.flatMap(({ req }) => req ? [req.id] : []));
  const reqs = pkg.requirements.filter(r => r.status === "待追问" && !asked.has(r.id));
  return { questions, reqs, asked, count: questions.length + reqs.length };
}

export function pendingQuestions(pkg: AskContext) {
  return pendingAsks(pkg).questions.map(({ question }) => question);
}

export function reqStatus(req: RequirementItem, asked: Set<string>) {
  return asked.has(req.id) ? "待追问" as const : req.status;
}
