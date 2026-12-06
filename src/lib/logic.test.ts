import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LearningRecord, Quiz, Scenario } from '../types/scenario';
import { STORAGE_KEY } from '../types/scenario';
import { availableCountermeasures, deriveDiagramState } from './playback';
import { gradeQuiz } from './quiz';
import { createRecordStore, emptyRecord, parseRecord } from './storage';
import { parseHash, href } from './router';
import { reducer } from '../state/AppState';

const load = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/scenarios', f), 'utf8')) as Scenario;
const a01 = load('A-01-vpn-weak-auth.json');
const b01 = load('B-01-dmz-web-to-db.json');
const idx = (s: Scenario, id: string) => s.steps.findIndex((st) => st.id === id);

describe('表示状態の導出（F-04〜F-06）', () => {
  it('説明ステップは指定ノード・エッジだけを注目表示にする', () => {
    const st = deriveDiagramState(a01, idx(a01, 's-normal-path'), []);
    expect(st.edges['e-user-vpn']!.visual).toBe('focus');
    expect(st.edges['e-vpn-file']!.visual).toBe('focus');
    expect(st.edges['e-attacker-vpn']!.visual).toBe('normal');
    expect(st.nodes['n-file']!.focus).toBe(true);
    expect(st.nodes['n-attacker']!.focus).toBe(false);
  });

  it('攻撃ステップは指定エッジだけを順番付きで攻撃表示にする', () => {
    const st = deriveDiagramState(a01, idx(a01, 's-attack-login'), []);
    expect(st.edges['e-attacker-vpn']).toEqual({ visual: 'attack', attackOrder: 1 });
    expect(st.edges['e-vpn-auth']).toEqual({ visual: 'attack', attackOrder: 2 });
    expect(st.edges['e-vpn-file']!.visual).toBe('normal');
    expect(st.edges['e-user-vpn']!.visual).toBe('normal');
    expect(st.nodes['n-auth']!.attacked).toBe(true);
  });

  it('対策ステップ以前は、選択中の対策を効かせない', () => {
    const st = deriveDiagramState(a01, idx(a01, 's-attack-login'), ['cm-mfa']);
    expect(st.edges['e-attacker-vpn']!.visual).toBe('attack');
    expect(availableCountermeasures(a01, idx(a01, 's-attack-login'))).toEqual([]);
  });

  it('対策ステップでは全攻撃経路を重ね、対策を選ぶと遮断表示になり、外すと元に戻る', () => {
    const i = idx(a01, 's-countermeasure');
    const before = deriveDiagramState(a01, i, []);
    expect(before.edges['e-attacker-vpn']!.visual).toBe('attack');
    expect(before.edges['e-vpn-file']!.visual).toBe('attack');

    const after = deriveDiagramState(a01, i, ['cm-mfa']);
    expect(after.edges['e-attacker-vpn']!.visual).toBe('blocked');
    // 断ち切った攻撃の後続エッジは攻撃表示から外れる
    expect(after.edges['e-vpn-file']!.visual).toBe('normal');
    expect(after.nodes['n-vpn']!.protected).toBe(true);
    expect(after.nodes['n-file']!.attacked).toBe(false);

    expect(deriveDiagramState(a01, i, [])).toEqual(before);
  });

  it('対策を一部だけ選ぶと、断ち切れていない攻撃経路は残る（多層防御）', () => {
    const st = deriveDiagramState(b01, idx(b01, 's-countermeasure'), ['cm-waf']);
    expect(st.edges['e-attacker-web']!.visual).toBe('blocked');
    expect(st.edges['e-web-db']!.visual).toBe('attack');
    expect(st.edges['e-web-file']!.visual).toBe('attack');
    const all = deriveDiagramState(b01, idx(b01, 's-countermeasure'), ['cm-waf', 'cm-3tier', 'cm-fw-min']);
    expect(all.edges['e-web-db']!.visual).toBe('blocked');
    expect(all.edges['e-web-file']!.visual).toBe('blocked');
  });
});

describe('ミニ問題の採点（F-08）', () => {
  const quiz = (id: string) => a01.quizzes.find((q) => q.id === id) as Quiz;
  it('単一選択', () => {
    expect(gradeQuiz(quiz('q-reason'), ['c-leak'])).toBe(true);
    expect(gradeQuiz(quiz('q-reason'), ['c-patch'])).toBe(false);
  });
  it('複数選択は過不足なく一致したときだけ正解', () => {
    expect(gradeQuiz(quiz('q-residual'), ['r-insider', 'r-malware'])).toBe(true);
    expect(gradeQuiz(quiz('q-residual'), ['r-malware'])).toBe(false);
    expect(gradeQuiz(quiz('q-residual'), ['r-malware', 'r-insider', 'r-phish'])).toBe(false);
  });
  it('順序並べ替え', () => {
    expect(gradeQuiz(quiz('q-order'), ['o-leak', 'o-vpn', 'o-auth', 'o-file'])).toBe(true);
    expect(gradeQuiz(quiz('q-order'), ['o-vpn', 'o-leak', 'o-auth', 'o-file'])).toBe(false);
  });
  it('ノード選択', () => {
    expect(gradeQuiz(quiz('q-asset'), ['n-file'])).toBe(true);
    expect(gradeQuiz(quiz('q-asset'), ['n-file', 'n-vpn'])).toBe(false);
    expect(gradeQuiz(quiz('q-asset'), [])).toBe(false);
  });
});

