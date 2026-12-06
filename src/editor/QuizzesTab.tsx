import { useState } from 'react';
import type { Choice, Level, Quiz } from '../types/scenario';
import { QUIZ_TYPE_LABEL, addQuiz, addStep, allIds, moveItem, newId, removeQuiz, updateQuiz, updateStep, withQuizType } from '../lib/editor';
import type { DraftApi } from './useDraft';
import { ExplanationFields, ItemTools, ListDetail, ListItem, Segmented, TextArea } from './fields';
import { PickDiagram, toggle } from './PickDiagram';

const TYPES = Object.keys(QUIZ_TYPE_LABEL) as Quiz['type'][];

/** 並べ替え問題の表示順：正解の順と必ず違う並びにする（奇数番目→偶数番目） */
export function scramble<T>(list: T[]): T[] {
  if (list.length < 2) return [...list];
  return [...list.filter((_, i) => i % 2 === 1), ...list.filter((_, i) => i % 2 === 0)];
}

export function QuizzesTab({ api, focusId, issueCount }: { api: DraftApi; focusId?: string; issueCount: Map<string, number> }) {
  const { draft, setScenario } = api;
  const s = draft.scenario;
  const [selectedId, setSelectedId] = useState<string | null>(focusId ?? s.quizzes[0]?.id ?? null);
  const index = s.quizzes.findIndex((q) => q.id === selectedId);
  const quiz = index >= 0 ? s.quizzes[index] : undefined;
  const set = (fn: (q: Quiz) => Quiz, key?: string) => quiz && setScenario((x) => updateQuiz(x, quiz.id, fn), key && `quiz:${quiz.id}:${key}`);
  const usedBy = (qid: string) => s.steps.map((st, i) => ({ st, i })).filter(({ st }) => st.kind === 'quiz' && st.quizId === qid);

  return (
    <ListDetail
      list={
        <>
          <ol className="ed-items">
            {s.quizzes.map((q, i) => (
              <li key={q.id}>
                <ListItem selected={q.id === selectedId} onSelect={() => setSelectedId(q.id)} issues={issueCount.get(q.id)}>
                  <span className="ed-kind kind-quiz">
                    問題{i + 1}・{QUIZ_TYPE_LABEL[q.type]}・L{q.level}
                  </span>
                  <span className="ed-item-title">{q.question || '（問題文未入力）'}</span>
                </ListItem>
              </li>
            ))}
          </ol>
          {s.quizzes.length === 0 && <p className="muted small">レベルごとに1〜2問がおすすめです。作った問題は「ステップ」タブの確認ステップで出します。</p>}
          <button
            type="button"
            className="ed-add"
            onClick={() => {
              const id = newId('q', allIds(s));
              setScenario((x) => addQuiz(x, s.levels[0] ?? 1, id).scenario);
              setSelectedId(id);
            }}
          >
            ＋ 問題を追加
          </button>
        </>
      }
      detail={
        quiz ? (
          <div className="ed-form" key={quiz.id}>
            <div className="ed-detail-head">
              <h3>問題{index + 1}</h3>
              <ItemTools
                deleteLabel="問題"
                onUp={index > 0 ? () => setScenario((x) => ({ ...x, quizzes: moveItem(x.quizzes, index, -1) })) : undefined}
                onDown={index < s.quizzes.length - 1 ? () => setScenario((x) => ({ ...x, quizzes: moveItem(x.quizzes, index, 1) })) : undefined}
                onDelete={() => {
                  setScenario((x) => removeQuiz(x, quiz.id));
                  setSelectedId(null);
                }}
              />
            </div>
            {usedBy(quiz.id).length > 0 ? (
              <p className="ed-hint">出題するステップ：{usedBy(quiz.id).map(({ i }) => `ステップ${i + 1}`).join('、')}</p>
            ) : (
              <div className="ed-warn">
                この問題は、まだどのステップでも出していません。
                <button
                  type="button"
                  onClick={() => {
                    const sid = newId('s', allIds(s));
                    setScenario((x) => updateStep(addStep(x, 'quiz', quiz.level, sid).scenario, sid, (st) => ({ ...st, title: '確認', quizId: quiz.id }) as typeof st));
                  }}
                >
                  確認ステップを作って出す
                </button>
              </div>
            )}
            <Segmented<Quiz['type']> label="形式" value={quiz.type} options={TYPES.map((t) => ({ value: t, label: QUIZ_TYPE_LABEL[t] }))} onChange={(t) => set((q) => withQuizType(q, t))} />
            <Segmented<Level>
              label="レベル"
              value={quiz.level}
              options={[1, 2, 3].map((l) => ({ value: l as Level, label: `Level ${l}` }))}
              onChange={(level) => set((q) => ({ ...q, level }))}
            />
            <TextArea label="問題文" value={quiz.question} onChange={(question) => set((q) => ({ ...q, question }), 'question')} />

            {(quiz.type === 'single' || quiz.type === 'multiple') && <ChoiceEditor quiz={quiz} set={set} />}
            {quiz.type === 'order' && <OrderEditor quiz={quiz} set={set} />}
            {quiz.type === 'node' && (
              <PickDiagram
                scenario={s}
                tone="focus"
                nodeIds={quiz.answerNodeIds}
                edgeIds={[]}
                onToggleNode={(id) =>
                  set((q) =>
                    q.type === 'node'
                      ? {
                          ...q,
                          answerNodeIds: toggle(q.answerNodeIds, id),
                          ...(q.candidateNodeIds && !q.candidateNodeIds.includes(id) ? { candidateNodeIds: [...q.candidateNodeIds, id] } : {}),
                        }
                      : q,
                  )
                }
                caption="正解の機器をクリックで選んでください（複数選ぶと「すべて選んで正解」になります）。"
              />
            )}

            <ExplanationFields value={quiz.explanation} onChange={(explanation) => set((q) => ({ ...q, explanation }), 'explanation')} />
          </div>
        ) : (
          <p className="muted">左の一覧から問題を選ぶか、追加してください。</p>
        )
      }
    />
  );
}

