import { useEffect, useMemo, useState } from 'react';
import type { Scenario } from '../types/scenario';
import { loadScenario, useLoad } from '../data/load';
import { availableCountermeasures, deriveDiagramState } from '../lib/playback';
import { href, replaceHash } from '../lib/router';
import { useAppState } from '../state/AppState';
import { DiagramView } from '../components/DiagramView';
import { CountermeasurePanel } from '../components/CountermeasurePanel';
import { QuizView } from '../components/QuizView';
import { DetailBox, ExplanationView, KIND_ICON_TEXT, KIND_LABEL, ModeToggle } from '../components/Parts';
import { Status } from './Status';

const noop = () => {};

export function ScenarioPage({ id, step = 0, presenter = false }: { id: string; step?: number; presenter?: boolean }) {
  const s = useLoad(() => loadScenario(id), id);
  if (s.status !== 'ready') return <Status state={s} />;
  return <Player key={id} scenario={s.data} initialStep={step} initialPresenter={presenter} />;
}

export function Player({
  scenario,
  initialStep = 0,
  initialPresenter = false,
  preview = false,
}: {
  scenario: Scenario;
  initialStep?: number;
  initialPresenter?: boolean;
  /** 作成画面のプレビュー：学習記録を付けず、URL も書き換えない */
  preview?: boolean;
}) {
  const app = useAppState();
  const { mode, reduceMotion } = app;
  const visit = preview ? noop : app.visit;
  const completeStep = preview ? noop : app.completeStep;
  const recordQuiz = preview ? noop : app.recordQuiz;
  const [stepIndex, setStepIndex] = useState(() => Math.min(Math.max(0, initialStep), scenario.steps.length - 1));
  const [selectedCms, setSelectedCms] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  // F-11 講師モード：解説を大きく表示し、発表者メモを出す。URL の ?presenter=1 で共有できる
  const [presenter, setPresenter] = useState(initialPresenter);

  const step = scenario.steps[stepIndex]!;
  const total = scenario.steps.length;
  const isLast = stepIndex === total - 1;
  const quiz = step.kind === 'quiz' ? scenario.quizzes.find((q) => q.id === step.quizId) : undefined;
  const nodeQuiz = quiz?.type === 'node' ? quiz : undefined;
  const available = useMemo(() => availableCountermeasures(scenario, stepIndex), [scenario, stepIndex]);
  const diagramState = useMemo(() => deriveDiagramState(scenario, stepIndex, selectedCms), [scenario, stepIndex, selectedCms]);

  useEffect(() => {
    visit(scenario.id);
  }, [scenario.id, visit]);
  // 現在のステップを URL に反映（再読み込みや共有で同じステップから開ける）
  useEffect(() => {
    if (!preview) replaceHash(href.scenario(scenario.id, stepIndex, presenter));
  }, [scenario.id, stepIndex, presenter, preview]);
  // 確認（問題）以外のステップは表示した時点で完了扱い。問題は回答時に完了
  useEffect(() => {
    if (step.kind !== 'quiz') completeStep(scenario.id, step.id);
  }, [scenario.id, step.id, step.kind, completeStep]);

  const goTo = (i: number) => {
    if (i < 0 || i >= total) return;
    setStepIndex(i);
    setPicked([]);
    setDetailId(null);
  };

  // F-11 の先取り：←/→ でステップ操作（入力中は無効）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') setStepIndex((i) => Math.min(total - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        setPicked([]);
        setDetailId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  const onNode = (nid: string) => {
    if (nodeQuiz) {
      if (nodeQuiz.candidateNodeIds && !nodeQuiz.candidateNodeIds.includes(nid)) return;
      setPicked((p) => (p.includes(nid) ? p.filter((x) => x !== nid) : [...p, nid]));
      return;
    }
    setDetailId((d) => (d === nid ? null : nid));
  };

  return (
    <div className={`player${presenter ? ' presenter' : ''}`}>
      <header className="player-head">
        <div>
          {!preview && <a href={href.home()} className="back-link">← シナリオ一覧</a>}
          <h1>
            <span className="muted">{scenario.id}</span> {scenario.title}
          </h1>
        </div>
        <div className="head-tools">
          <button type="button" aria-pressed={presenter} onClick={() => setPresenter((v) => !v)} className="presenter-toggle">
            講師モード
          </button>
          <ModeToggle />
        </div>
      </header>

      <div className="layout">
        <section className="canvas" aria-label="構成図キャンバス">
          <DiagramView
            diagram={scenario.diagram}
            state={diagramState}
            stepKind={step.kind}
            reduceMotion={reduceMotion}
            selectedId={detailId}
            pickedNodeIds={nodeQuiz ? picked : []}
            pickableNodeIds={nodeQuiz ? (nodeQuiz.candidateNodeIds ?? null) : undefined}
            onNodeActivate={onNode}
            onEdgeActivate={(eid) => !nodeQuiz && setDetailId((d) => (d === eid ? null : eid))}
          />
        </section>

        <section className="panel" aria-label="解説パネル">
          {detailId && <DetailBox scenario={scenario} id={detailId} onClose={() => setDetailId(null)} />}

          <div aria-live="polite">
            <p className={`badge kind-${step.kind}`}>
              <span aria-hidden="true">{KIND_ICON_TEXT[step.kind]} </span>
              {KIND_LABEL[step.kind]} · Level {step.level}
            </p>
            <h2>{step.title}</h2>
          </div>
          {presenter && step.presenterNote && (
            <p className="presenter-note">
              <strong>発表者メモ：</strong>
              {step.presenterNote}
            </p>
          )}
          <ExplanationView key={`${step.id}-${mode}`} ex={step.explanation[mode]} />

          {step.kind === 'attack' && step.residualRisk && (
            <p className="note">この攻撃を断ち切る対策はありません：{step.residualRisk[mode]}</p>
          )}

          {quiz && (
            <QuizView
              key={quiz.id}
              scenario={scenario}
              quiz={quiz}
              picked={picked}
              setPicked={setPicked}
              onAnswered={(ok) => {
                recordQuiz(scenario.id, quiz.id, ok);
                completeStep(scenario.id, step.id);
              }}
            />
          )}

          {available.length > 0 && (
            <CountermeasurePanel scenario={scenario} available={available} selected={selectedCms} onChange={setSelectedCms} />
          )}
        </section>
      </div>

      <nav className="stepbar" aria-label="ステップ操作">
        <button type="button" onClick={() => goTo(stepIndex - 1)} disabled={stepIndex === 0}>
          ← 戻る
        </button>
        <div className="dots" role="group" aria-label="ステップ一覧">
          {scenario.steps.map((st, i) => (
            <button
              key={st.id}
              type="button"
              className={`dot kind-${st.kind}${i === stepIndex ? ' current' : ''}`}
              aria-label={`ステップ${i + 1}：${KIND_LABEL[st.kind]}「${st.title}」`}
              aria-current={i === stepIndex ? 'step' : undefined}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
        <span className="step-count">
          {stepIndex + 1} / {total}
        </span>
        {isLast && preview ? (
          <span className="muted small">最後のステップです</span>
        ) : isLast ? (
          <a className="button primary" href={href.result(scenario.id)}>
            結果を見る →
          </a>
        ) : (
          <button type="button" className="primary" onClick={() => goTo(stepIndex + 1)}>
            次へ →
          </button>
        )}
      </nav>
    </div>
  );
}
