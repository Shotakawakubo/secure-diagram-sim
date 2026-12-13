import { useState } from 'react';
import type { Level, ScenarioIndexEntry, ScenarioProgress, ThemeId } from '../types/scenario';
import { loadIndex, loadScenario, useLoad } from '../data/load';
import { href } from '../lib/router';
import { useAppState } from '../state/AppState';
import { ProgressBar, THEME_LABEL } from '../components/Parts';
import { Status } from './Status';
import { NewsPanel } from '../components/NewsPanel';

type ProgressFilter = 'all' | 'todo' | 'doing' | 'done';
type TimeFilter = 'all' | 'short' | 'long';
type DifficultyFilter = 'all' | 'standard' | 'advanced';

/** 完了率の算出に各シナリオのステップ数が要るため、一覧表示時に本体も読む（1本100KB以下・数本の想定） */
function useStepCounts(entries: ScenarioIndexEntry[]): Record<string, number> {
  const key = entries.map((e) => e.id).join(',');
  const s = useLoad(async () => {
    const all = await Promise.all(entries.map((e) => loadScenario(e.id).then((sc) => [e.id, sc.steps.length] as const).catch(() => [e.id, 0] as const)));
    return Object.fromEntries(all) as Record<string, number>;
  }, `counts:${key}`);
  return s.status === 'ready' ? s.data : {};
}

export function progressRatio(p: ScenarioProgress | undefined, steps: number): number {
  if (!p || steps === 0) return 0;
  return Math.min(1, p.completedStepIds.length / steps);
}

export function HomePage() {
  const idx = useLoad(loadIndex, 'index');
  if (idx.status !== 'ready') return <Status state={idx} />;
  return <ScenarioList entries={idx.data.scenarios} />;
}

function ScenarioList({ entries }: { entries: ScenarioIndexEntry[] }) {
  const { record } = useAppState();
  const counts = useStepCounts(entries);
  const [theme, setTheme] = useState<ThemeId | 'all'>('all');
  const [level, setLevel] = useState<Level | 'all'>('all');
  const [time, setTime] = useState<TimeFilter>('all');
  const [prog, setProg] = useState<ProgressFilter>('all');
  const [diff, setDiff] = useState<DifficultyFilter>('all');

  const ratio = (e: ScenarioIndexEntry) => progressRatio(record.progress[e.id], counts[e.id] ?? 0);
  const state = (e: ScenarioIndexEntry): ProgressFilter => {
    const r = ratio(e);
    return r >= 1 ? 'done' : r > 0 ? 'doing' : 'todo';
  };

  const shown = entries.filter(
    (e) =>
      (theme === 'all' || e.theme === theme) &&
      (level === 'all' || e.levels.includes(level)) &&
      (time === 'all' || (time === 'short' ? e.estimatedMinutes <= 15 : e.estimatedMinutes > 15)) &&
      (prog === 'all' || state(e) === prog) &&
      (diff === 'all' || (e.difficulty ?? 'standard') === diff),
  );
  const themes = [...new Set(entries.map((e) => e.theme))].sort();

  return (
    <div>
      <section className="intro">
        <h1>セキュア構成図シミュレーター</h1>
        <p className="muted">
          構成図の上で「どこから侵入し、どの経路で、何に到達し、どの対策で断ち切るか」をステップごとに追いかけます。
        </p>
      </section>

      <NewsPanel />

      <section className="filters" aria-label="絞り込み">
        <label>
          テーマ
          <select value={theme} onChange={(e) => setTheme(e.target.value as ThemeId | 'all')}>
            <option value="all">すべて</option>
            {themes.map((t) => (
              <option key={t} value={t}>
                {t}：{THEME_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          レベル
          <select value={level} onChange={(e) => setLevel(e.target.value === 'all' ? 'all' : (Number(e.target.value) as Level))}>
            <option value="all">すべて</option>
            <option value="1">Level 1：通り道と役割</option>
            <option value="2">Level 2：弱点から被害まで</option>
            <option value="3">Level 3：対策と残存リスク</option>
          </select>
        </label>
        <label>
          難易度
          <select value={diff} onChange={(e) => setDiff(e.target.value as DifficultyFilter)}>
            <option value="all">すべて</option>
            <option value="standard">標準</option>
            <option value="advanced">上級</option>
          </select>
        </label>
        <label>
          所要時間
          <select value={time} onChange={(e) => setTime(e.target.value as TimeFilter)}>
            <option value="all">すべて</option>
            <option value="short">15分以内</option>
            <option value="long">15分超</option>
          </select>
        </label>
        <label>
          進捗
          <select value={prog} onChange={(e) => setProg(e.target.value as ProgressFilter)}>
            <option value="all">すべて</option>
            <option value="todo">未着手</option>
            <option value="doing">学習中</option>
            <option value="done">完了</option>
          </select>
        </label>
      </section>

      <p className="muted small" aria-live="polite">
        {shown.length} / {entries.length} 本
      </p>
      <ul className="cards">
        {shown.map((e) => {
          const r = ratio(e);
          return (
            <li key={e.id}>
              <a className="card" href={href.scenario(e.id)}>
                <span className="card-meta">
                  {e.difficulty === 'advanced' && <span className="tag advanced">上級</span>}
                  <span className="tag">テーマ{e.theme}</span>
                  <span className="tag">Level {e.levels.join('〜').replace(/〜.*〜/, '〜')}</span>
                  <span className="tag">約{e.estimatedMinutes}分</span>
                </span>
                <span className="card-id muted">{e.id} · {THEME_LABEL[e.theme]}</span>
                <span className="card-title">{e.title}</span>
                <ProgressBar value={r} label={`${e.title} の進捗`} />
                <span className="small muted">{r >= 1 ? '完了' : r > 0 ? `進捗 ${Math.round(r * 100)}%` : '未着手'}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p>条件に合うシナリオはありません。</p>}
    </div>
  );
}
