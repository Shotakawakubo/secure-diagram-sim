import { useState } from 'react';
import { loadGlossary, useLoad } from '../data/load';
import { href, replaceHash } from '../lib/router';
import { ModeToggle } from '../components/Parts';
import type { GlossaryCategory } from '../types/scenario';
import { Status } from './Status';

/** 表示順もこの順にする */
const GLOSSARY_CATEGORY_LABEL: Record<GlossaryCategory, string> = {
  attack: '攻撃・脅威',
  auth: '認証・権限',
  network: 'ネットワーク',
  defense: '防御・監視',
  crypto: '暗号・証明書',
  mailweb: 'Web・メール・DNS',
  cloud: 'クラウド・端末',
  ops: '運用・インシデント対応',
};
const CATEGORIES = Object.keys(GLOSSARY_CATEGORY_LABEL) as GlossaryCategory[];

/** F-10：用語集。略語・正式名称・初学者向け説明・深掘り説明を検索でき、分類で絞り込める */
export function GlossaryPage({ q: initial }: { q: string }) {
  const g = useLoad(loadGlossary, 'glossary');
  const [q, setQ] = useState(initial);
  const [cat, setCat] = useState<GlossaryCategory | 'all'>('all');
  if (g.status !== 'ready') return <Status state={g} />;

  const norm = (s: string) => s.toLowerCase().normalize('NFKC');
  const needle = norm(q.trim());
  const matched = [...g.data.entries]
    .sort((a, b) => a.term.localeCompare(b.term, 'ja'))
    .filter((e) => !needle || [e.term, e.fullName, e.beginner, e.deep, ...(e.aliases ?? [])].some((s) => norm(s).includes(needle)));
  const count = (c: GlossaryCategory) => matched.filter((e) => e.category === c).length;
  const shown = CATEGORIES.filter((c) => cat === 'all' || c === cat).filter((c) => count(c) > 0);
  const total = shown.reduce((n, c) => n + count(c), 0);

  return (
    <div className="glossary">
      <a href={href.home()} className="back-link">← シナリオ一覧</a>
      <div className="player-head">
        <h1>用語集</h1>
        <ModeToggle />
      </div>
      <p className="muted">セキュリティの基本用語 {g.data.entries.length} 語を、初学者向けと深掘りの2段階で解説します。</p>
      <label className="search">
        <span className="sr-only">用語を検索</span>
        <input
          type="search"
          value={q}
          placeholder="用語を検索（例：VPN、多要素認証、ランサムウェア）"
          onChange={(e) => {
            setQ(e.target.value);
            replaceHash(href.glossary(e.target.value));
          }}
        />
      </label>
      <div className="chips" role="group" aria-label="分類で絞り込む">
        <button type="button" className="chip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
          すべて（{matched.length}）
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {GLOSSARY_CATEGORY_LABEL[c]}（{count(c)}）
          </button>
        ))}
      </div>
      <p className="muted small" aria-live="polite">{total} 語</p>
      {shown.map((c) => (
        <section key={c} aria-labelledby={`cat-${c}`}>
          <h2 id={`cat-${c}`} className="gloss-cat">{GLOSSARY_CATEGORY_LABEL[c]}</h2>
          <dl className="gloss-list">
            {matched
              .filter((e) => e.category === c)
              .map((e) => (
                <div key={e.term} className="panel" id={`term-${e.term}`}>
                  <dt>
                    <span className="gloss-term">{e.term}</span>
                    <span className="muted small full-name">{e.fullName}</span>
                    {e.aliases && e.aliases.length > 0 && <span className="muted small">（別表記：{e.aliases.join('、')}）</span>}
                  </dt>
                  <dd>
                    <span className="tag">初学者</span> {e.beginner}
                  </dd>
                  <dd>
                    <span className="tag">深掘り</span> {e.deep}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
      {total === 0 && <p>該当する用語はありません。</p>}
    </div>
  );
}
