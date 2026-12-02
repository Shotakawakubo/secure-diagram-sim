import { useState } from 'react';
import { loadGlossary, useLoad } from '../data/load';
import { href, replaceHash } from '../lib/router';
import { ModeToggle } from '../components/Parts';
import { Status } from './Status';

/** F-10：用語集。略語・正式名称・初学者向け説明・深掘り説明を検索できる */
export function GlossaryPage({ q: initial }: { q: string }) {
  const g = useLoad(loadGlossary, 'glossary');
  const [q, setQ] = useState(initial);
  if (g.status !== 'ready') return <Status state={g} />;

  const norm = (s: string) => s.toLowerCase().normalize('NFKC');
  const needle = norm(q.trim());
  const entries = [...g.data.entries]
    .sort((a, b) => a.term.localeCompare(b.term, 'ja'))
    .filter((e) => !needle || [e.term, e.fullName, e.beginner, e.deep, ...(e.aliases ?? [])].some((s) => norm(s).includes(needle)));

  return (
    <div className="glossary">
      <a href={href.home()} className="back-link">← シナリオ一覧</a>
      <div className="player-head">
        <h1>用語集</h1>
        <ModeToggle />
      </div>
      <label className="search">
        <span className="sr-only">用語を検索</span>
        <input
          type="search"
          value={q}
          placeholder="用語を検索（例：VPN、多要素認証）"
          onChange={(e) => {
            setQ(e.target.value);
            replaceHash(href.glossary(e.target.value));
          }}
        />
      </label>
      <p className="muted small" aria-live="polite">{entries.length} 語</p>
      <dl className="gloss-list">
        {entries.map((e) => (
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
      {entries.length === 0 && <p>該当する用語はありません。</p>}
    </div>
  );
}
