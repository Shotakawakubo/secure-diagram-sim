import { useState } from 'react';
import type { Quiz, Scenario } from '../types/scenario';
import { correctAnswerText, gradeQuiz } from '../lib/quiz';
import { useAppState } from '../state/AppState';
import { ExplanationView } from './Parts';

/**
 * F-08：ミニ問題（単一選択・複数選択・順序並べ替え・ノード選択）。
 * ノード選択の回答は構成図側のクリックで行うため、選択状態は親が持つ（picked / setPicked）。
 */
export interface QuizViewProps {
  scenario: Scenario;
  quiz: Quiz;
  picked: string[];
  setPicked(ids: string[]): void;
  onAnswered(correct: boolean): void;
}

export function QuizView({ scenario, quiz, picked, setPicked, onAnswered }: QuizViewProps) {
  const { mode } = useAppState();
  const [order, setOrder] = useState<string[]>(() => (quiz.type === 'order' ? quiz.items.map((c) => c.id) : []));
  const [result, setResult] = useState<boolean | null>(null);
  const answered = result !== null;

  const answer = quiz.type === 'order' ? order : picked;
  const canSubmit = !answered && answer.length > 0;

  const submit = () => {
    const ok = gradeQuiz(quiz, answer);
    setResult(ok);
    onAnswered(ok);
  };
  const retry = () => {
    setResult(null);
    setPicked([]);
    if (quiz.type === 'order') setOrder(quiz.items.map((c) => c.id));
  };

  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder(next);
  };

  const nodeLabel = (id: string) => scenario.diagram.nodes.find((n) => n.id === id)?.label ?? id;
  const name = `quiz-${quiz.id}`;

  return (
    <section className="quiz" aria-label="ミニ問題">
      <p className="quiz-q">{quiz.question}</p>

      {quiz.type === 'single' && (
        <fieldset disabled={answered}>
          <legend className="sr-only">選択肢（1つ選ぶ）</legend>
          {quiz.choices.map((c) => (
            <label key={c.id} className={`choice${answered && c.id === quiz.answerId ? ' correct' : ''}`}>
              <input type="radio" name={name} checked={picked.includes(c.id)} onChange={() => setPicked([c.id])} />
              {c.text}
            </label>
          ))}
        </fieldset>
      )}

      {quiz.type === 'multiple' && (
        <fieldset disabled={answered}>
          <legend className="sr-only">選択肢（当てはまるものをすべて選ぶ）</legend>
          <p className="muted small">当てはまるものをすべて選んでください。</p>
          {quiz.choices.map((c) => (
            <label key={c.id} className={`choice${answered && quiz.answerIds.includes(c.id) ? ' correct' : ''}`}>
              <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} />
              {c.text}
            </label>
          ))}
        </fieldset>
      )}

      {quiz.type === 'order' && (
        <ol className="order-list">
          {order.map((id, i) => {
            const item = quiz.items.find((c) => c.id === id);
            return (
              <li key={id}>
                <span className="order-text">{item?.text}</span>
                <span className="order-btns">
                  <button type="button" onClick={() => move(i, -1)} disabled={answered || i === 0} aria-label={`「${item?.text}」を上へ`}>↑</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={answered || i === order.length - 1} aria-label={`「${item?.text}」を下へ`}>↓</button>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {quiz.type === 'node' && (
        <p className="muted small">
          構成図のノードを選んでください（もう一度選ぶと解除）。
          <br />
          選択中：{picked.length > 0 ? picked.map(nodeLabel).join('、') : 'なし'}
        </p>
      )}

      {!answered ? (
        <button type="button" className="primary" onClick={submit} disabled={!canSubmit}>
          回答する
        </button>
      ) : (
        <div className={`verdict ${result ? 'ok' : 'ng'}`} role="status">
          <p className="verdict-title">{result ? '○ 正解' : '× 不正解'}</p>
          {!result && <p className="small">正解：{correctAnswerText(quiz, nodeLabel)}</p>}
          <ExplanationView key={mode} ex={quiz.explanation[mode]} compact />
          <button type="button" onClick={retry}>もう一度解く</button>
        </div>
      )}
    </section>
  );
}
