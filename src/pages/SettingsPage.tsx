import { useState } from 'react';
import { href } from '../lib/router';
import { useAppState } from '../state/AppState';
import { ModeToggle } from '../components/Parts';

export function SettingsPage() {
  const { record, reduceMotion, setReduceMotion, resetAll, persistent } = useAppState();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const count = Object.keys(record.progress).length;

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
        {!confirming ? (
          <button type="button" onClick={() => { setConfirming(true); setDone(false); }} disabled={count === 0}>
            学習記録を削除…
          </button>
        ) : (
          <div className="confirm" role="alertdialog" aria-label="削除の確認">
            <p>進捗とミニ問題の正誤をすべて削除します。元に戻せません。</p>
            <button type="button" className="danger" onClick={() => { resetAll(); setConfirming(false); setDone(true); }}>
              削除する
            </button>
            <button type="button" onClick={() => setConfirming(false)}>やめる</button>
          </div>
        )}
        {done && <p role="status" className="small">学習記録を削除しました。</p>}
      </section>
    </div>
  );
}
