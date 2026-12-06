import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Ajv } from 'ajv';
import type { Scenario, ScenarioIndex } from '../types/scenario';
import {
  addCountermeasure,
  addEdge,
  addNode,
  addQuiz,
  addStep,
  checkDraft,
  finalize,
  moveNode,
  newScenario,
  nextScenarioId,
  parseScenarioJson,
  removeEdge,
  removeNode,
  removeQuiz,
  removeStep,
  sortStepsByLevel,
  toJson,
  updateCountermeasure,
  updateNode,
  updateQuiz,
  updateStep,
  withKind,
  withQuizType,
} from './editor';
import { scramble } from '../editor/QuizzesTab';

const dir = resolve(process.cwd(), 'public/scenarios');
const index = JSON.parse(readFileSync(resolve(dir, 'index.json'), 'utf8')) as ScenarioIndex;
const load = (file: string) => JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as Scenario;

const ex = (t: string) => ({ conclusion: `${t}の結論`, mechanism: `${t}の仕組み`, caution: `${t}の注意` });
const me = (t: string) => ({ beginner: ex(t), deep: ex(t) });
const mt = (t: string) => ({ beginner: t, deep: t });

/** 作成画面の操作と同じ関数だけで、最小のシナリオを組み立てる */
function buildMinimal(): Scenario {
  let s = newScenario('A-90', 'A');
  s = { ...s, title: 'テスト', summary: '概要', keyPoints: ['要点'] };
  let r = addNode(s, 'attacker');
  const atk = r.id;
  s = updateNode(r.scenario, atk, (n) => ({ ...n, role: mt('攻撃者') }));
  r = addNode(s, 'server');
  const srv = r.id;
  s = updateNode(r.scenario, srv, (n) => ({ ...n, isAsset: true, role: mt('サーバー') }));
  r = addEdge(s, atk, srv);
  const edge = r.id;
  s = { ...r.scenario, diagram: { ...r.scenario.diagram, edges: r.scenario.diagram.edges.map((e) => ({ ...e, protocol: 'HTTPS' })) } };
  r = addStep(s, 'attack', 1);
  const attack = r.id;
  s = updateStep(r.scenario, attack, (st) => ({ ...st, title: '攻撃', explanation: me('攻撃'), highlight: { nodeIds: [atk, srv], edgeIds: [edge] } }));
  r = addStep(s, 'countermeasure', 2);
  const cmStep = r.id;
  s = updateStep(r.scenario, cmStep, (st) => ({ ...st, title: '対策', explanation: me('対策') }));
  r = addCountermeasure(s);
  const cm = r.id;
  s = updateCountermeasure(r.scenario, cm, (c) => ({
    ...c,
    name: '対策A',
    summary: mt('要点'),
    businessImpact: mt('影響'),
    residualRisk: mt('残る'),
    blocksEdgeIds: [edge],
    mitigatesStepIds: [attack],
    targetNodeIds: [srv],
  }));
  r = addQuiz(s, 2);
  const quiz = r.id;
  s = updateQuiz(r.scenario, quiz, (q) =>
    q.type === 'single' ? { ...q, question: '問い', explanation: me('問題'), choices: q.choices.map((c, i) => ({ ...c, text: `選択肢${i}` })), answerId: q.choices[0]!.id } : q,
  );
  r = addStep(s, 'quiz', 2);
  s = updateStep(r.scenario, r.id, (st) => (st.kind === 'quiz' ? { ...st, title: '確認', explanation: me('確認'), quizId: quiz } : st));
  return s;
}

