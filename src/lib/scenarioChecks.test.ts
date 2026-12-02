import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ajv } from 'ajv';
import { checkIndexEntry, checkScenario } from './scenarioChecks';
import type { AttackStep, QuizStep, Scenario, ScenarioIndex } from '../types/scenario';

const root = process.cwd();
const load = <T>(p: string): T => JSON.parse(readFileSync(resolve(root, p), 'utf8')) as T;
const a01 = () => load<Scenario>('public/scenarios/A-01-vpn-weak-auth.json');
const errorsOf = (s: Scenario) => checkScenario(s).filter((i) => i.severity === 'error');
const messages = (s: Scenario) => errorsOf(s).map((i) => `${i.path} ${i.message}`).join('\n');

describe('JSONスキーマ', () => {
  const ajv = new Ajv({ allErrors: true });
  const validate = ajv.compile(load<object>('schema/scenario.schema.json'));

  it('A-01 はスキーマに適合する', () => {
    expect(validate(a01())).toBe(true);
  });

  it('未定義のプロパティを拒否する', () => {
    const s = a01() as Scenario & { extra?: number };
    s.extra = 1;
    expect(validate(s)).toBe(false);
  });

  it('ステップ種別ごとの必須項目を要求する（quiz に quizId がない）', () => {
    const s = a01();
    const quiz = s.steps.find((st) => st.kind === 'quiz') as Partial<QuizStep>;
    delete quiz.quizId;
    expect(validate(s)).toBe(false);
  });

  it('対策に業務影響・残存リスクがないと拒否する', () => {
    const s = a01();
    delete (s.countermeasures[0] as Partial<Scenario['countermeasures'][number]>).residualRisk;
    expect(validate(s)).toBe(false);
  });
});

describe('整合性ルール', () => {
  it('A-01 はエラー・警告なし', () => {
    expect(checkScenario(a01())).toEqual([]);
  });

  it('存在しないエッジIDをハイライトするとエラー', () => {
    const s = a01();
    s.steps[0]!.highlight.edgeIds.push('e-missing');
    expect(messages(s)).toMatch(/steps\[0\]\.highlight\.edgeIds\[2\].*e-missing/);
  });

  it('edges の from/to が実在しないとエラー', () => {
    const s = a01();
    s.diagram.edges[0]!.to = 'n-missing';
    expect(messages(s)).toMatch(/diagram\.edges\[0\]\.to/);
  });

  it('nodes の zoneId が実在しないとエラー', () => {
    const s = a01();
    s.diagram.nodes[0]!.zoneId = 'z-missing';
    expect(messages(s)).toMatch(/diagram\.nodes\[0\]\.zoneId/);
  });

  it('ノードが所属ゾーンの外にあるとエラー', () => {
    const s = a01();
    s.diagram.nodes[0]!.x = 900;
    expect(messages(s)).toMatch(/ゾーン "z-internet" の外/);
  });

  it('ID が重複するとエラー', () => {
    const s = a01();
    s.steps[1]!.id = s.steps[0]!.id;
    expect(messages(s)).toMatch(/重複/);
  });

  it('ステップが Level の昇順でないとエラー', () => {
    const s = a01();
    s.steps.reverse();
    expect(messages(s)).toMatch(/昇順/);
  });

  it('levels と steps のレベルが一致しないとエラー', () => {
    const s = a01();
    s.levels = [1, 2];
    expect(messages(s)).toMatch(/^levels /m);
  });

  it('blocksEdgeIds・mitigatesStepIds・quizId の参照切れはエラー', () => {
    const s = a01();
    s.countermeasures[0]!.blocksEdgeIds = ['e-missing'];
    s.countermeasures[1]!.mitigatesStepIds.push('s-missing');
    const quizStep = s.steps.find((st) => st.kind === 'quiz')!;
    if (quizStep.kind === 'quiz') quizStep.quizId = 'q-missing';
    const m = messages(s);
    expect(m).toMatch(/blocksEdgeIds\[0\]/);
    expect(m).toMatch(/mitigatesStepIds\[2\]/);
    expect(m).toMatch(/q-missing/);
  });

  it('mitigatesStepIds が attack 以外のステップを指すとエラー', () => {
    const s = a01();
    s.countermeasures[0]!.mitigatesStepIds = ['s-normal-path'];
    expect(messages(s)).toMatch(/attack ステップではありません/);
  });

  it('どの対策でも断ち切れない攻撃ステップはエラー、residualRisk があれば許可', () => {
    const s = a01();
    s.countermeasures.forEach((c) => (c.mitigatesStepIds = c.mitigatesStepIds.filter((id) => id !== 's-attack-file')));
    expect(messages(s)).toMatch(/s-attack-file.*residualRisk/);

    const attack = s.steps.find((st) => st.id === 's-attack-file') as AttackStep;
    attack.residualRisk = { beginner: '残ります。', deep: '残る。' };
    expect(errorsOf(s)).toEqual([]);
  });

  it('テーマEは攻撃ステップがなくてもよい', () => {
    const s = a01();
    s.theme = 'E';
    s.steps = s.steps.filter((st) => st.kind !== 'attack' && st.kind !== 'countermeasure');
    s.countermeasures = [];
    s.levels = [1, 2, 3];
    expect(errorsOf(s)).toEqual([]);
  });

  it('テーマE以外で攻撃ステップがないとエラー', () => {
    const s = a01();
    s.steps = s.steps.filter((st) => st.kind !== 'attack');
    expect(messages(s)).toMatch(/攻撃ステップが1つもありません/);
  });

  it('ミニ問題の正解が選択肢にないとエラー', () => {
    const s = a01();
    for (const q of s.quizzes) {
      if (q.type === 'single') q.answerId = 'c-missing';
      if (q.type === 'multiple') q.answerIds.push('r-missing');
      if (q.type === 'order') q.answerOrder.pop();
      if (q.type === 'node') q.answerNodeIds = ['n-missing'];
    }
    const m = messages(s);
    expect(m).toMatch(/c-missing/);
    expect(m).toMatch(/r-missing/);
    expect(m).toMatch(/answerOrder/);
    expect(m).toMatch(/n-missing/);
  });

  it('「完全に防げる」という表現はエラー', () => {
    const s = a01();
    s.countermeasures[0]!.residualRisk.beginner = 'これで完全に防げます。';
    expect(messages(s)).toMatch(/完全に防げ/);
  });

  it('解説が目安の字数を超えると警告（エラーではない）', () => {
    const s = a01();
    s.steps[0]!.explanation.beginner.conclusion = 'あ'.repeat(61);
    const issues = checkScenario(s);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.severity).toBe('warning');
  });
});

describe('index.json', () => {
  it('index.json はスキーマに適合し、本体と一致する', () => {
    const index = load<ScenarioIndex>('public/scenarios/index.json');
    const validate = new Ajv().compile(load<object>('schema/scenario-index.schema.json'));
    expect(validate(index)).toBe(true);
    expect(checkIndexEntry(index.scenarios[0]!, a01())).toEqual([]);
  });

  it('タイトルの不一致を検出する', () => {
    const index = load<ScenarioIndex>('public/scenarios/index.json');
    const entry = { ...index.scenarios[0]!, title: '別のタイトル' };
    expect(checkIndexEntry(entry, a01())[0]!.path).toBe('index[A-01].title');
  });
});
