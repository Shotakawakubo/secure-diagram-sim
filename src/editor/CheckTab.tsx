import { Component, useState, type ReactNode } from 'react';
import type { Issue } from '../lib/scenarioChecks';
import { finalize, locateIssue, toJson, type EditorTab } from '../lib/editor';
import { githubActionsUrl, githubFileUrl, githubUploadUrl } from '../config';
import { Player } from '../pages/ScenarioPage';
import type { DraftApi } from './useDraft';

export const TAB_LABEL: Record<EditorTab, string> = {
  basic: '1 基本',
  diagram: '2 構成図',
  steps: '3 ステップ',
  countermeasures: '4 対策',
  quizzes: '5 問題',
  check: '6 確認と書き出し',
};

export function CheckTab({ api, issues, go }: { api: DraftApi; issues: Issue[]; go(tab: EditorTab, id?: string): void }) {
  const { draft } = api;
  const s = draft.scenario;
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const [copied, setCopied] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);

  const download = () => {
    const blob = new Blob([toJson(s)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = draft.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toJson(s));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="ed-check-tab">
      <section aria-labelledby="ed-issues">
        <h3 id="ed-issues">チェックの結果</h3>
        {issues.length === 0 ? (
          <p className="ed-ok">✓ 問題は見つかりませんでした。書き出して登録できます。</p>
        ) : (
          <>
            <p>
              {errors.length > 0 && <span className="ed-err-count">要修正 {errors.length}件</span>}
              {warnings.length > 0 && <span className="ed-warn-count">注意 {warnings.length}件</span>}
            </p>
            {errors.length > 0 && <p className="ed-hint">「要修正」が残っていると、登録しても公開されません（自動のチェックで止まります）。「注意」は公開できますが、見直しをおすすめします。</p>}
            <ul className="ed-issues">
              {[...errors, ...warnings].map((i, n) => {
                const loc = locateIssue(i.path, s);
                return (
                  <li key={n} className={i.severity}>
                    <span className="ed-issue-mark">{i.severity === 'error' ? '要修正' : '注意'}</span>
                    <span className="ed-issue-msg">{i.message}</span>
                    {loc.tab !== 'check' && (
                      <button type="button" onClick={() => go(loc.tab, loc.id)}>
                        {TAB_LABEL[loc.tab].replace(/^\d /, '')}で直す →
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="ed-preview">
        <div className="ed-detail-head">
          <h3 id="ed-preview">プレビュー（学ぶ人に見える画面）</h3>
          <button type="button" onClick={() => setPreviewKey((k) => k + 1)}>最初のステップから見る</button>
        </div>
        {s.steps.length === 0 ? (
          <p className="muted">ステップを作ると、ここで再生画面を確かめられます。</p>
        ) : (
          <div className="ed-preview">
            <PreviewBoundary key={`${previewKey}-${s.steps.length}`}>
              <Player scenario={finalize(s)} preview />
            </PreviewBoundary>
          </div>
        )}
      </section>

      <section aria-labelledby="ed-export">
        <h3 id="ed-export">書き出して登録する</h3>
        <ol className="ed-steps-guide">
          <li>
            <p>ファイルをダウンロードします。</p>
            <div className="ed-tools">
              <button type="button" className="primary" onClick={download}>
                ⬇ {draft.fileName} をダウンロード
              </button>
              <button type="button" onClick={copy}>{copied ? '✓ コピーしました' : '中身をコピー'}</button>
            </div>
            {errors.length > 0 && <p className="ed-hint over">要修正が {errors.length}件 残っています。このままでは公開されません。</p>}
          </li>
          <li>
            <p>
              <a href={githubUploadUrl()} target="_blank" rel="noreferrer">
                GitHubのアップロード画面
              </a>
              を開き、ダウンロードしたファイルをドラッグして置きます（GitHubのアカウントと、このリポジトリへの書き込み権限が必要です）。
            </p>
            {api.editingId && (
              <p className="muted small">
                既存のシナリオを直した場合は、同じファイル名（{draft.fileName}）で置くと上書きされます。
                （<a href={githubFileUrl(draft.fileName)} target="_blank" rel="noreferrer">今の公開版を見る</a>）
              </p>
            )}
          </li>
          <li>
            <p>画面の下の「Commit changes」を押します。変更の説明は「A-13を追加」のように短く書けば十分です。</p>
          </li>
          <li>
            <p>
              自動のチェックが始まります。2〜3分で
              <a href={githubActionsUrl()} target="_blank" rel="noreferrer">
                結果の画面
              </a>
              に緑の✓が付けば、公開サイトとシナリオ一覧に反映されています。赤の✕のときは、このページのチェックの結果を見直してください。
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}

/** プレビューで描画に失敗しても、作成画面ごと落ちないようにする */
class PreviewBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    if (this.state.error) {
      return <p className="ed-warn">プレビューを表示できませんでした。チェックの「要修正」を直してから、もう一度試してください。（{this.state.error}）</p>;
    }
    return this.props.children;
  }
}
