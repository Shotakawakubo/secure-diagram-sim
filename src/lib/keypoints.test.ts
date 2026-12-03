import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRINCIPLES } from '../pages/KeyPointsPage';

describe('要点まとめ', () => {
  it('基本の心得の関連シナリオが、すべて実在する', () => {
    const index = JSON.parse(readFileSync(resolve(__dirname, '../../public/scenarios/index.json'), 'utf-8')) as { scenarios: { id: string }[] };
    const ids = new Set(index.scenarios.map((s) => s.id));
    for (const p of PRINCIPLES) {
      expect(p.related.length).toBeGreaterThan(0);
      for (const id of p.related) expect(ids.has(id), `${id}（${p.text}）`).toBe(true);
    }
  });
});
