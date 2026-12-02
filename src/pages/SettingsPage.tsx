import { useRef, useState } from 'react';
import type { LearningRecord } from '../types/scenario';
import { href } from '../lib/router';
import { exportFileName, importRecord } from '../lib/storage';
import { useAppState } from '../state/AppState';
import { ModeToggle } from '../components/Parts';

type Msg = { kind: 'ok' | 'error'; text: string } | null;

export function SettingsPage() {
  const { record, reduceMotion, setReduceMotion, resetAll, replaceRecord, persistent } = useAppState();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<LearningRecord | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const count = Object.keys(record.progress).length;

  // F-12：学習記録をJSONでダウンロード（端末移行用）。外部へは送信しない
  const doExport = () => {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ kind: 'ok', text: `${a.download} を保存しました。` });
  };

  const onFile = async (f: File | undefined) => {
    setMsg(null);
    if (!f) return;
    if (f.size > 1024 * 1024) {
      setMsg({ kind: 'error', text: 'ファイルが大きすぎます（1MBまで）。' });
      return;
    }
    const r = importRecord(await f.text());
    if (!r) {
      setMsg({ kind: 'error', text: 'このファイルは学習記録として読み込めません。エクスポートしたJSONファイルを選んでください。' });
      return;
    }
    setPending(r);
  };

  return (
    <div className="settings">
      <a href={href.home()} className="back-link">← シナリオ一覧</a>
      <h1>設定</h1>

      <section className="panel">
        <h2>解説モードの既定値</h2>
        <p className="small muted">どの画面でも切り替えられます。選んだモードは次回も使われます。</p>
        <ModeToggle />
      </section>

      <section className="panel">
        <h2>アニメーション</h2>
        <label className="choice">
          <input type="checkbox" checked={record.reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} />
          アニメーションを減らす（攻撃経路の矢印を動かさず、静的に強調する）
        </label>
        {reduceMotion && !record.reduceMotion && <p className="small muted">端末の設定で「動きを減らす」が有効なため、アニメーションは止まっています。</p>}
      </section>

      <section className="panel">
        <h2>学習記録</h2>
        <p className="small">
          {persistent ? 'このブラウザ内にだけ保存しています。外部には送信しません。' : 'このブラウザでは保存できないため、ページを閉じると消えます。'}
          （記録のあるシナリオ：{count} 本）
        </p>

        <div className="row">
          <button type="button" onClick={doExport}>エクスポート（JSONを保存）</button>
          <button type="button" onClick={() => fileRef.current?.click()}>インポート…</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {!confirming ? (
            <button type="button" onClick={() => { setConfirming(true); setMsg(null); }} disabled={count === 0}>
              学習記録を削除…
            </button>
          ) : null}
        </div>
        <p className="small muted">別の端末に移すときは、エクスポートしたファイルを移行先でインポートしてください。</p>

        {pending && (
          <div className="confirm" role="alertdialog" aria-label="インポートの確認">
            <p>
              今の学習記録を、読み込んだ記録（シナリオ {Object.keys(pending.progress).length} 本分）で置き換えます。今の記録は消えます。
            </p>
            <button type="button" className="danger" onClick={() => { replaceRecord(pending); setPending(null); setMsg({ kind: 'ok', text: '学習記録を読み込みました。' }); }}>
              置き換える
            </button>
            <button type="button" onClick={() => setPending(null)}>やめる</button>
          </div>
        )}

        {confirming && (
          <div className="confirm" role="alertdialog" aria-label="削除の確認">
            <p>進捗とミニ問題の正誤をすべて削除します。元に戻せません。</p>
            <button type="button" className="danger" onClick={() => { resetAll(); setConfirming(false); setMsg({ kind: 'ok', text: '学習記録を削除しました。' }); }}>
              削除する
            </button>
            <button type="button" onClick={() => setConfirming(false)}>やめる</button>
          </div>
        )}
        {msg && (
          <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`small msg ${msg.kind}`}>
            {msg.text}
          </p>
        )}
      </section>
    </div>
  );
}
