import { useState } from 'react';
import type { Scenario, ThemeId } from '../types/scenario';
import { loadIndex, loadScenario, useLoad } from '../data/load';
import { href, replaceHash } from '../lib/router';
import { useAppState } from '../state/AppState';
import { THEME_LABEL } from '../components/Parts';
import { progressRatio } from './HomePage';
import { Status } from './Status';

/** 全シナリオに共通する基本の心得。related は関連シナリオのID */
export const PRINCIPLES: { text: string; detail: string; related: string[] }[] = [
  { text: '身に覚えのない通知や連絡は、押さず・返さず・すぐ報告する。', detail: '承認の通知、ログインの通知、脅迫のメールは、だれかが動いているサイン。', related: ['A-08', 'E-05', 'E-10'] },
  { text: '「急いで」「今すぐ」と言われたら、別の連絡手段で確かめる。', detail: '急がせるのは、考える時間を奪うため。電話番号は、届いたメールではなく手元の情報で調べる。', related: ['D-03', 'C-10', 'A-09'] },
  { text: 'パスワードは使い回さない。多要素認証を使い、できればパスキーへ。', detail: 'ほかのサイトでの流出が、そのまま自社への入口になる。', related: ['A-01', 'B-11', 'A-08'] },
  { text: '1つの対策に頼らず、入口・中・出口で何重にも守る。', detail: 'どの対策にも残るリスクがある。組み合わせてすき間を埋める。', related: ['A-01', 'B-01', 'D-01'] },
  { text: '権限は必要な分だけ。管理者のアカウントはふだん使わない。', detail: '広すぎる権限は、乗っ取られたときの被害をそのまま広げる。', related: ['C-03', 'C-07', 'C-11'] },
  { text: '1台の感染は起きる前提で、広がらない作りにする。', detail: '最初の1台を完全に防ぐことは難しい。分ける・つなげない・同じ鍵を使わない。', related: ['C-01', 'C-11', 'C-08'] },
  { text: '本物のデータを置く場所は、どこでも本番と同じように守る。', detail: 'テスト環境、共有リンク、USBメモリ、外部サービスも、中身が本物なら同じくらい大切。', related: ['B-12', 'B-04', 'D-12'] },
  { text: '使っている機器やサービスを把握し、修正はすぐ当てる。', detail: '知らない機器や古いままの機器が、攻撃者の入口になる。', related: ['A-02', 'E-07', 'C-12'] },
  { text: '感染が疑われたら、電源は切らずにネットワークから切り離す。', detail: '電源を切ると調査の手がかりが消えることがある。切り離して、窓口の指示を待つ。', related: ['E-03', 'E-01', 'C-08'] },
  { text: 'やってしまったら、隠さず早く報告する。報告した人を責めない。', detail: '初動の早さが被害の大きさを決める。報告しやすい職場が、いちばんの守り。', related: ['E-08', 'E-04', 'E-11'] },
];

/** すべてのシナリオ本体を読み込む（一覧と同じキャッシュを使う） */
function useAllScenarios(ids: string[]) {
  return useLoad(async () => {
    const all = await Promise.all(ids.map((id) => loadScenario(id).catch(() => null)));
    return all.filter((s): s is Scenario => s !== null);
  }, `all:${ids.join(',')}`);
}

/** 覚えておきたいこと：基本の心得と、シナリオ別のポイントをまとめて見る */
export function KeyPointsPage({ q }: { q: string }) {
  const idx = useLoad(loadIndex, 'index');
  if (idx.status !== 'ready') return <Status state={idx} />;
  return <KeyPoints ids={idx.data.scenarios.map((e) => e.id)} initial={q} />;
}

function KeyPoints({ ids, initial }: { ids: string[]; initial: string }) {
  const all = useAllScenarios(ids);
  const { record } = useAppState();
  const [q, setQ] = useState(initial);
  const [theme, setTheme] = useState<ThemeId | 'all'>('all');
  if (all.status !== 'ready') return <Status state={all} />;

  const titles = Object.fromEntries(all.data.map((s) => [s.id, s.title]));
  const norm = (s: string) => s.toLowerCase().normalize('NFKC');
  const needle = norm(q.trim());
  const hit = (s: Scenario) => !needle || [s.id, s.title, ...s.keyPoints].some((t) => norm(t).includes(needle));
  const matched = all.data.filter(hit);
  const themes = [...new Set(all.data.map((s) => s.theme))].sort();
  const shownThemes = themes.filter((t) => theme === 'all' || t === theme).filter((t) => matched.some((s) => s.theme === t));
  const principles = PRINCIPLES.filter((p) => !needle || norm(p.text + p.detail).includes(needle));
  const done = (s: Scenario) => progressRatio(record.progress[s.id], s.steps.length) >= 1;

  return (
    <div className="glossary keypoints">
      <a href={href.home()} className="back-link no-print">← シナリオ一覧</a>
      <div className="player-head">
        <h1>覚えておきたいこと</h1>
        <button type="button" className="button no-print" onClick={() => window.print()}>印刷する</button>
      </div>
      <p className="muted">全シナリオに共通する基本の心得と、シナリオごとのポイントをまとめています。勉強会の前後の復習に使ってください。</p>
      <label className="search no-print">
        <span className="sr-only">ポイントを検索</span>
        <input
          type="search"
          value={q}
          placeholder="キーワードで探す（例：報告、パスワード、バックアップ）"
          onChange={(e) => {
            setQ(e.target.value);
            replaceHash(href.keypoints(e.target.value));
          }}
        />
      </label>

      {principles.length > 0 && (
        <section aria-labelledby="kp-principles">
          <h2 id="kp-principles" className="gloss-cat">基本の心得 {PRINCIPLES.length}か条</h2>
          <ol className="kp-principles">
            {principles.map((p) => (
              <li key={p.text} className="panel">
                <strong>{p.text}</strong>
                <p className="muted small">{p.detail}</p>
                <p className="small kp-related">
                  関連：
                  {p.related.map((id, i) => (
                    <span key={id}>
                      {i > 0 && '、'}
                      <a href={href.scenario(id)} title={titles[id]}>{id}</a>
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <h2 className="gloss-cat">シナリオ別のポイント</h2>
      <div className="chips no-print" role="group" aria-label="テーマで絞り込む">
        <button type="button" className="chip" aria-pressed={theme === 'all'} onClick={() => setTheme('all')}>
          すべて（{matched.length}）
        </button>
        {themes.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={theme === t} onClick={() => setTheme(t)}>
            {t}：{THEME_LABEL[t]}（{matched.filter((s) => s.theme === t).length}）
          </button>
        ))}
      </div>
      {shownThemes.map((t) => (
        <section key={t} aria-labelledby={`kp-theme-${t}`}>
          <h3 id={`kp-theme-${t}`} className="kp-theme">
            テーマ{t}：{THEME_LABEL[t]}
          </h3>
          {matched
            .filter((s) => s.theme === t)
            .map((s) => (
              <article key={s.id} className="panel kp-card">
                <h4>
                  <a href={href.scenario(s.id)}>
                    <span className="muted">{s.id}</span> {s.title}
                  </a>
                  {done(s) && <span className="tag kp-done">✓ 修了</span>}
                </h4>
                <ul>
                  {s.keyPoints.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </article>
            ))}
        </section>
      ))}
      {matched.length === 0 && principles.length === 0 && <p>該当する内容はありません。</p>}
    </div>
  );
}
