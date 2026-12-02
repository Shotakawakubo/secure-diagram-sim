import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Glossary } from '../types/scenario';
import { buildMatchers, segmentText } from './glossary';
import { emptyRecord, exportFileName, importRecord } from './storage';

const glossary = JSON.parse(readFileSync(resolve(process.cwd(), 'public/glossary.json'), 'utf8')) as Glossary;
const matchers = buildMatchers(glossary.entries);
const linkedTerms = (text: string, linked = new Set<string>()) =>
  segmentText(text, matchers, linked).flatMap((s) => ('entry' in s ? [`${s.text}→${s.entry.term}`] : []));

describe('用語集の照合（F-10）', () => {
  it('本文中の用語を見つけてリンクにする', () => {
    expect(linkedTerms('攻撃者 → VPN装置 → ファイルサーバー')).toEqual(['VPN→VPN']);
  });

  it('初出だけをリンクにする（同じ解説内で2回目以降はリンクしない）', () => {
    const linked = new Set<string>();
    expect(linkedTerms('VPNとVPN', linked)).toEqual(['VPN→VPN']);
    expect(linkedTerms('次の段落のVPN', linked)).toEqual([]);
  });

  it('長い表記を優先する（APIキー を API より先に照合）', () => {
    expect(linkedTerms('APIキーが漏れる')).toEqual(['APIキー→APIキー']);
  });

  it('別表記でも同じ用語として扱う', () => {
    expect(linkedTerms('多要素認証（MFA）を入れる')).toEqual(['多要素認証→MFA']);
  });

  it('英字の用語は単語の途中では照合しない', () => {
    expect(linkedTerms('ADMINやLOADは用語ではない')).toEqual([]);
    expect(linkedTerms('AD（認証基盤）')).toEqual(['AD→AD']);
  });

  it('分割しても元の文字列が復元できる', () => {
    const text = 'WAFは入口の対策。DMZのサーバーからDBへの直結をやめる。';
    expect(segmentText(text, matchers, new Set()).map((s) => s.text).join('')).toBe(text);
  });
});

describe('学習記録のエクスポート/インポート（F-12）', () => {
  it('エクスポートした内容をそのままインポートできる', () => {
    const r = { ...emptyRecord(), explainMode: 'deep' as const, progress: { 'A-01': { completedStepIds: ['s1'], quizResults: {}, lastVisitedAt: '2026-12-01T00:00:00.000Z' } } };
    expect(importRecord(JSON.stringify(r))).toEqual(r);
  });

  it('学習記録でないファイルは読み込まない', () => {
    expect(importRecord('not json')).toBeNull();
    expect(importRecord('null')).toBeNull();
    expect(importRecord(JSON.stringify({ version: 2, progress: {} }))).toBeNull();
    expect(importRecord(JSON.stringify({ version: 1, progress: [] }))).toBeNull();
    expect(importRecord(JSON.stringify({ schemaVersion: 1, scenarios: [] }))).toBeNull();
  });

  it('ファイル名に日付を入れる', () => {
    expect(exportFileName(new Date(2026, 11, 2))).toBe('secure-diagram-sim-record-20261202.json');
  });
});
