import type { FollowUpQuestion } from "@/lib/types";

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
      {question.quickAnswers.map((answer) => (
        <button
          key={answer}
          type="button"
          className="opt"
          disabled={busy}
          onClick={() => onSelect(answer)}
        >
          {answer}
        </button>
      ))}
    </div>
  );
}
