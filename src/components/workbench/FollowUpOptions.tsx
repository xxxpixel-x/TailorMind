import type { FollowUpQuestion } from "@/lib/types";
import { STYLE_EXPLORE_OPTION } from "@/data/kb-style-lexicon";

interface Props {
  question: FollowUpQuestion;
  busy?: boolean;
  onSelect: (answer: string) => void;
}

// 统一渲染三处（工作台待确认 / 面谈解析页 / 右侧助手面板）的追问快捷选项胶囊，
// 后续若为风格追问扩展图文提示或样式，只需改这一处。
export default function FollowUpOptions({ question, busy, onSelect }: Props) {
  if (!question.quickAnswers?.length) return null;
  return (
    <div className="opts">
      {question.quickAnswers.map((answer) => {
        const label =
          question.id.startsWith("FQ-STYLE-FALLBACK") && answer === STYLE_EXPLORE_OPTION
            ? "先看三个方向"
            : answer;
        return (
          <button
            key={answer}
            type="button"
            className="opt"
            disabled={busy}
            onClick={() => onSelect(answer)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
