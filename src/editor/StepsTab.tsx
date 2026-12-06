import { useState } from 'react';
import type { Level, Step, StepKind } from '../types/scenario';
import { KIND_ICON_TEXT, KIND_LABEL } from '../components/Parts';
import { addQuiz, addStep, allIds, moveItem, newId, removeStep, sortStepsByLevel, updateStep, withKind } from '../lib/editor';
import type { DraftApi } from './useDraft';
import { ExplanationFields, ItemTools, ListDetail, ListItem, ModalTextFields, Segmented, TextArea, TextField } from './fields';
import { PickDiagram, toggle } from './PickDiagram';

const KINDS: StepKind[] = ['explain', 'attack', 'countermeasure', 'quiz'];
const LEVELS: { value: Level; label: string }[] = [
  { value: 1, label: 'Level 1（通り道と役割）' },
  { value: 2, label: 'Level 2（弱点から被害まで）' },
  { value: 3, label: 'Level 3（対策と残るリスク）' },
];

export function StepsTab({ api, focusId, issueCount, goQuiz }: { api: DraftApi; focusId?: string; issueCount: Map<string, number>; goQuiz(id: string): void }) {
  const { draft, setScenario } = api;
  const s = draft.scenario;
  const [selectedId, setSelectedId] = useState<string | null>(focusId ?? s.steps[0]?.id ?? null);
  const index = s.steps.findIndex((st) => st.id === selectedId);
  const step = index >= 0 ? s.steps[index] : undefined;
  const unsorted = s.steps.some((st, i) => i > 0 && st.level < s.steps[i - 1]!.level);

  const add = (kind: StepKind) => {
    const level = step?.level ?? s.steps[s.steps.length - 1]?.level ?? 1;
    const id = newId('s', allIds(s));
    setScenario((x) => addStep(x, kind, level, id).scenario);
    setSelectedId(id);
  };
  const set = (fn: (st: Step) => Step, key?: string) => step && setScenario((x) => updateStep(x, step.id, fn), key && `step:${step.id}:${key}`);

  return (
    <ListDetail
      list={
        <>
          <ol className="ed-items">
            {s.steps.map((st, i) => (
              <li key={st.id}>
                <ListItem selected={st.id === selectedId} onSelect={() => setSelectedId(st.id)} issues={issueCount.get(st.id)}>
                  <span className={`ed-kind kind-${st.kind}`}>
                    {i + 1}. {KIND_ICON_TEXT[st.kind]} {KIND_LABEL[st.kind]}・L{st.level}
                  </span>
                  <span className="ed-item-title">{st.title || '（タイトル未入力）'}</span>
                </ListItem>
              </li>
            ))}
          </ol>
          {s.steps.length === 0 && <p className="muted small">まだステップがありません。下のボタンで追加してください。ふつうは「説明 → 攻撃 → 確認 → 対策 → 確認」の順に並べます。</p>}
          <p className="ed-hint">ステップを追加：</p>
          <div className="ed-add-grid">
            {KINDS.map((k) => (
              <button key={k} type="button" className={`ed-add kind-${k}`} onClick={() => add(k)}>
                ＋ {KIND_ICON_TEXT[k]} {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          {unsorted && (
            <div className="ed-warn">
              ステップがレベルの順に並んでいません。
              <button type="button" onClick={() => setScenario(sortStepsByLevel)}>レベル順に並べ替える</button>
            </div>
          )}
        </>
      }
      detail={
        step ? (
          <div className="ed-form" key={step.id}>
            <div className="ed-detail-head">
              <h3>ステップ {index + 1}</h3>
              <ItemTools
                deleteLabel="ステップ"
                onUp={index > 0 ? () => setScenario((x) => ({ ...x, steps: moveItem(x.steps, index, -1) })) : undefined}
                onDown={index < s.steps.length - 1 ? () => setScenario((x) => ({ ...x, steps: moveItem(x.steps, index, 1) })) : undefined}
                onDelete={() => {
                  setScenario((x) => removeStep(x, step.id));
                  setSelectedId(s.steps[index + 1]?.id ?? s.steps[index - 1]?.id ?? null);
                }}
              />
            </div>
            <Segmented<StepKind>
              label="種類"
              value={step.kind}
              options={KINDS.map((k) => ({ value: k, label: `${KIND_ICON_TEXT[k]} ${KIND_LABEL[k]}` }))}
              onChange={(k) => set((st) => withKind(st, k))}
            />
            <p className="ed-hint">{KIND_HINT[step.kind]}</p>
            <Segmented<Level> label="レベル" value={step.level} options={LEVELS} onChange={(level) => set((st) => ({ ...st, level }))} />
            <TextField label="タイトル" required value={step.title} onChange={(title) => set((st) => ({ ...st, title }), 'title')} />

            <PickDiagram
              scenario={s}
              tone={step.kind === 'attack' ? 'attack' : 'focus'}
              nodeIds={step.highlight.nodeIds}
              edgeIds={step.highlight.edgeIds}
              onToggleNode={(id) => set((st) => ({ ...st, highlight: { ...st.highlight, nodeIds: toggle(st.highlight.nodeIds, id) } }))}
              onToggleEdge={(id) => set((st) => ({ ...st, highlight: { ...st.highlight, edgeIds: toggle(st.highlight.edgeIds, id) } }))}
              caption={
                step.kind === 'attack'
                  ? '図をクリックして、この攻撃で通る機器と矢印を選んでください。矢印は攻撃が進む順に選ぶと、その順に番号が付きます（もう一度押すと外れます）。'
                  : 'このステップで光らせる機器・矢印をクリックで選んでください（なくてもかまいません）。'
              }
            />
            {(step.highlight.nodeIds.length > 0 || step.highlight.edgeIds.length > 0) && (
              <div className="ed-tools">
                <button type="button" onClick={() => set((st) => ({ ...st, highlight: { nodeIds: [], edgeIds: [] } }))}>選んだものをすべて外す</button>
              </div>
            )}

            {step.kind === 'countermeasure' && (
              <fieldset className="ed-group">
                <legend>このステップで並べる対策</legend>
                {s.countermeasures.length === 0 && <p className="ed-hint">まだ対策がありません。「対策」タブで作ってください。</p>}
                {s.countermeasures.map((c) => (
                  <label key={c.id} className="ed-check">
                    <input
                      type="checkbox"
                      checked={step.countermeasureIds.includes(c.id)}
                      onChange={() => set((st) => (st.kind === 'countermeasure' ? { ...st, countermeasureIds: toggle(st.countermeasureIds, c.id) } : st))}
                    />
                    {c.name || '（名前未入力の対策）'}
                  </label>
                ))}
              </fieldset>
            )}

            {step.kind === 'quiz' && (
              <fieldset className="ed-group">
                <legend>このステップで出す問題</legend>
                <select
                  aria-label="出す問題"
                  value={step.quizId}
                  onChange={(e) => set((st) => (st.kind === 'quiz' ? { ...st, quizId: e.target.value } : st))}
                >
                  <option value="">（選んでください）</option>
                  {s.quizzes.map((q, i) => (
                    <option key={q.id} value={q.id}>
                      問題{i + 1}：{q.question || '（問題文未入力）'}
                    </option>
                  ))}
                </select>
                <div className="ed-tools">
                  <button
                    type="button"
                    onClick={() => {
                      const qid = newId('q', allIds(s));
                      setScenario((x) => updateStep(addQuiz(x, step.level, qid).scenario, step.id, (st) => (st.kind === 'quiz' ? { ...st, quizId: qid } : st)));
                      goQuiz(qid);
                    }}
                  >
                    ＋ 新しい問題を作ってつなぐ
                  </button>
                  {step.quizId && (
                    <button type="button" onClick={() => goQuiz(step.quizId)}>
                      この問題を編集する →
                    </button>
                  )}
                </div>
              </fieldset>
            )}

            {step.kind === 'attack' && <AttackMitigation api={api} step={step} />}

            <ExplanationFields value={step.explanation} onChange={(explanation) => set((st) => ({ ...st, explanation }), 'explanation')} />
            <TextArea
              label="講師用のメモ（任意。講師モードでだけ表示）"
              value={step.presenterNote ?? ''}
              onChange={(presenterNote) => set((st) => ({ ...st, presenterNote }), 'note')}
            />
          </div>
        ) : (
          <p className="muted">左の一覧からステップを選ぶか、追加してください。</p>
        )
      }
    />
  );
}

const KIND_HINT: Record<StepKind, string> = {
  explain: '構成図や状況を説明するステップです。テーマE（初動対応）では、対応の手順もこれで並べます。',
  attack: '攻撃が進む様子を見せるステップです。通り道の矢印を1本以上選びます。',
  countermeasure: '対策を選んで効果を確かめるステップです。並べる対策を選びます。',
  quiz: '問題を出すステップです。「問題」タブで作った問題を1つ選びます。',
};

/** 攻撃ステップ：どの対策で断ち切れるかの表示と、防げない場合の説明 */
function AttackMitigation({ api, step }: { api: DraftApi; step: Extract<Step, { kind: 'attack' }> }) {
  const s = api.draft.scenario;
  const by = s.countermeasures.filter((c) => c.mitigatesStepIds.includes(step.id));
  const hasRisk = !!step.residualRisk;
  const set = (fn: (st: Step) => Step, key?: string) => api.setScenario((x) => updateStep(x, step.id, fn), key && `step:${step.id}:${key}`);
  return (
    <fieldset className="ed-group">
      <legend>この攻撃を断ち切る対策</legend>
      {by.length > 0 ? (
        <p>{by.map((c) => c.name || '（名前未入力）').join('、')}</p>
      ) : (
        <p className="ed-hint">
          {s.theme === 'E'
            ? 'テーマEでは対策がなくてもかまいません。'
            : 'まだどの対策にも選ばれていません。「対策」タブで選ぶか、防げない攻撃なら下で説明を書いてください。'}
        </p>
      )}
      <label className="ed-check">
        <input
          type="checkbox"
          checked={hasRisk}
          onChange={(e) =>
            set((st) => {
              if (st.kind !== 'attack') return st;
              if (e.target.checked) return { ...st, residualRisk: { beginner: '', deep: '' } };
              const { residualRisk: _r, ...rest } = st;
              void _r;
              return rest;
            })
          }
        />
        どの対策でも防げない攻撃として、その理由を書く
      </label>
      {step.residualRisk && (
        <ModalTextFields
          label="防げない理由（例：ほかのサイトでの流出は、自社では止められません）"
          value={step.residualRisk}
          onChange={(residualRisk) => set((st) => (st.kind === 'attack' ? { ...st, residualRisk } : st), 'risk')}
        />
      )}
    </fieldset>
  );
}
