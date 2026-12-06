import { useMemo, useState, type ChangeEvent } from 'react';
import type { ScenarioIndexEntry, ThemeId } from '../types/scenario';
import { loadIndex, loadScenario, useLoad } from '../data/load';
import { href } from '../lib/router';
import { THEME_LABEL } from '../components/Parts';
import { checkDraft, defaultFileName, locateIssue, newScenario, nextScenarioId, parseScenarioJson, type EditorTab } from '../lib/editor';
import { clearSavedDraft, loadSavedDraft, useDraft, type SavedDraft } from '../editor/useDraft';
import { BasicTab } from '../editor/BasicTab';
import { DiagramTab } from '../editor/DiagramTab';
import { StepsTab } from '../editor/StepsTab';
import { CountermeasuresTab } from '../editor/CountermeasuresTab';
import { QuizzesTab } from '../editor/QuizzesTab';
import { CheckTab, TAB_LABEL } from '../editor/CheckTab';
import { Status } from './Status';

const TABS = Object.keys(TAB_LABEL) as EditorTab[];

/** F-14：シナリオ作成画面。#/editor（?from=A-01 で既存シナリオを直す） */
export function EditorPage({ from }: { from: string }) {
  const idx = useLoad(loadIndex, 'index');
  const [session, setSession] = useState<SavedDraft | null>(null);
  if (idx.status !== 'ready') return <Status state={idx} />;
  const entries = idx.data.scenarios;
  if (session) return <Editor key={session.savedAt} initial={session} entries={entries} onClose={() => setSession(null)} />;
  return <StartScreen entries={entries} from={from} onStart={setSession} />;
}

function StartScreen({ entries, from, onStart }: { entries: ScenarioIndexEntry[]; from: string; onStart(d: SavedDraft): void }) {
  const saved = useMemo(() => loadSavedDraft(), []);
  const ids = entries.map((e) => e.id);
  const [theme, setTheme] = useState<ThemeId>('A');
  const [baseId, setBaseId] = useState(from && ids.includes(from) ? from : (entries[0]?.id ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = (d: Omit<SavedDraft, 'savedAt'>) => {
    if (saved && !window.confirm('作りかけの下書きがあります。新しく始めると、その下書きは消えます。よろしいですか？')) return;
    clearSavedDraft();
    onStart({ ...d, savedAt: new Date().toISOString() });
  };

  const fromExisting = async (copy: boolean) => {
    const entry = entries.find((e) => e.id === baseId);
    if (!entry) return;
    setBusy(true);
    setError(null);
    try {
      const sc = structuredClone(await loadScenario(entry.id));
      if (copy) {
        const id = nextScenarioId(sc.theme, ids);
        start({ scenario: { ...sc, id, title: `${sc.title}（コピー）` }, fileName: defaultFileName(id), editingId: null });
      } else {
        start({ scenario: sc, fileName: entry.file, editingId: entry.id });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const fromFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const sc = parseScenarioJson(await file.text());
      const existing = entries.find((x) => x.id === sc.id);
      start({ scenario: sc, fileName: existing?.file ?? file.name, editingId: existing ? sc.id : null });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="editor-start">
      <a href={href.home()} className="back-link">← シナリオ一覧</a>
      <h1>シナリオを作る</h1>
      <p className="muted">
        画面の案内に沿って入力すると、シナリオのファイルができあがります。入力の途中はこのブラウザに自動で保存されます。できたファイルはGitHubに登録すると、自動のチェックのあと公開サイトに載ります。
      </p>
      <p>
        <a href={href.guide()}>📘 作り方のガイドを読む</a>
      </p>
      {error && <p className="ed-warn" role="alert">{error}</p>}

      {saved && (
        <section className="panel ed-start-card">
          <h2>続きから作る</h2>
          <p>
            <strong>{saved.scenario.id}</strong> {saved.scenario.title || '（タイトル未入力）'}
            <span className="muted small">（{new Date(saved.savedAt).toLocaleString('ja-JP')} に保存）</span>
          </p>
          <div className="ed-tools">
            <button type="button" className="primary" onClick={() => onStart(saved)}>続きを開く</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (window.confirm('下書きを削除しますか？元に戻せません。')) {
                  clearSavedDraft();
                  window.location.reload();
                }
              }}
            >
              下書きを削除
            </button>
          </div>
        </section>
      )}

      <section className="panel ed-start-card">
        <h2>新しく作る</h2>
        <label className="ed-field">
          テーマ
          <select value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)}>
            {(Object.keys(THEME_LABEL) as ThemeId[]).map((t) => (
              <option key={t} value={t}>{t}：{THEME_LABEL[t]}</option>
            ))}
          </select>
        </label>
        <p className="muted small">シナリオIDは {nextScenarioId(theme, ids)} になります（あとで変えられます）。</p>
        <button
          type="button"
          className="primary"
          onClick={() => {
            const id = nextScenarioId(theme, ids);
            start({ scenario: newScenario(id, theme), fileName: defaultFileName(id), editingId: null });
          }}
        >
          白紙から作る
        </button>
      </section>

      <section className="panel ed-start-card">
        <h2>公開中のシナリオを元にする</h2>
        <label className="ed-field">
          シナリオ
          <select value={baseId} onChange={(e) => setBaseId(e.target.value)}>
            {entries.map((e) => (
              <option key={e.id} value={e.id}>{e.id} {e.title}</option>
            ))}
          </select>
        </label>
        <div className="ed-tools">
          <button type="button" disabled={busy} onClick={() => fromExisting(false)}>このシナリオを直す</button>
          <button type="button" disabled={busy} onClick={() => fromExisting(true)}>コピーして新しく作る</button>
        </div>
        <p className="muted small">「直す」は言い回しの修正などに。「コピー」は同じ構成図で別の話を作るときに便利です。</p>
      </section>

      <section className="panel ed-start-card">
        <h2>ファイルを読み込む</h2>
        <p className="muted small">以前ダウンロードしたシナリオのファイル（.json）を開いて、続きを作れます。</p>
        <input type="file" accept=".json,application/json" onChange={fromFile} aria-label="シナリオのファイルを選ぶ" />
      </section>
    </div>
  );
}

