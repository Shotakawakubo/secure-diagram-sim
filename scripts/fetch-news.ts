/**
 * 公開されているセキュリティ情報の RSS から、最近のニュースの一覧（public/news.json）を作る。
 * CI でビルドの前に実行する（3時間ごとの定期実行でも更新される）。
 *   npm run news
 * 取得に失敗した提供元は、公開中の news.json に載っている分を引き継ぐ。ビルドは止めない。
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEWS_SOURCES, mergeNews, parseFeed, type NewsFile, type NewsItem } from '../src/lib/news.ts';
import { SITE_URL } from '../src/config.ts';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../public/news.json');
const UA = 'secure-diagram-sim-news/1.0 (+RSS reader)';

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function previous(): Promise<NewsItem[]> {
  try {
    const prev = JSON.parse(await get(`${SITE_URL}news.json`)) as NewsFile;
    return Array.isArray(prev.items) ? prev.items : [];
  } catch {
    return [];
  }
}

const now = new Date();
let prevItems: NewsItem[] | null = null;
const sources: NewsFile['sources'] = [];
const lists: NewsItem[][] = [];

for (const s of NEWS_SOURCES) {
  try {
    const items = parseFeed(await get(s.feedUrl), s.id);
    if (items.length === 0) throw new Error('記事が見つかりません');
    lists.push(items);
    sources.push({ id: s.id, name: s.name, siteUrl: s.siteUrl, ok: true });
    console.log(`✓ ${s.name}：${items.length} 件`);
  } catch (e) {
    prevItems ??= await previous();
    lists.push(prevItems.filter((i) => i.source === s.id));
    sources.push({ id: s.id, name: s.name, siteUrl: s.siteUrl, ok: false });
    console.warn(`⚠ ${s.name}：取得できませんでした（${e instanceof Error ? e.message : String(e)}）。前回の分を使います`);
  }
}

const file: NewsFile = { updatedAt: now.toISOString(), sources, items: mergeNews(lists, now) };
writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
console.log(`news.json：${file.items.length} 件`);
