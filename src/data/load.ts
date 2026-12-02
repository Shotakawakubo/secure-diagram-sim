import { useEffect, useState } from 'react';
import type { Glossary, GlossaryEntry, Scenario, ScenarioIndex } from '../types/scenario';

const base = import.meta.env.BASE_URL;
const cache = new Map<string, Promise<unknown>>();

function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`${base}${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path} を読み込めません（HTTP ${r.status}）`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadIndex = () => getJson<ScenarioIndex>('scenarios/index.json');
export const loadGlossary = () => getJson<Glossary>('glossary.json');

/** 用語集の項目。読み込み前・失敗時は空配列（本文はリンクなしで表示する） */
export function useGlossaryEntries(): GlossaryEntry[] {
  const g = useLoad(loadGlossary, 'glossary');
  return g.status === 'ready' ? g.data.entries : EMPTY;
}
const EMPTY: GlossaryEntry[] = [];

export async function loadScenario(id: string): Promise<Scenario> {
  const index = await loadIndex();
  const entry = index.scenarios.find((e) => e.id === id);
  if (!entry) throw new Error(`シナリオ ${id} は見つかりません`);
  return getJson<Scenario>(`scenarios/${entry.file}`);
}

export type Loadable<T> = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: T };

export function useLoad<T>(fn: () => Promise<T>, key: string): Loadable<T> {
  const [state, setState] = useState<{ key: string; value: Loadable<T> }>({ key, value: { status: 'loading' } });
  useEffect(() => {
    let alive = true;
    fn().then(
      (data) => alive && setState({ key, value: { status: 'ready', data } }),
      (e: unknown) => alive && setState({ key, value: { status: 'error', error: e instanceof Error ? e.message : String(e) } }),
    );
    return () => {
      alive = false;
    };
    // fn は key で一意に決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state.value : { status: 'loading' };
}
