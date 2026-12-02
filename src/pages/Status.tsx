import type { Loadable } from '../data/load';
import { href } from '../lib/router';

export function Status({ state }: { state: Exclude<Loadable<unknown>, { status: 'ready' }> }) {
  if (state.status === 'loading') return <p className="status">読み込み中…</p>;
  return (
    <div className="status" role="alert">
      <p>読み込みに失敗しました：{state.error}</p>
      <a href={href.home()}>シナリオ一覧へ戻る</a>
    </div>
  );
}
