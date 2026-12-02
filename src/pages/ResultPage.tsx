import type { Scenario, ScenarioIndexEntry } from '../types/scenario';
import { loadIndex, loadScenario, useLoad } from '../data/load';
import { href } from '../lib/router';
import { useAppState } from '../state/AppState';
import { ModeToggle } from '../components/Parts';
import { progressRatio } from './HomePage';
import { Status } from './Status';

export function ResultPage({ id }: { id: string }) {
  const s = useLoad(async () => ({ scenario: await loadScenario(id), index: await loadIndex() }), `result:${id}`);
  if (s.status !== 'ready') return <Status state={s} />;
  return <Result scenario={s.data.scenario} entries={s.data.index.scenarios} />;
}

function Result({ scenario, entries }: { scenario: Scenario; entries: ScenarioIndexEntry[] }) {
  const { record, mode } = useAppState();
  const p = record.progress[scenario.id];
  const answered = scenario.quizzes.filter((q) => p?.quizResults[q.id]);
  const correct = answered.filter((q) => p?.quizResults[q.id]?.correct);
  const unmitigated = scenario.steps.filter((st) => st.kind === 'attack' && st.residualRisk);

  // 次のおすすめ：一覧で後ろにある未完了のシナリオ → なければ先頭から
  const pos = entries.findIndex((e) => e.id === scenario.id);
  const rotated = [...entries.slice(pos + 1), ...entries.slice(0, Math.max(0, pos))];
  const next = rotated.find((e) => {
    const pr = record.progress[e.id];
    return !pr || pr.completedStepIds.length === 0;
  }) ?? rotated[0];

  return (
    <div className="result">
      <header className="player-head">
        <div>
          <a href={href.scenario(scenario.id)} className="back-link">← シナリオに戻る</a>
          <h1>
            結果：<span className="muted">{scenario.id}</span> {scenario.title}
          </h1>
        </div>
        <ModeToggle />
      </header>

      <section className="panel">
        <h2>ミニ問題</h2>
        <p className="score">
          {correct.length} / {scenario.quizzes.length} 問 正解
          {answered.length < scenario.quizzes.length && <span className="small muted">（未回答 {scenario.quizzes.length - answered.length} 問）</span>}
        </p>
        <ul className="quiz-results">
          {scenario.quizzes.map((q) => {
            const r = p?.quizResults[q.id];
            return (
              <li key={q.id}>
                <span className={r ? (r.correct ? 'ok' : 'ng') : 'muted'}>{r ? (r.correct ? '○' : '×') : '－'}</span> {q.question}
              </li>
            );
          })}
        </ul>
        <p className="small muted">ステップ完了率 {Math.round(progressRatio(p, scenario.steps.length) * 100)}%</p>
      </section>

      <section className="panel">
        <h2>要点のまとめ</h2>
        <ul>{scenario.keyPoints.map((k) => <li key={k}>{k}</li>)}</ul>
      </section>

      {(scenario.countermeasures.length > 0 || unmitigated.length > 0) && (
        <section className="panel">
          <h2>残存リスクの振り返り</h2>
          <p className="small muted">どの対策も「完全」ではありません。対策ごとに残るリスクと業務影響を確認しましょう。</p>
          <dl className="residual">
            {scenario.countermeasures.map((c) => (
              <div key={c.id}>
                <dt>🔒 {c.name}</dt>
                <dd>
                  <strong>残存リスク：</strong>
                  {c.residualRisk[mode]}
                </dd>
                <dd>
                  <strong>業務影響：</strong>
                  {c.businessImpact[mode]}
                </dd>
              </div>
            ))}
            {unmitigated.map((st) =>
              st.kind === 'attack' && st.residualRisk ? (
                <div key={st.id}>
                  <dt>⚠ {st.title}</dt>
                  <dd>{st.residualRisk[mode]}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </section>
      )}

      <nav className="result-nav">
        <a className="button" href={href.scenario(scenario.id)}>もう一度</a>
        <a className="button" href={href.home()}>シナリオ一覧</a>
        {next && next.id !== scenario.id && (
          <a className="button primary" href={href.scenario(next.id)}>
            次のおすすめ：{next.id} {next.title} →
          </a>
        )}
      </nav>
    </div>
  );
}
