/**
 * 最近のセキュリティニュース。
 * CI（scripts/fetch-news.ts）が公開されている RSS からタイトル・リンク・日付だけを集めて public/news.json を作り、
 * アプリはそれを表示する。記事の本文は保存しない（各サイトへリンクする）。
 */

export type NewsSource = { id: string; name: string; feedUrl: string; siteUrl: string };
export type NewsItem = { title: string; link: string; date: string; source: string };
export type NewsFile = { updatedAt: string; sources: { id: string; name: string; siteUrl: string; ok: boolean }[]; items: NewsItem[] };

export const NEWS_SOURCES: NewsSource[] = [
  { id: 'ipa', name: 'IPA', feedUrl: 'https://www.ipa.go.jp/security/alert-rss.rdf', siteUrl: 'https://www.ipa.go.jp/security/security-alert/' },
  { id: 'jpcert', name: 'JPCERT/CC', feedUrl: 'https://www.jpcert.or.jp/rss/jpcert-all.rdf', siteUrl: 'https://www.jpcert.or.jp/' },
  { id: 'securitynext', name: 'Security NEXT', feedUrl: 'https://www.security-next.com/feed', siteUrl: 'https://www.security-next.com/' },
];

/** セキュリティと関係のないお知らせ（入札・採用など）は載せない */
const NOISE = /入札|調達|採用情報|職員募集|求人|契約の業者/;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? decode(m[1]!) : undefined;
}

/** RSS 1.0（RDF）と RSS 2.0 の item から、タイトル・リンク・日付を取り出す */
export function parseFeed(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const block = m[0];
    const title = tag(block, 'title');
    const link = tag(block, 'link') ?? /rdf:about="([^"]+)"/.exec(block)?.[1];
    const rawDate = tag(block, 'dc:date') ?? tag(block, 'pubDate');
    const time = rawDate ? Date.parse(rawDate) : NaN;
    if (!title || !link || !/^https:\/\//.test(link) || Number.isNaN(time) || NOISE.test(title)) continue;
    items.push({ title: title.slice(0, 200), link, date: new Date(time).toISOString(), source });
  }
  return items;
}

/** 新しい順に並べ、同じリンクは1つにし、古すぎるもの・多すぎる分を落とす */
export function mergeNews(lists: NewsItem[][], now: Date, { maxAgeDays = 45, perSource = 15, total = 40 } = {}): NewsItem[] {
  const limit = now.getTime() - maxAgeDays * 86400_000;
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const list of lists) {
    const fresh = list
      .filter((i) => Date.parse(i.date) >= limit && Date.parse(i.date) <= now.getTime() + 86400_000)
      .sort((a, b) => b.date.localeCompare(a.date));
    let n = 0;
    for (const i of fresh) {
      if (seen.has(i.link) || n >= perSource) continue;
      seen.add(i.link);
      out.push(i);
      n++;
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, total);
}

/** 表示用の日付（日本時間の M/D） */
export function newsDate(iso: string): string {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 最初に見せる数件：提供元ごとの最新を必ず入れ、残りを新しい順で埋める（並びは新しい順） */
export function pickTop(items: NewsItem[], n: number): NewsItem[] {
  const picked = new Set<NewsItem>();
  for (const src of new Set(items.map((i) => i.source))) {
    if (picked.size >= n) break;
    picked.add(items.find((i) => i.source === src)!);
  }
  for (const i of items) {
    if (picked.size >= n) break;
    picked.add(i);
  }
  return items.filter((i) => picked.has(i));
}
