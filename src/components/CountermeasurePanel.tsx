import type { Countermeasure, Scenario } from '../types/scenario';
import { attackSteps, mitigatedStepIds } from '../lib/playback';
import { useAppState } from '../state/AppState';

/** F-06：対策の適用。複数同時に選べ、全部外すと攻撃経路が元に戻る */
export function CountermeasurePanel({
  scenario,
  available,
  selected,
  onChange,
}: {
  scenario: Scenario;
  available: Countermeasure[];
  selected: string[];
  onChange(ids: string[]): void;
}) {
  const { mode } = useAppState();
  const mitigated = mitigatedStepIds(scenario, selected.filter((id) => available.some((c) => c.id === id)));
  const attacks = attackSteps(scenario);
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <section className="cm-panel" aria-label="対策パネル">
      <h3 className="cm-title">🔒 対策を選ぶ（複数可）</h3>
      {available.map((c) => {
        const on = selected.includes(c.id);
        return (
          <div key={c.id} className={`cm${on ? ' on' : ''}`}>
            <label className="cm-head">
              <input type="checkbox" checked={on} onChange={() => toggle(c.id)} />
              <span>
                <strong>{c.name}</strong>
                <span className="small muted cm-summary">{c.summary[mode]}</span>
              </span>
            </label>
            {on && (
              <dl className="cm-detail">
                <dt>業務影響</dt>
                <dd>{c.businessImpact[mode]}</dd>
                <dt>残存リスク</dt>
                <dd>{c.residualRisk[mode]}</dd>
              </dl>
            )}
          </div>
        );
      })}
      {attacks.length > 0 && (
        <div className="cm-status" aria-live="polite">
          <h4>攻撃ステップの状態</h4>
          <ul>
            {attacks.map((a) => (
              <li key={a.id} className={mitigated.has(a.id) ? 'cut' : 'alive'}>
                {mitigated.has(a.id) ? '✓ 断ち切った：' : '⚠ まだ通る：'}
                {a.title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
