import guide from '../../docs/scenario-editor-guide.md?raw';
import { href } from '../lib/router';
import { Markdown } from '../lib/markdown';

/** 先頭の「# 見出し」はページのタイトルとして使い、本文からは外す */
const [, title = 'シナリオの作り方', body = guide] = /^#\s+(.*)\n([\s\S]*)$/.exec(guide.replace(/\r\n?/g, '\n')) ?? [];

/** シナリオ作成のガイド（docs/scenario-editor-guide.md をそのまま表示） */
export function GuidePage() {
  return (
    <article className="guide-page">
      <a href={href.editor()} className="back-link">← シナリオを作る</a>
      <h1>{title}</h1>
      <Markdown source={body} />
      <p className="guide-cta">
        <a href={href.editor()} className="button primary">シナリオを作り始める →</a>
      </p>
    </article>
  );
}
