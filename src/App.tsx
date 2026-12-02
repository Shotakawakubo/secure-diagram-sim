import { useEffect, useState } from 'react';
import { DiagramView } from './components/DiagramView';
import type { ExplainMode, Scenario, ScenarioIndex, Step } from './types/scenario';

/**
 * Phase 0 プレビュー：型と A-01 の中身を確認するための簡易画面。
 * Phase 1 でホーム／シナリオ再生／結果画面（ハッシュルーティング）に置き換える。
 */
const base = import.meta.env.BASE_URL;

const KIND_LABEL: Record<Step['kind'], string> = {
  explain: '説明',
  attack: '攻撃',
  countermeasure: '対策',
  quiz: '確認（問題）',
};

export function App() {
  const [index, setIndex] = useState<ScenarioIndex | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [mode, setMode] = useState<ExplainMode>('beginner');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${base}scenarios/index.json`)
      .then((r) => r.json() as Promise<ScenarioIndex>)
      .then(async (idx) => {
        setIndex(idx);
        const first = idx.scenarios[0];
        if (!first) return;
        const s = (await fetch(`${base}scenarios/${first.file}`).then((r) => r.json())) as Scenario;
        setScenario(s);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  if (error) return <main className="wrap"><p role="alert">読み込みに失敗しました：{error}</p></main>;
  if (!index || !scenario) return <main className="wrap"><p>読み込み中…</p></main>;

  const step = scenario.steps[stepIdx]!;
  const ex = step.explanation[mode];
  const quiz = step.kind === 'quiz' ? scenario.quizzes.find((q) => q.id === step.quizId) : undefined;
  const cms = step.kind === 'countermeasure' ? scenario.countermeasures.filter((c) => step.countermeasureIds.includes(c.id)) : [];

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <p className="eyebrow">Phase 0 プレビュー · シナリオ {index.scenarios.length} 本</p>
          <h1>
            {scenario.id} {scenario.title}
          </h1>
          <p className="muted">{scenario.summary}</p>
        </div>
        <div className="mode" role="group" aria-label="解説モード">
          <button aria-pressed={mode === 'beginner'} onClick={() => setMode('beginner')}>初学者</button>
          <button aria-pressed={mode === 'deep'} onClick={() => setMode('deep')}>深掘り</button>
        </div>
      </header>

      <div className="layout">
        <section className="canvas" aria-label="構成図">
          <DiagramView
            diagram={scenario.diagram}
            highlightNodeIds={step.highlight.nodeIds}
            highlightEdgeIds={step.highlight.edgeIds}
            stepKind={step.kind}
          />
        </section>

        <section className="panel" aria-live="polite">
          <p className={`badge kind-${step.kind}`}>
            Level {step.level} · {KIND_LABEL[step.kind]}
          </p>
          <h2>{step.title}</h2>
          <h3>結論・対策のポイント</h3>
          <p>{ex.conclusion}</p>
          <h3>なぜそうなるか</h3>
          <p>{ex.mechanism}</p>
          <h3>注意点・残存リスク</h3>
          <p>{ex.caution}</p>

          {quiz && (
            <div className="box">
              <p className="box-title">ミニ問題（{quiz.type}）</p>
              <p>{quiz.question}</p>
              {(quiz.type === 'single' || quiz.type === 'multiple') && (
                <ul>{quiz.choices.map((c) => <li key={c.id}>{c.text}</li>)}</ul>
              )}
              {quiz.type === 'order' && <ul>{quiz.items.map((c) => <li key={c.id}>{c.text}</li>)}</ul>}
              <details>
                <summary>正解と解説</summary>
                <p>{quiz.explanation[mode].conclusion}</p>
                <p>{quiz.explanation[mode].mechanism}</p>
                <p>{quiz.explanation[mode].caution}</p>
              </details>
            </div>
          )}

          {cms.map((c) => (
            <div className="box" key={c.id}>
              <p className="box-title">{c.name}</p>
              <p>{c.summary[mode]}</p>
              <p><strong>業務影響：</strong>{c.businessImpact[mode]}</p>
              <p><strong>残存リスク：</strong>{c.residualRisk[mode]}</p>
            </div>
          ))}
        </section>
      </div>

      <nav className="stepbar" aria-label="ステップ操作">
        <button onClick={() => setStepIdx((i) => Math.max(0, i - 1))} disabled={stepIdx === 0}>← 戻る</button>
        <span>
          {stepIdx + 1} / {scenario.steps.length}
        </span>
        <button onClick={() => setStepIdx((i) => Math.min(scenario.steps.length - 1, i + 1))} disabled={stepIdx === scenario.steps.length - 1}>
          次へ →
        </button>
      </nav>
    </main>
  );
}
