import { useEffect, useState } from 'react';
import { useLoad } from '../data/load';
import { NEWS_SOURCES, newsDate, pickTop, type NewsFile } from '../lib/news';

const SEEN_KEY = 'secure-diagram-sim:news-seen:v1';
const SOURCE_NAME = Object.fromEntries(NEWS_SOURCES.map((s) => [s.id, s.name]));
const FIRST = 5;

/** 開くたびに最新を読む（ブラウザのキャッシュは確認してから使う） */
async function loadNews(): Promise<NewsFile> {
  const r = await fetch(`${import.meta.env.BASE_URL}news.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<NewsFile>;
}

/** 前回見た時点で一番新しかった記事の日時。今回の最新を記録して、前回の値を返す */
function useLastSeen(latest: string | undefined): string | null {
  const [prev] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!latest || (prev && latest <= prev)) return;
    try {
      localStorage.setItem(SEEN_KEY, latest);
    } catch {
      /* 保存できなくても表示は続ける */
    }
  }, [latest, prev]);
  return prev;
}

export function NewsPanel() {
  const news = useLoad(loadNews, 'news');
  const [open, setOpen] = useState(false);
  const data = news.status === 'ready' ? news.data : null;
  const items = (data?.items ?? []).filter((i) => /^https:\/\//.test(i.link));
  const lastSeen = useLastSeen(items[0]?.date);

  if (news.status === 'loading') return null;
  if (!data || items.length === 0) {
    return (
      <section className="news panel" aria-labelledby="news-h">
        <h2 id="news-h">最近のセキュリティニュース</h2>
        <p className="muted small">いまはニュースを読み込めません。時間をおいて開き直してください。</p>
      </section>
    );
  }
  const shown = open ? items : pickTop(items, FIRST);
  const fresh = (date: string) => lastSeen !== null && date > lastSeen;

  return (
    <section className="news panel" aria-labelledby="news-h">
      <div className="news-head">
        <h2 id="news-h">最近のセキュリティニュース</h2>
        <span className="muted small">{new Date(data.updatedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 更新</span>
      </div>
      <ul className="news-list">
        {shown.map((i) => (
          <li key={i.link}>
            <span className="news-date">{newsDate(i.date)}</span>
            <span className="tag">{SOURCE_NAME[i.source] ?? i.source}</span>
            {fresh(i.date) && <span className="news-new">NEW</span>}
            <a href={i.link} target="_blank" rel="noreferrer">
              {i.title}
            </a>
          </li>
        ))}
      </ul>
      <div className="news-foot">
        {items.length > FIRST && (
          <button type="button" className="link-button" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? '閉じる' : `もっと見る（全${items.length}件）`}
          </button>
        )}
        <span className="muted small">
          出典：
          {data.sources.map((s, n) => (
            <span key={s.id}>
              {n > 0 && '・'}
              <a href={s.siteUrl} target="_blank" rel="noreferrer">{s.name}</a>
            </span>
          ))}
          （タイトルとリンクを自動で集めています。記事は各サイトで読めます）
        </span>
      </div>
    </section>
  );
}