describe('学習記録（F-09）', () => {
  const memStorage = (): Storage => {
    const m = new Map<string, string>();
    return {
      get length() {
        return m.size;
      },
      clear: () => m.clear(),
      getItem: (k) => m.get(k) ?? null,
      key: (i) => [...m.keys()][i] ?? null,
      removeItem: (k) => void m.delete(k),
      setItem: (k, v) => void m.set(k, String(v)),
    };
  };

  it('キー secure-diagram-sim:v1 に保存・復元する', () => {
    const s = memStorage();
    const store = createRecordStore(s);
    const r: LearningRecord = { ...emptyRecord(), explainMode: 'deep' };
    store.save(r);
    expect(s.getItem(STORAGE_KEY)).not.toBeNull();
    expect(createRecordStore(s).load().explainMode).toBe('deep');
  });

  it('LocalStorage が使えない環境ではメモリ保持（persistent=false）', () => {
    const broken = { ...memStorage(), setItem: () => { throw new Error('denied'); } } as Storage;
    const store = createRecordStore(broken);
    expect(store.persistent).toBe(false);
    store.save({ ...emptyRecord(), reduceMotion: true });
    expect(store.load().reduceMotion).toBe(true);
    expect(createRecordStore(null).persistent).toBe(false);
  });

  it('壊れたデータや旧バージョンは既定値に戻す', () => {
    expect(parseRecord('{not json')).toEqual(emptyRecord());
    expect(parseRecord(JSON.stringify({ version: 2 }))).toEqual(emptyRecord());
    const r = parseRecord(JSON.stringify({ version: 1, explainMode: 'x', progress: { 'A-01': { completedStepIds: ['s1', 3] } } }));
    expect(r.explainMode).toBe('beginner');
    expect(r.progress['A-01']!.completedStepIds).toEqual(['s1']);
  });

  it('reducer：完了ステップは重複しない、正誤は最新で上書き、削除で進捗だけ消える', () => {
    let r: LearningRecord = { ...emptyRecord(), explainMode: 'deep' };
    r = reducer(r, { type: 'completeStep', scenarioId: 'A-01', stepId: 's1' });
    const same = reducer(r, { type: 'completeStep', scenarioId: 'A-01', stepId: 's1' });
    expect(same).toBe(r);
    r = reducer(r, { type: 'quizResult', scenarioId: 'A-01', quizId: 'q1', correct: false, at: 't1' });
    r = reducer(r, { type: 'quizResult', scenarioId: 'A-01', quizId: 'q1', correct: true, at: 't2' });
    expect(r.progress['A-01']!.quizResults['q1']).toEqual({ correct: true, answeredAt: 't2' });
    r = reducer(r, { type: 'resetProgress' });
    expect(r.progress).toEqual({});
    expect(r.explainMode).toBe('deep');
  });
});

describe('ルーティング', () => {
  it('ハッシュを解釈する', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/scenario/A-01')).toEqual({ name: 'scenario', id: 'A-01', step: 0, presenter: false });
    expect(parseHash('#/scenario/A-01?step=3')).toEqual({ name: 'scenario', id: 'A-01', step: 2, presenter: false });
    expect(parseHash('#/scenario/A-01?step=abc')).toEqual({ name: 'scenario', id: 'A-01', step: 0, presenter: false });
    expect(parseHash('#/scenario/A-01/result')).toEqual({ name: 'result', id: 'A-01' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
    expect(parseHash('#/keypoints')).toEqual({ name: 'keypoints', q: '' });
    expect(parseHash('#/editor')).toEqual({ name: 'editor', from: '' });
    expect(parseHash(href.guide())).toEqual({ name: 'guide' });
    expect(parseHash(href.editor('A-01'))).toEqual({ name: 'editor', from: 'A-01' });
    expect(parseHash(href.keypoints('報告'))).toEqual({ name: 'keypoints', q: '報告' });
    expect(parseHash('#/unknown')).toEqual({ name: 'home' });
  });
  it('href と parseHash が往復する', () => {
    expect(parseHash(href.scenario('B-01', 4))).toEqual({ name: 'scenario', id: 'B-01', step: 4, presenter: false });
    expect(parseHash(href.scenario('B-01', 0, true))).toEqual({ name: 'scenario', id: 'B-01', step: 0, presenter: true });
    expect(parseHash(href.glossary('VPN'))).toEqual({ name: 'glossary', q: 'VPN' });
    expect(parseHash(href.result('B-01'))).toEqual({ name: 'result', id: 'B-01' });
  });
});
