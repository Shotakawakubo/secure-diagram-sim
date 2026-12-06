import { render } from '@testing-library/react';
import guide from '../../docs/scenario-editor-guide.md?raw';
import { Markdown } from './markdown';

describe('Markdown（ガイド表示）', () => {
  it('見出し・入れ子のリスト・リスト内の表・太字・コードを組み立てる', () => {
    const src = '# 大見出し\n\n本文 **強調** と `code`\n\n1. **一つめ**\n   - 子A\n   - 子B\n2. 二つめ\n\n   | 列1 | 列2 |\n   | --- | --- |\n   | a | b |\n\n3. 三つめ\n';
    const { container } = render(<Markdown source={src} />);
    expect(container.querySelector('h2')?.textContent).toBe('大見出し');
    expect(container.querySelector('p strong')?.textContent).toBe('強調');
    expect(container.querySelector('p code')?.textContent).toBe('code');
    const ol = container.querySelector('ol')!;
    expect(ol.children).toHaveLength(3);
    expect(ol.children[0]!.querySelectorAll('ul > li')).toHaveLength(2);
    expect(ol.children[1]!.querySelector('td')?.textContent).toBe('a');
  });

  it('公開サイトの URL はアプリ内リンクに、ほかの URL は新しいタブで開く', () => {
    const { container } = render(<Markdown source={'https://shotakawakubo.github.io/secure-diagram-sim/#/editor と https://example.com/x'} />);
    const [a, b] = Array.from(container.querySelectorAll('a'));
    expect(a!.getAttribute('href')).toBe('#/editor');
    expect(a!.getAttribute('target')).toBeNull();
    expect(b!.getAttribute('href')).toBe('https://example.com/x');
    expect(b!.getAttribute('target')).toBe('_blank');
  });

  it('HTML は解釈せず文字として出す', () => {
    const { container } = render(<Markdown source={'<img src=x onerror=alert(1)>'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img');
  });

  it('作成ガイド本体：表と手順がそろって表示される', () => {
    const { container } = render(<Markdown source={guide} />);
    expect(container.querySelectorAll('.md-table tbody tr')).toHaveLength(6);
    expect(container.querySelectorAll('h2').length).toBeGreaterThanOrEqual(3);
    expect(container.textContent).not.toContain('**');
    expect(container.textContent).not.toContain('|');
  });
});
