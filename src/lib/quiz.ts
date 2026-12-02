import type { Quiz } from '../types/scenario';

/** 回答：single=選んだ1つ、multiple/node=選んだ集合、order=並べた順 */
export type QuizAnswer = string[];

const sameSet = (a: readonly string[], b: readonly string[]) => {
  const sa = new Set(a);
  return sa.size === new Set(b).size && b.every((x) => sa.has(x));
};

export function gradeQuiz(q: Quiz, answer: QuizAnswer): boolean {
  switch (q.type) {
    case 'single':
      return answer.length === 1 && answer[0] === q.answerId;
    case 'multiple':
      return sameSet(answer, q.answerIds);
    case 'node':
      return sameSet(answer, q.answerNodeIds);
    case 'order':
      return answer.length === q.answerOrder.length && answer.every((id, i) => id === q.answerOrder[i]);
  }
}

/** 正解の表示用テキスト */
export function correctAnswerText(q: Quiz, nodeLabel: (id: string) => string): string {
  switch (q.type) {
    case 'single':
      return q.choices.find((c) => c.id === q.answerId)?.text ?? '';
    case 'multiple':
      return q.choices.filter((c) => q.answerIds.includes(c.id)).map((c) => c.text).join(' / ');
    case 'node':
      return q.answerNodeIds.map(nodeLabel).join(' / ');
    case 'order':
      return q.answerOrder.map((id, i) => `${i + 1}. ${q.items.find((c) => c.id === id)?.text ?? ''}`).join('　');
  }
}
