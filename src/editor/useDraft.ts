import { useCallback, useEffect, useRef, useState } from 'react';
import type { Scenario } from '../types/scenario';
import type { Draft } from '../lib/editor';

/** 下書きの保存先（学習記録とは別のキー） */
export const DRAFT_KEY = 'secure-diagram-sim:editor-draft:v1';

export interface SavedDraft extends Draft {
  /** 既存シナリオを編集している場合、その ID（上書きの警告を出さないため） */
  editingId: string | null;
  savedAt: string;
}

export function loadSavedDraft(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SavedDraft;
    return d && d.scenario && typeof d.fileName === 'string' ? d : null;
  } catch {
    return null;
  }
}

export function clearSavedDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 保存できない環境では何もしない
  }
}

const HISTORY_LIMIT = 100;
/** 同じ項目への連続入力は、この時間内なら1回の操作としてまとめる（1文字ずつ戻らないように） */
const MERGE_MS = 800;

/**
 * 下書きの状態と、元に戻す/やり直す、自動保存をまとめた hook。
 * update(fn, mergeKey) の mergeKey が直前と同じなら履歴を1つにまとめる。
 */
export function useDraft(initial: SavedDraft) {
  const [state, setState] = useState({ past: [] as Draft[], present: initial as Draft, future: [] as Draft[] });
  const [editingId, setEditingId] = useState(initial.editingId);
  const [saveError, setSaveError] = useState(false);
  const last = useRef<{ key: string; at: number } | null>(null);

  const update = useCallback((fn: (d: Draft) => Draft, mergeKey?: string) => {
    const now = Date.now();
    const merge = !!mergeKey && last.current?.key === mergeKey && now - last.current.at < MERGE_MS;
    last.current = mergeKey ? { key: mergeKey, at: now } : null;
    setState((st) => {
      const next = fn(st.present);
      if (next === st.present) return st;
      return {
        past: merge ? st.past : [...st.past, st.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
      };
    });
  }, []);

  const setScenario = useCallback(
    (fn: (s: Scenario) => Scenario, mergeKey?: string) => update((d) => {
      const s = fn(d.scenario);
      return s === d.scenario ? d : { ...d, scenario: s };
    }, mergeKey),
    [update],
  );

  const undo = useCallback(() => {
    last.current = null;
    setState((st) => (st.past.length === 0 ? st : { past: st.past.slice(0, -1), present: st.past[st.past.length - 1]!, future: [st.present, ...st.future] }));
  }, []);
  const redo = useCallback(() => {
    last.current = null;
    setState((st) => (st.future.length === 0 ? st : { past: [...st.past, st.present], present: st.future[0]!, future: st.future.slice(1) }));
  }, []);

  // 自動保存（入力が落ち着いてから）
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved: SavedDraft = { ...state.present, editingId, savedAt: new Date().toISOString() };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(saved));
        setSaveError(false);
      } catch {
        setSaveError(true);
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [state.present, editingId]);

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y（入力欄の中ではブラウザ標準の取り消しに任せる）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  return {
    draft: state.present,
    update,
    setScenario,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    editingId,
    setEditingId,
    saveError,
  };
}

export type DraftApi = ReturnType<typeof useDraft>;
