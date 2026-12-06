import type { ReactNode } from 'react';

/**
 * docs/ のガイドをアプリ内で表示するための小さな Markdown 表示。
 * 対応：見出し・段落・箇条書き（入れ子）・番号付きリスト・表・太字・`コード`・URL。
 * HTML は解釈せず、すべて React の要素として組み立てる（文字列はそのまま表示）。
 */

/** 公開サイト自身への URL は、アプリ内のリンク（#/...）にする */
const SITE_URL = 'https://shotakawakubo.github.io/secure-diagram-sim/';

export function Markdown({ source }: { source: string }) {
  return <>{blocks(source.replace(/\r\n?/g, '\n').split('\n'), 'b')}</>;
}

const LIST_RE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const indentOf = (l: string) => l.length - l.trimStart().length;

function blocks(lines: string[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const k = `${key}-${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      // ページの h1 はアプリ側で出すので、# と ## はどちらも h2 にする
      const level = Math.max(2, h[1]!.length);
      const Tag = `h${level}` as 'h2';
      out.push(<Tag key={k}>{inline(h[2]!)}</Tag>);
      i++;
      continue;
    }
    if (line.trimStart().startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i]!.trimStart().startsWith('|')) rows.push(lines[i++]!);
      out.push(table(rows, k));
      continue;
    }
    const m = LIST_RE.exec(line);
    if (m) {
      const [list, next] = listBlock(lines, i, k);
      out.push(list);
      i = next;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,4}\s|\s*\|)/.test(lines[i]!) && !LIST_RE.exec(lines[i]!)) para.push(lines[i++]!.trim());
    out.push(<p key={k}>{inline(para.join(''))}</p>);
  }
  return out;
}

/** 同じ深さの項目を集めたリスト。項目の続き（字下げされた行）は中身として再帰的に読む */
function listBlock(lines: string[], start: number, key: string): [ReactNode, number] {
  const first = LIST_RE.exec(lines[start]!)!;
  const base = first[1]!.length;
  const ordered = /\d/.test(first[2]!);
  const items: ReactNode[] = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_RE.exec(lines[i]!);
    if (!m || m[1]!.length !== base || /\d/.test(m[2]!) !== ordered) break;
    const content = base + m[2]!.length + 1;
    const body = [m[3]!];
    i++;
    // 字下げされた行と、その間の空行は項目の続き
    while (i < lines.length) {
      const l = lines[i]!;
      if (l.trim() && indentOf(l) >= content) {
        body.push(l.slice(content));
        i++;
      } else if (!l.trim() && i + 1 < lines.length && lines[i + 1]!.trim() && indentOf(lines[i + 1]!) >= content) {
        body.push('');
        i++;
      } else break;
    }
    const k = `${key}-${items.length}`;
    // 中身が1行だけなら <p> で包まない
    items.push(<li key={k}>{body.length === 1 ? inline(body[0]!) : blocks(body, k)}</li>);
    // 項目どうしの間の空行は読み飛ばす
    if (i < lines.length && !lines[i]!.trim()) {
      const n = lines[i + 1];
      const nm = n ? LIST_RE.exec(n) : null;
      if (nm && nm[1]!.length === base) i++;
    }
  }
  return [ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>, i];
}

function table(rows: string[], key: string) {
  const cells = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const body = rows.filter((r) => !/^\s*\|?\s*:?-{3,}/.test(r));
  const [head, ...rest] = body.map(cells);
  return (
    <div className="md-table" key={key}>
      <table>
        <thead>
          <tr>{head?.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rest.map((r, n) => (
            <tr key={n}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 太字・`コード`・URL */
export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|(https?:\/\/[^\s）)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = out.length;
    if (m[1] !== undefined) out.push(<strong key={k}>{inline(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<code key={k}>{m[2]}</code>);
    else {
      const url = m[3]!;
      out.push(
        url.startsWith(SITE_URL) ? (
          <a key={k} href={url.slice(SITE_URL.length) || '#/'}>開く</a>
        ) : (
          <a key={k} href={url} target="_blank" rel="noreferrer">{url}</a>
        ),
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
