/**
 * 用語集の照合（F-10）。本文中の用語を長い表記から優先して見つけ、初出だけをリンクにする。
 */
import type { GlossaryEntry } from '../types/scenario';

export type Segment = { text: string } | { text: string; entry: GlossaryEntry };

interface Matcher {
  surface: string;
  entry: GlossaryEntry;
  ascii: boolean;
}

const isAsciiWord = (ch: string | undefined) => !!ch && /[A-Za-z0-9]/.test(ch);

export function buildMatchers(entries: GlossaryEntry[]): Matcher[] {
  const ms: Matcher[] = [];
  for (const e of entries) {
    for (const s of [e.term, ...(e.aliases ?? [])]) ms.push({ surface: s, entry: e, ascii: /^[A-Za-z0-9 .-]+$/.test(s) });
  }
  return ms.sort((a, b) => b.surface.length - a.surface.length);
}

/**
 * text を用語とそれ以外に分割する。
 * linked に含まれる用語（term）は既にリンク済みとして扱い、リンクにしない（初出のみ）。見つけた用語は linked に追加される。
 */
export function segmentText(text: string, matchers: Matcher[], linked: Set<string>): Segment[] {
  const out: Segment[] = [];
  let buf = '';
  let i = 0;
  while (i < text.length) {
    let hit: Matcher | undefined;
    for (const m of matchers) {
      if (!text.startsWith(m.surface, i)) continue;
      // 英字の用語は単語の途中では照合しない（例：「AD」を「ADMIN」の中で拾わない）
      if (m.ascii && (isAsciiWord(text[i - 1]) || isAsciiWord(text[i + m.surface.length]))) continue;
      hit = m;
      break;
    }
    if (!hit) {
      buf += text[i];
      i += 1;
      continue;
    }
    const surface = text.slice(i, i + hit.surface.length);
    if (linked.has(hit.entry.term)) {
      buf += surface;
    } else {
      if (buf) out.push({ text: buf });
      buf = '';
      out.push({ text: surface, entry: hit.entry });
      linked.add(hit.entry.term);
    }
    i += hit.surface.length;
  }
  if (buf) out.push({ text: buf });
  return out;
}
