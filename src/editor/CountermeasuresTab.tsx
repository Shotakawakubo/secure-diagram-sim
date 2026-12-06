import { useState } from 'react';
import type { Countermeasure } from '../types/scenario';
import { addCountermeasure, allIds, moveItem, newId, removeCountermeasure, updateCountermeasure } from '../lib/editor';
import type { DraftApi } from './useDraft';
import { ItemTools, ListDetail, ListItem, ModalTextFields, TextField } from './fields';
import { PickDiagram, toggle } from './PickDiagram';

export function CountermeasuresTab({ api, focusId, issueCount }: { api: DraftApi; focusId?: string; issueCount: Map<string, number> }) {
  const { draft, setScenario } = api;
  const s = draft.scenario;
  const [selectedId, setSelectedId] = useState<string | null>(focusId ?? s.countermeasures[0]?.id ?? null);
  const index = s.countermeasures.findIndex((c) => c.id === selectedId);
  const cm = index >= 0 ? s.countermeasures[index] : undefined;
  const attacks = s.steps.map((st, i) => ({ st, i })).filter((x) => x.st.kind === 'attack');
  const cmSteps = s.steps.map((st, i) => ({ st, i })).filter((x) => x.st.kind === 'countermeasure');
  const set = (fn: (c: Countermeasure) => Countermeasure, key?: string) => cm && setScenario((x) => updateCountermeasure(x, cm.id, fn), key && `cm:${cm.id}:${key}`);

  return (
    <ListDetail
      list={
        <>
          <ol className="ed-items">
            {s.countermeasures.map((c) => (
              <li key={c.id}>
                <ListItem selected={c.id === selectedId} onSelect={() => setSelectedId(c.id)} issues={issueCount.get(c.id)}>
                  <span className="ed-item-title">🔒 {c.name || '（名前未入力）'}</span>
                </ListItem>
              </li>
            ))}
          </ol>
          {s.countermeasures.length === 0 && (
            <p className="muted small">
              {s.theme === 'E' ? 'テーマE（初動対応）では対策を作らないのがふつうです。' : '攻撃を断ち切る対策を、2〜3個作るのがおすすめです。'}
            </p>
          )}
          <button
            type="button"
            className="ed-add"
            onClick={() => {
              const id = newId('cm', allIds(s));
              setScenario((x) => addCountermeasure(x, id).scenario);
              setSelectedId(id);
            }}
          >
            ＋ 対策を追加
          </button>
        </>
      }
      detail={
        cm ? (
          <div className="ed-form" key={cm.id}>
            <div className="ed-detail-head">
              <h3>対策</h3>
              <ItemTools
                deleteLabel="対策"
                onUp={index > 0 ? () => setScenario((x) => ({ ...x, countermeasures: moveItem(x.countermeasures, index, -1) })) : undefined}
                onDown={index < s.countermeasures.length - 1 ? () => setScenario((x) => ({ ...x, countermeasures: moveItem(x.countermeasures, index, 1) })) : undefined}
                onDelete={() => {
                  setScenario((x) => removeCountermeasure(x, cm.id));
                  setSelectedId(null);
                }}
              />
            </div>
            <TextField label="名前" required value={cm.name} placeholder="例：パスコードと待機室" onChange={(name) => set((c) => ({ ...c, name }), 'name')} />
            <ModalTextFields label="要点（対策を選ぶチェックボックスの横に出ます）" value={cm.summary} onChange={(summary) => set((c) => ({ ...c, summary }), 'summary')} />

            <PickDiagram
              scenario={s}
              tone="blocked"
              nodeIds={[]}
              edgeIds={cm.blocksEdgeIds}
              protectedNodeIds={cm.targetNodeIds}
              onToggleNode={(id) => set((c) => ({ ...c, targetNodeIds: toggle(c.targetNodeIds, id) }))}
              onToggleEdge={(id) => set((c) => ({ ...c, blocksEdgeIds: toggle(c.blocksEdgeIds, id) }))}
              caption="図をクリックして設定します。機器を押すと「対策を施す機器」（🔒の印）、矢印を押すと「止める矢印」（灰色の破線と✕）になります。"
            />

            <fieldset className="ed-group">
              <legend>断ち切る攻撃（この対策を選ぶと、攻撃が止まったことになるステップ）</legend>
              {attacks.length === 0 && <p className="ed-hint">まだ攻撃のステップがありません。「ステップ」タブで作ってください。</p>}
              {attacks.map(({ st, i }) => (
                <label key={st.id} className="ed-check">
                  <input type="checkbox" checked={cm.mitigatesStepIds.includes(st.id)} onChange={() => set((c) => ({ ...c, mitigatesStepIds: toggle(c.mitigatesStepIds, st.id) }))} />
                  ステップ{i + 1}「{st.title || '（タイトル未入力）'}」
                </label>
              ))}
              {attacks.length > 0 && (
                <div className="ed-tools">
                  <button
                    type="button"
                    onClick={() =>
                      set((c) => ({
                        ...c,
                        mitigatesStepIds: attacks.filter(({ st }) => st.highlight.edgeIds.some((e) => c.blocksEdgeIds.includes(e))).map(({ st }) => st.id),
                      }))
                    }
                  >
                    止める矢印から自動で選ぶ
                  </button>
                </div>
              )}
            </fieldset>

            <ModalTextFields label="業務への影響（この対策で困ること）" value={cm.businessImpact} onChange={(businessImpact) => set((c) => ({ ...c, businessImpact }), 'impact')} />
            <ModalTextFields
              label="残るリスク（この対策でも防げないこと）"
              hint="「完全に防げる」とは書きません。"
              value={cm.residualRisk}
              onChange={(residualRisk) => set((c) => ({ ...c, residualRisk }), 'risk')}
            />

            <fieldset className="ed-group">
              <legend>この対策を並べるステップ</legend>
              {cmSteps.length === 0 && <p className="ed-hint">対策のステップがまだありません。「ステップ」タブで「＋ 🔒 対策」を追加してください。</p>}
              {cmSteps.map(({ st, i }) =>
                st.kind === 'countermeasure' ? (
                  <label key={st.id} className="ed-check">
                    <input
                      type="checkbox"
                      checked={st.countermeasureIds.includes(cm.id)}
                      onChange={() =>
                        setScenario((x) => ({
                          ...x,
                          steps: x.steps.map((y) => (y.id === st.id && y.kind === 'countermeasure' ? { ...y, countermeasureIds: toggle(y.countermeasureIds, cm.id) } : y)),
                        }))
                      }
                    />
                    ステップ{i + 1}「{st.title || '（タイトル未入力）'}」
                  </label>
                ) : null,
              )}
            </fieldset>
          </div>
        ) : (
          <p className="muted">左の一覧から対策を選ぶか、追加してください。</p>
        )
      }
    />
  );
}
