import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { ExplainMode, LearningRecord, ScenarioProgress } from '../types/scenario';
import { createRecordStore, emptyProgress, type RecordStore } from '../lib/storage';

type Action =
  | { type: 'setMode'; mode: ExplainMode }
  | { type: 'setReduceMotion'; value: boolean }
  | { type: 'visit'; scenarioId: string; at: string }
  | { type: 'completeStep'; scenarioId: string; stepId: string }
  | { type: 'quizResult'; scenarioId: string; quizId: string; correct: boolean; at: string }
  | { type: 'resetProgress' }
  | { type: 'replace'; record: LearningRecord };

function updateProgress(r: LearningRecord, id: string, fn: (p: ScenarioProgress) => ScenarioProgress): LearningRecord {
  return { ...r, progress: { ...r.progress, [id]: fn(r.progress[id] ?? emptyProgress()) } };
}

export function reducer(r: LearningRecord, a: Action): LearningRecord {
  switch (a.type) {
    case 'setMode':
      return r.explainMode === a.mode ? r : { ...r, explainMode: a.mode };
    case 'setReduceMotion':
      return { ...r, reduceMotion: a.value };
    case 'visit':
      return updateProgress(r, a.scenarioId, (p) => ({ ...p, lastVisitedAt: a.at }));
    case 'completeStep':
      if (r.progress[a.scenarioId]?.completedStepIds.includes(a.stepId)) return r;
      return updateProgress(r, a.scenarioId, (p) => ({ ...p, completedStepIds: [...p.completedStepIds, a.stepId] }));
    case 'quizResult':
      return updateProgress(r, a.scenarioId, (p) => ({
        ...p,
        lastVisitedAt: a.at,
        quizResults: { ...p.quizResults, [a.quizId]: { correct: a.correct, answeredAt: a.at } },
      }));
    case 'resetProgress':
      return { ...r, progress: {} };
    case 'replace':
      return a.record;
  }
}

interface AppStateValue {
  record: LearningRecord;
  persistent: boolean;
  mode: ExplainMode;
  reduceMotion: boolean;
  setMode(mode: ExplainMode): void;
  setReduceMotion(v: boolean): void;
  visit(scenarioId: string): void;
  completeStep(scenarioId: string, stepId: string): void;
  recordQuiz(scenarioId: string, quizId: string, correct: boolean): void;
  resetAll(): void;
  replaceRecord(r: LearningRecord): void;
}

const Ctx = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children, store: given }: { children: ReactNode; store?: RecordStore }) {
  const store = useMemo(() => given ?? createRecordStore(), [given]);
  const [record, dispatch] = useReducer(reducer, undefined, () => store.load());

  useEffect(() => {
    store.save(record);
  }, [record, store]);

  // OS の「視差効果を減らす」設定を初期値として尊重する（明示的に設定済みなら上書きしない）
  const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // 操作関数は record に依存させず固定する（useEffect の依存に入れてもループしないように）
  const actions = useMemo(() => {
    const now = () => new Date().toISOString();
    return {
      setMode: (mode: ExplainMode) => dispatch({ type: 'setMode', mode }),
      setReduceMotion: (value: boolean) => dispatch({ type: 'setReduceMotion', value }),
      visit: (scenarioId: string) => dispatch({ type: 'visit', scenarioId, at: now() }),
      completeStep: (scenarioId: string, stepId: string) => dispatch({ type: 'completeStep', scenarioId, stepId }),
      recordQuiz: (scenarioId: string, quizId: string, correct: boolean) =>
        dispatch({ type: 'quizResult', scenarioId, quizId, correct, at: now() }),
      replaceRecord: (record: LearningRecord) => dispatch({ type: 'replace', record }),
      resetAll: () => {
        store.clear();
        dispatch({ type: 'resetProgress' });
      },
    };
  }, [store]);

  const value = useMemo<AppStateValue>(
    () => ({
      ...actions,
      record,
      persistent: store.persistent,
      mode: record.explainMode,
      reduceMotion: record.reduceMotion || Boolean(prefersReduced),
    }),
    [actions, record, store, prefersReduced],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppStateValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppStateProvider の外で useAppState が呼ばれました');
  return v;
}