/** 1つ選ぶ・すべて選ぶ：選択肢と正解 */
function ChoiceEditor({ quiz, set }: { quiz: Extract<Quiz, { type: 'single' | 'multiple' }>; set(fn: (q: Quiz) => Quiz, key?: string): void }) {
  const isCorrect = (id: string) => (quiz.type === 'single' ? quiz.answerId === id : quiz.answerIds.includes(id));
  const setChoices = (fn: (c: Choice[]) => Choice[], key?: string) =>
    set((q) => {
      if (q.type !== 'single' && q.type !== 'multiple') return q;
      const choices = fn(q.choices);
      const ids = choices.map((c) => c.id);
      return q.type === 'single'
        ? { ...q, choices, answerId: ids.includes(q.answerId) ? q.answerId : '' }
        : { ...q, choices, answerIds: q.answerIds.filter((a) => ids.includes(a)) };
    }, key);
  return (
    <fieldset className="ed-group">
      <legend>選択肢（{quiz.type === 'single' ? '正解を1つ選ぶ' : '正解をすべてチェック'}）</legend>
      {quiz.choices.map((c, i) => (
        <div key={c.id} className="ed-row">
          <label className="ed-correct">
            <input
              type={quiz.type === 'single' ? 'radio' : 'checkbox'}
              name={`correct-${quiz.id}`}
              checked={isCorrect(c.id)}
              onChange={() =>
                set((q) =>
                  q.type === 'single' ? { ...q, answerId: c.id } : q.type === 'multiple' ? { ...q, answerIds: toggle(q.answerIds, c.id) } : q,
                )
              }
            />
            正解
          </label>
          <input
            type="text"
            aria-label={`選択肢${i + 1}`}
            value={c.text}
            onChange={(e) => setChoices((cs) => cs.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)), `choice:${c.id}`)}
          />
          <button type="button" className="ed-icon-btn" aria-label={`選択肢${i + 1}を削除`} onClick={() => setChoices((cs) => cs.filter((x) => x.id !== c.id))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="ed-add" onClick={() => setChoices((cs) => [...cs, { id: newId('c', cs.map((x) => x.id)), text: '' }])}>
        ＋ 選択肢を追加
      </button>
    </fieldset>
  );
}

/** 順番に並べる：正解の順に入力すると、表示順は自動で混ぜる */
function OrderEditor({ quiz, set }: { quiz: Extract<Quiz, { type: 'order' }>; set(fn: (q: Quiz) => Quiz, key?: string): void }) {
  const byId = new Map(quiz.items.map((c) => [c.id, c]));
  const ordered = quiz.answerOrder.map((id) => byId.get(id)).filter((c): c is Choice => !!c);
  // answerOrder に載っていない項目（読み込んだデータの不整合）も末尾に出す
  quiz.items.forEach((c) => !quiz.answerOrder.includes(c.id) && ordered.push(c));
  const save = (list: Choice[], key?: string) =>
    set((q) => (q.type === 'order' ? { ...q, answerOrder: list.map((c) => c.id), items: scramble(list) } : q), key);
  return (
    <fieldset className="ed-group">
      <legend>項目（正しい順番に並べて入力）</legend>
      <p className="ed-hint">ここでは正解の順に並べてください。学ぶ人には順番を混ぜて表示します。</p>
      <ol className="ed-order">
        {ordered.map((c, i) => (
          <li key={c.id} className="ed-row">
            <input type="text" aria-label={`${i + 1}番目`} value={c.text} onChange={(e) => save(ordered.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)), `item:${c.id}`)} />
            <button type="button" className="ed-icon-btn" aria-label={`${i + 1}番目を上へ`} disabled={i === 0} onClick={() => save(moveItem(ordered, i, -1))}>↑</button>
            <button type="button" className="ed-icon-btn" aria-label={`${i + 1}番目を下へ`} disabled={i === ordered.length - 1} onClick={() => save(moveItem(ordered, i, 1))}>↓</button>
            <button type="button" className="ed-icon-btn" aria-label={`${i + 1}番目を削除`} onClick={() => save(ordered.filter((x) => x.id !== c.id))}>✕</button>
          </li>
        ))}
      </ol>
      <button type="button" className="ed-add" onClick={() => save([...ordered, { id: newId('o', ordered.map((x) => x.id)), text: '' }])}>
        ＋ 項目を追加
      </button>
    </fieldset>
  );
}