describe('シナリオ作成画面の処理', () => {
  it('公開中の全シナリオを読み込んで書き出しても、中身が変わらない（作成画面で直しても壊れない）', () => {
    for (const e of index.scenarios) {
      const s = load(e.file);
      expect(JSON.parse(toJson(s)), e.id).toEqual(s);
      const errors = checkDraft({ scenario: s, fileName: e.file }, { existingIds: [e.id], editingId: e.id }).filter((i) => i.severity === 'error');
      expect(errors, e.id).toEqual([]);
    }
  });

  it('画面の操作だけで組み立てたシナリオが、チェックをエラーなしで通る', () => {
    const s = buildMinimal();
    const issues = checkDraft({ scenario: s, fileName: 'A-90.json' });
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(finalize(s).levels).toEqual([1, 2]);
  });

  it('作成画面で作ったファイルは、CIと同じ形式チェック（JSONスキーマ）を通る', () => {
    const schema = JSON.parse(readFileSync(resolve(process.cwd(), 'schema/scenario.schema.json'), 'utf8')) as object;
    const validate = new Ajv({ allErrors: true }).compile(schema);
    let s = buildMinimal();
    // 4形式の問題、空の任意項目（弱点・ラベル・説明・講師メモ・防げないリスク）を含める
    for (const type of ['multiple', 'order', 'node'] as const) {
      const r = addQuiz(s, 2);
      s = updateQuiz(r.scenario, r.id, (q) => withQuizType(q, type));
    }
    s = updateNode(s, s.diagram.nodes[0]!.id, (n) => ({ ...n, weaknesses: [''] }));
    s = updateStep(s, s.steps[0]!.id, (st) => (st.kind === 'attack' ? { ...st, presenterNote: '', residualRisk: { beginner: '', deep: '' } } : st));
    const out = JSON.parse(toJson(s)) as unknown;
    const ok = validate(out);
    expect(validate.errors ?? [], JSON.stringify(validate.errors)).toEqual([]);
    expect(ok).toBe(true);
  });

  it('入力漏れを、画面で見える名前で知らせる', () => {
    const s = newScenario('A-90', 'A');
    const msgs = checkDraft({ scenario: s, fileName: 'A-90.json' }).map((i) => i.message);
    expect(msgs).toContain('タイトルを入力してください');
    expect(msgs).toContain('機器を1つ以上置いてください');
    expect(msgs).toContain('ステップを1つ以上作ってください');
    expect(checkDraft({ scenario: s, fileName: 'B-90.json' }).some((i) => i.path === 'fileName')).toBe(true);
    expect(checkDraft({ scenario: { ...s, id: 'A90' }, fileName: 'A90.json' }).some((i) => i.path === 'id')).toBe(true);
  });

  it('公開中のIDで新しく作ると、上書きになることを知らせる', () => {
    const s = buildMinimal();
    const w = checkDraft({ scenario: s, fileName: 'A-90.json' }, { existingIds: ['A-90'], editingId: null });
    expect(w.some((i) => i.message.includes('上書き'))).toBe(true);
    expect(nextScenarioId('A', ['A-01', 'A-02', 'A-04'])).toBe('A-03');
  });

  it('機器を消すと、つながる矢印と、ステップ・対策からの参照も消える', () => {
    const s = buildMinimal();
    const srv = s.diagram.nodes[1]!.id;
    const out = removeNode(s, srv);
    expect(out.diagram.edges).toEqual([]);
    expect(out.steps.every((st) => !st.highlight.nodeIds.includes(srv) && st.highlight.edgeIds.length === 0)).toBe(true);
    expect(out.countermeasures[0]!.targetNodeIds).toEqual([]);
    expect(out.countermeasures[0]!.blocksEdgeIds).toEqual([]);
  });

  it('矢印・ステップ・問題を消すと、参照も外れる', () => {
    const s = buildMinimal();
    const edge = s.diagram.edges[0]!.id;
    expect(removeEdge(s, edge).countermeasures[0]!.blocksEdgeIds).toEqual([]);
    const attack = s.steps.find((st) => st.kind === 'attack')!.id;
    expect(removeStep(s, attack).countermeasures[0]!.mitigatesStepIds).toEqual([]);
    const quiz = s.quizzes[0]!.id;
    const q = removeQuiz(s, quiz).steps.find((st) => st.kind === 'quiz');
    expect(q && q.kind === 'quiz' && q.quizId).toBe('');
  });

  it('ステップの種類を変えても共通の項目は残り、レベル順に並べ替えられる', () => {
    const s = buildMinimal();
    const st = s.steps[0]!;
    const changed = withKind(st, 'explain');
    expect(changed.kind).toBe('explain');
    expect(changed.title).toBe(st.title);
    const shuffled = { ...s, steps: [...s.steps].reverse() };
    expect(sortStepsByLevel(shuffled).steps.map((x) => x.level)).toEqual([1, 2, 2]);
  });

  it('機器はキャンバスの中に収まり、置いた場所のゾーンに所属する', () => {
    const s = buildMinimal();
    const id = s.diagram.nodes[0]!.id;
    const moved = moveNode(s, id, 9999, -50).diagram.nodes[0]!;
    expect(moved.x).toBeLessThanOrEqual(s.diagram.width - 75);
    expect(moved.y).toBeGreaterThan(0);
    const inDmz = moveNode(s, id, 441, 263).diagram.nodes[0]!;
    expect([inDmz.x, inDmz.y, inDmz.zoneId]).toEqual([440, 260, 'z-dmz']);
  });

  it('追加した機器は、左のゾーンから順に重ならないように置かれる', () => {
    let s = newScenario('A-90', 'A');
    for (let i = 0; i < 4; i++) s = addNode(s, 'pc').scenario;
    expect(s.diagram.nodes.map((n) => n.zoneId)).toEqual(['z-internet', 'z-dmz', 'z-server', 'z-internet']);
    const keys = s.diagram.nodes.map((n) => `${n.x},${n.y}`);
    expect(new Set(keys).size).toBe(4);
  });

  it('並べ替え問題の表示順は、正解の順と必ず違う', () => {
    for (let n = 2; n <= 6; n++) {
      const list = Array.from({ length: n }, (_, i) => i);
      expect(scramble(list)).not.toEqual(list);
      expect([...scramble(list)].sort()).toEqual(list);
    }
  });

  it('シナリオではないファイルは、わかる言葉で断る', () => {
    expect(() => parseScenarioJson('{')).toThrow('JSONとして読み込めません');
    expect(() => parseScenarioJson('{"a":1}')).toThrow('シナリオのファイルではない');
  });
});
