import { mergeNews, newsDate, parseFeed, pickTop, type NewsItem } from './news';

const RDF = `<?xml version="1.0"?><rdf:RDF>
<item rdf:about="https://example.jp/a"><title>注意喚起：A &amp; B の脆弱性</title><link>https://example.jp/a</link><dc:date>2026-12-11T14:23+09:00</dc:date></item>
<item rdf:about="https://example.jp/b"><title>お知らせ：2027年度 機材の入札のご案内</title><link>https://example.jp/b</link><dc:date>2026-12-11T09:32+09:00</dc:date></item>
<item rdf:about="http://example.jp/c"><title>http のリンク</title><link>http://example.jp/c</link><dc:date>2026-12-10T00:00:00+09:00</dc:date></item>
<item rdf:about="https://example.jp/d"><title>日付なし</title><link>https://example.jp/d</link></item>
</rdf:RDF>`;
const RSS2 = `<rss><channel><title>サイト名</title>
<item><title><![CDATA[ランサムウェア被害を公表 <b>続報</b>]]></title><link>https://news.example.com/1</link><pubDate>Thu, 10 Dec 2026 23:50:17 +0000</pubDate><description>本文</description></item>
</channel></rss>`;

describe('ニュース', () => {
  it('RSS 1.0（RDF）：タイトル・リンク・日付を取り、入札・http・日付なしは除く', () => {
    expect(parseFeed(RDF, 'x')).toEqual([{ title: '注意喚起：A & B の脆弱性', link: 'https://example.jp/a', date: '2026-12-11T05:23:00.000Z', source: 'x' }]);
  });

  it('RSS 2.0：CDATA とタグを外し、チャンネル名は拾わない', () => {
    const [i, ...rest] = parseFeed(RSS2, 'y');
    expect(rest).toHaveLength(0);
    expect(i).toMatchObject({ title: 'ランサムウェア被害を公表 続報', link: 'https://news.example.com/1', date: '2026-12-10T23:50:17.000Z' });
  });

  it('新しい順・重複なし・古いものと未来の日付は除き、提供元ごとの上限を守る（重複で飛ばした分は数えない）', () => {
    const now = new Date('2026-12-13T00:00:00Z');
    const mk = (link: string, date: string, source = 'a'): NewsItem => ({ title: link, link, date, source });
    const a = [mk('1', '2026-12-01T00:00:00Z'), mk('2', '2026-12-12T00:00:00Z'), mk('old', '2026-09-01T00:00:00Z'), mk('future', '2027-01-10T00:00:00Z')];
    const b = [mk('2', '2026-12-12T00:00:00Z', 'b'), mk('3', '2026-12-05T00:00:00Z', 'b'), mk('4', '2026-12-04T00:00:00Z', 'b')];
    expect(mergeNews([a, b], now, { perSource: 2 }).map((i) => i.link)).toEqual(['2', '3', '4', '1']);
  });

  it('表示日付は日本時間', () => {
    expect(newsDate('2026-12-10T23:50:17.000Z')).toBe('12/11');
  });

  it('最初の数件には、提供元ごとの最新を必ず入れる', () => {
    const mk = (link: string, source: string): NewsItem => ({ title: link, link, date: '2026-12-01T00:00:00Z', source });
    const items = [mk('n1', 'news'), mk('n2', 'news'), mk('n3', 'news'), mk('n4', 'news'), mk('j1', 'jpcert'), mk('i1', 'ipa'), mk('n5', 'news')];
    expect(pickTop(items, 5).map((i) => i.link)).toEqual(['n1', 'n2', 'n3', 'j1', 'i1']);
    expect(pickTop(items, 2).map((i) => i.link)).toEqual(['n1', 'j1']);
  });
});