export function Editor({ initial, entries, onClose }: { initial: SavedDraft; entries: ScenarioIndexEntry[]; onClose(): void }) {
  const api = useDraft(initial);
  const [nav, setNav] = useState<{ tab: EditorTab; id?: string; n: number }>({ tab: 'basic', n: 0 });
  const go = (tab: EditorTab, id?: string) => {
    setNav((v) => ({ tab, id, n: v.n + 1 }));
    window.scrollTo(0, 0);
  };
  const s = api.draft.scenario;
  const issues = useMemo(
    () => checkDraft(api.draft, { existingIds: entries.map((e) => e.id), editingId: api.editingId }),
    [api.draft, entries, api.editingId],
  );
  const errors = issues.filter((i) => i.severity === 'error').length;
  const { byTab, byId } = useMemo(() => {
    const byTab = new Map<EditorTab, number>();
    const byId = new Map<string, number>();
    issues.forEach((i) => {
      if (i.severity !== 'error') return;
      const loc = locateIssue(i.path, s);
      byTab.set(loc.tab, (byTab.get(loc.tab) ?? 0) + 1);
      if (loc.id) byId.set(loc.id, (byId.get(loc.id) ?? 0) + 1);
    });
    return { byTab, byId };
  }, [issues, s]);

  const key = `${nav.tab}:${nav.n}`;
  return (
    <div className="editor">
      <header className="ed-head">
        <div>
          <button type="button" className="link-button back-link" onClick={onClose}>← 最初の画面へ（下書きは保存されています）</button>
          <h1>
            <span className="muted">{s.id}</span> {s.title || '（タイトル未入力）'}
            {api.editingId && <span className="tag">公開中のシナリオを編集</span>}
          </h1>
        </div>
        <div className="ed-head-tools">
          <span className={`small ${api.saveError ? 'ed-err-count' : 'muted'}`} aria-live="polite">
            {api.saveError ? '⚠ このブラウザでは下書きを保存できません' : '✓ 自動で保存しています'}
          </span>
          <a href={href.guide()} target="_blank" rel="noreferrer" className="small">📘 作り方</a>
          <button type="button" onClick={api.undo} disabled={!api.canUndo} title="Ctrl+Z">↶ 元に戻す</button>
          <button type="button" onClick={api.redo} disabled={!api.canRedo} title="Ctrl+Shift+Z">↷ やり直す</button>
        </div>
      </header>

      <nav className="ed-tabs" role="tablist" aria-label="作成の手順">
        {TABS.map((t) => {
          const n = t === 'check' ? errors : (byTab.get(t) ?? 0);
          return (
            <button key={t} type="button" role="tab" aria-selected={nav.tab === t} onClick={() => go(t)}>
              {TAB_LABEL[t]}
              {n > 0 && <span className="ed-item-issues" aria-label={`要修正 ${n}件`}>{n}</span>}
            </button>
          );
        })}
      </nav>

      <div role="tabpanel" aria-label={TAB_LABEL[nav.tab]} className="ed-panel">
        {nav.tab === 'basic' && <BasicTab key={key} api={api} />}
        {nav.tab === 'diagram' && <DiagramTab key={key} api={api} focusId={nav.id} />}
        {nav.tab === 'steps' && <StepsTab key={key} api={api} focusId={nav.id} issueCount={byId} goQuiz={(id) => go('quizzes', id)} />}
        {nav.tab === 'countermeasures' && <CountermeasuresTab key={key} api={api} focusId={nav.id} issueCount={byId} />}
        {nav.tab === 'quizzes' && <QuizzesTab key={key} api={api} focusId={nav.id} issueCount={byId} />}
        {nav.tab === 'check' && <CheckTab key={key} api={api} issues={issues} go={go} />}
      </div>

      <footer className="ed-foot">
        {nav.tab !== 'basic' && (
          <button type="button" onClick={() => go(TABS[TABS.indexOf(nav.tab) - 1]!)}>
            ← {TAB_LABEL[TABS[TABS.indexOf(nav.tab) - 1]!].replace(/^\d /, '')}
          </button>
        )}
        <span className="ed-foot-status">
          {errors > 0 ? <span className="ed-err-count">要修正 {errors}件</span> : <span className="ed-ok">✓ 要修正なし</span>}
        </span>
        {nav.tab !== 'check' && (
          <button type="button" className="primary" onClick={() => go(TABS[TABS.indexOf(nav.tab) + 1]!)}>
            {TAB_LABEL[TABS[TABS.indexOf(nav.tab) + 1]!].replace(/^\d /, '')} →
          </button>
        )}
      </footer>
    </div>
  );
}
