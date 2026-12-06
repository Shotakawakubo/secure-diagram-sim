/**
 * シナリオ作成画面（F-14）の画面から切り離した処理。
 * 下書きの作成・ID の割り当て・削除時の参照の後始末・入力漏れの検査を行う。
 * 整合性の検査そのものは scenarioChecks.ts をそのまま使う。
 */
import type {
  Countermeasure,
  DiagramEdge,
  DiagramNode,
  Explanation,
  Level,
  ModalExplanation,
  ModalText,
  NodeKind,
  Quiz,
  Scenario,
  Step,
  StepKind,
  ThemeId,
  Zone,
  ZoneKind,
} from '../types/scenario';
import { checkScenario, type Issue } from './scenarioChecks';

/** 作成画面で扱う下書き。fileName は public/scenarios/ に置くファイル名 */
export interface Draft {
  scenario: Scenario;
  fileName: string;
}

export const CANVAS_W = 960;
export const CANVAS_H = 520;
export const NODE_W = 150;
export const NODE_H = 58;

export const ZONE_KIND_LABEL: Record<ZoneKind, string> = {
  internet: 'インターネット',
  dmz: 'DMZ（公開エリア）',
  lan: '社内LAN',
  server: 'サーバーセグメント',
  cloud: 'クラウド',
};

export const NODE_KIND_LABEL: Record<NodeKind, string> = {
  attacker: '攻撃者',
  user: '人',
  pc: 'PC',
  server: 'サーバー',
  database: 'データベース',
  firewall: 'ファイアウォール',
  router: 'ルーター',
  vpn: 'VPN装置',
  proxy: 'プロキシ',
  idp: '認証基盤',
  directory: 'ディレクトリ',
  mail: 'メール',
  dns: 'DNS',
  saas: 'クラウドサービス',
  other: 'その他',
};

export const QUIZ_TYPE_LABEL: Record<Quiz['type'], string> = {
  single: '1つ選ぶ',
  multiple: 'すべて選ぶ',
  order: '順番に並べる',
  node: '図の機器を選ぶ',
};

// ─────────────────────────────────────────────
// 空の部品
// ─────────────────────────────────────────────

export const emptyModal = (): ModalText => ({ beginner: '', deep: '' });
const emptyExplanation = (): Explanation => ({ conclusion: '', mechanism: '', caution: '' });
export const emptyModalExplanation = (): ModalExplanation => ({ beginner: emptyExplanation(), deep: emptyExplanation() });

/** よく使う3列の配置（インターネット / 境界 / 社内） */
export function threeColumnZones(): Zone[] {
  return [
    { id: 'z-internet', label: 'インターネット', kind: 'internet', x: 20, y: 20, width: 240, height: 480 },
    { id: 'z-dmz', label: '境界（DMZ）', kind: 'dmz', x: 290, y: 20, width: 300, height: 480 },
    { id: 'z-server', label: 'サーバーセグメント', kind: 'server', x: 620, y: 20, width: 320, height: 480 },
  ];
}

export function newScenario(id = 'A-13', theme: ThemeId = 'A'): Scenario {
  return {
    schemaVersion: 1,
    id,
    theme,
    title: '',
    summary: '',
    levels: [1],
    estimatedMinutes: 15,
    diagram: { width: CANVAS_W, height: CANVAS_H, zones: threeColumnZones(), nodes: [], edges: [] },
    steps: [],
    countermeasures: [],
    quizzes: [],
    keyPoints: ['', '', ''],
  };
}

/** 新しいシナリオのIDの候補：そのテーマで使われていない最小の番号 */
export function nextScenarioId(theme: ThemeId, existing: readonly string[]): string {
  for (let n = 1; n < 100; n++) {
    const id = `${theme}-${String(n).padStart(2, '0')}`;
    if (!existing.includes(id)) return id;
  }
  return `${theme}-99`;
}

export function defaultFileName(id: string): string {
  return `${id}.json`;
}

// ─────────────────────────────────────────────
// ID
// ─────────────────────────────────────────────

/** シナリオ内のすべての ID（種類をまたいで一意にする必要がある） */
export function allIds(s: Scenario): Set<string> {
  return new Set([
    ...s.diagram.zones.map((z) => z.id),
    ...s.diagram.nodes.map((n) => n.id),
    ...s.diagram.edges.map((e) => e.id),
    ...s.steps.map((st) => st.id),
    ...s.countermeasures.map((c) => c.id),
    ...s.quizzes.map((q) => q.id),
  ]);
}

/** prefix-1, prefix-2 … のうち、まだ使われていない最小のもの */
export function newId(prefix: string, used: Iterable<string>): string {
  const set = new Set(used);
  for (let n = 1; ; n++) {
    const id = `${prefix}-${n}`;
    if (!set.has(id)) return id;
  }
}

// ─────────────────────────────────────────────
// 構成図
// ─────────────────────────────────────────────

/** 座標を含むゾーン（重なる場合は後ろに描かれる方＝上に見える方） */
export function zoneAt(zones: readonly Zone[], x: number, y: number): Zone | undefined {
  return [...zones].reverse().find((z) => x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v / 10) * 10;

/** ノードを動かす。キャンバスの中に収め、10単位にそろえ、置いた場所のゾーンに所属させる */
export function moveNode(s: Scenario, id: string, x: number, y: number): Scenario {
  const nx = clamp(snap(x), NODE_W / 2, s.diagram.width - NODE_W / 2);
  const ny = clamp(snap(y), NODE_H / 2 + 24, s.diagram.height - NODE_H / 2);
  const zone = zoneAt(s.diagram.zones, nx, ny);
  return updateNode(s, id, (n) => ({ ...n, x: nx, y: ny, zoneId: zone?.id ?? n.zoneId }));
}

export function addZone(s: Scenario, id = newId('z', allIds(s))): { scenario: Scenario; id: string } {
  const zone: Zone = { id, label: '新しいゾーン', kind: 'lan', x: 20, y: 20, width: 300, height: 480 };
  return { scenario: { ...s, diagram: { ...s.diagram, zones: [...s.diagram.zones, zone] } }, id };
}

export function updateZone(s: Scenario, id: string, fn: (z: Zone) => Zone): Scenario {
  const zones = s.diagram.zones.map((z) => (z.id === id ? fn(z) : z));
  // ゾーンを動かしたら、中にあるノードの所属を付け直す
  const nodes = s.diagram.nodes.map((n) => {
    const z = zoneAt(zones, n.x, n.y);
    return z && z.id !== n.zoneId ? { ...n, zoneId: z.id } : n;
  });
  return { ...s, diagram: { ...s.diagram, zones, nodes } };
}

/** ゾーンを消す。中のノードは残し、別のゾーンに入っていればそこに所属させる */
export function removeZone(s: Scenario, id: string): Scenario {
  const zones = s.diagram.zones.filter((z) => z.id !== id);
  const nodes = s.diagram.nodes.map((n) => {
    if (n.zoneId !== id) return n;
    const z = zoneAt(zones, n.x, n.y);
    return z ? { ...n, zoneId: z.id } : n;
  });
  return { ...s, diagram: { ...s.diagram, zones, nodes } };
}

export function addNode(s: Scenario, kind: NodeKind, id = newId('n', allIds(s))): { scenario: Scenario; id: string } {
  // 空いている場所を探して置く（上の段から、左のゾーンから順に）
  const spots = [140, 260, 400].flatMap((y) =>
    s.diagram.zones.map((z) => ({ x: z.x + z.width / 2, y: Math.min(z.y + z.height - NODE_H, y) })),
  );
  const free =
    spots.find((p) => !s.diagram.nodes.some((n) => Math.abs(n.x - p.x) < NODE_W && Math.abs(n.y - p.y) < NODE_H + 30)) ??
    { x: s.diagram.width / 2, y: s.diagram.height / 2 };
  const zone = zoneAt(s.diagram.zones, free.x, free.y);
  const node: DiagramNode = {
    id,
    label: NODE_KIND_LABEL[kind],
    kind,
    zoneId: zone?.id ?? s.diagram.zones[0]?.id ?? '',
    x: snap(free.x),
    y: snap(free.y),
    isAsset: false,
    role: emptyModal(),
  };
  return { scenario: { ...s, diagram: { ...s.diagram, nodes: [...s.diagram.nodes, node] } }, id };
}

export function updateNode(s: Scenario, id: string, fn: (n: DiagramNode) => DiagramNode): Scenario {
  return { ...s, diagram: { ...s.diagram, nodes: s.diagram.nodes.map((n) => (n.id === id ? fn(n) : n)) } };
}

/** ノードを消す。つながる矢印と、ステップ・対策・問題からの参照も外す */
export function removeNode(s: Scenario, id: string): Scenario {
  const edgeIds = s.diagram.edges.filter((e) => e.from === id || e.to === id).map((e) => e.id);
  let out: Scenario = { ...s, diagram: { ...s.diagram, nodes: s.diagram.nodes.filter((n) => n.id !== id) } };
  for (const e of edgeIds) out = removeEdge(out, e);
  const drop = (ids: string[]) => ids.filter((x) => x !== id);
  return {
    ...out,
    steps: out.steps.map((st) => ({ ...st, highlight: { ...st.highlight, nodeIds: drop(st.highlight.nodeIds) } })),
    countermeasures: out.countermeasures.map((c) => ({ ...c, targetNodeIds: drop(c.targetNodeIds) })),
    quizzes: out.quizzes.map((q) =>
      q.type === 'node'
        ? { ...q, answerNodeIds: drop(q.answerNodeIds), ...(q.candidateNodeIds ? { candidateNodeIds: drop(q.candidateNodeIds) } : {}) }
        : q,
    ),
  };
}

export function addEdge(s: Scenario, from: string, to: string, id = newId('e', allIds(s))): { scenario: Scenario; id: string } {
  const edge: DiagramEdge = { id, from, to, protocol: '', label: '', description: emptyModal() };
  return { scenario: { ...s, diagram: { ...s.diagram, edges: [...s.diagram.edges, edge] } }, id };
}

export function updateEdge(s: Scenario, id: string, fn: (e: DiagramEdge) => DiagramEdge): Scenario {
  return { ...s, diagram: { ...s.diagram, edges: s.diagram.edges.map((e) => (e.id === id ? fn(e) : e)) } };
}

/** 矢印を消す。ステップの強調と対策の遮断からも外す */
export function removeEdge(s: Scenario, id: string): Scenario {
  const drop = (ids: string[]) => ids.filter((x) => x !== id);
  return {
    ...s,
    diagram: { ...s.diagram, edges: s.diagram.edges.filter((e) => e.id !== id) },
    steps: s.steps.map((st) => ({ ...st, highlight: { ...st.highlight, edgeIds: drop(st.highlight.edgeIds) } })),
    countermeasures: s.countermeasures.map((c) => ({ ...c, blocksEdgeIds: drop(c.blocksEdgeIds) })),
  };
}

// ─────────────────────────────────────────────
// ステップ
// ─────────────────────────────────────────────

/** ステップの種類を変える。種類ごとの項目は作り直し、共通の項目は残す */
export function withKind(st: Step, kind: StepKind): Step {
  const base = { id: st.id, level: st.level, title: st.title, highlight: st.highlight, explanation: st.explanation, ...(st.presenterNote ? { presenterNote: st.presenterNote } : {}) };
  switch (kind) {
    case 'explain':
      return { ...base, kind };
    case 'attack':
      return { ...base, kind };
    case 'countermeasure':
      return { ...base, kind, countermeasureIds: st.kind === 'countermeasure' ? st.countermeasureIds : [] };
    case 'quiz':
      return { ...base, kind, quizId: st.kind === 'quiz' ? st.quizId : '' };
  }
}

export function addStep(s: Scenario, kind: StepKind, level: Level, id = newId('s', allIds(s))): { scenario: Scenario; id: string } {
  const base: Step = { id, kind: 'explain', level, title: '', highlight: { nodeIds: [], edgeIds: [] }, explanation: emptyModalExplanation() };
  const step = withKind(base, kind);
  // レベルの昇順を保つ位置に入れる（同じレベルの最後）
  const at = s.steps.findIndex((x) => x.level > level);
  const steps = at < 0 ? [...s.steps, step] : [...s.steps.slice(0, at), step, ...s.steps.slice(at)];
  return { scenario: syncLevels({ ...s, steps }), id };
}

export function updateStep(s: Scenario, id: string, fn: (st: Step) => Step): Scenario {
  return syncLevels({ ...s, steps: s.steps.map((st) => (st.id === id ? fn(st) : st)) });
}

/** ステップを消す。対策の「断ち切る攻撃」からも外す */
export function removeStep(s: Scenario, id: string): Scenario {
  return syncLevels({
    ...s,
    steps: s.steps.filter((st) => st.id !== id),
    countermeasures: s.countermeasures.map((c) => ({ ...c, mitigatesStepIds: c.mitigatesStepIds.filter((x) => x !== id) })),
  });
}

export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(index, 1);
  out.splice(to, 0, item!);
  return out;
}

/** レベルの昇順に並べ直す（同じレベルの中の順番は保つ） */
export function sortStepsByLevel(s: Scenario): Scenario {
  const steps = s.steps.map((st, i) => ({ st, i })).sort((a, b) => a.st.level - b.st.level || a.i - b.i).map((x) => x.st);
  return { ...s, steps };
}

/** levels はステップに含まれるレベルから自動で決める */
export function syncLevels(s: Scenario): Scenario {
  const levels = [...new Set(s.steps.map((st) => st.level))].sort() as Level[];
  const next = levels.length > 0 ? levels : [1 as Level];
  return next.join(',') === s.levels.join(',') ? s : { ...s, levels: next };
}

// ─────────────────────────────────────────────
// 対策
// ─────────────────────────────────────────────

export function addCountermeasure(s: Scenario, id = newId('cm', allIds(s))): { scenario: Scenario; id: string } {
  const cm: Countermeasure = {
    id,
    name: '',
    summary: emptyModal(),
    targetNodeIds: [],
    blocksEdgeIds: [],
    mitigatesStepIds: [],
    businessImpact: emptyModal(),
    residualRisk: emptyModal(),
  };
  // 対策ステップが1つだけなら、そこに自動で並べる
  const cmSteps = s.steps.filter((st) => st.kind === 'countermeasure');
  const steps =
    cmSteps.length === 1
      ? s.steps.map((st) => (st.kind === 'countermeasure' ? { ...st, countermeasureIds: [...st.countermeasureIds, id] } : st))
      : s.steps;
  return { scenario: { ...s, steps, countermeasures: [...s.countermeasures, cm] }, id };
}

export function updateCountermeasure(s: Scenario, id: string, fn: (c: Countermeasure) => Countermeasure): Scenario {
  return { ...s, countermeasures: s.countermeasures.map((c) => (c.id === id ? fn(c) : c)) };
}

export function removeCountermeasure(s: Scenario, id: string): Scenario {
  return {
    ...s,
    countermeasures: s.countermeasures.filter((c) => c.id !== id),
    steps: s.steps.map((st) => (st.kind === 'countermeasure' ? { ...st, countermeasureIds: st.countermeasureIds.filter((x) => x !== id) } : st)),
  };
}

// ─────────────────────────────────────────────
// ミニ問題
// ─────────────────────────────────────────────

/** 問題の形式を変える。問題文と解説は残す */
export function withQuizType(q: Quiz, type: Quiz['type']): Quiz {
  const base = { id: q.id, level: q.level, question: q.question, explanation: q.explanation };
  const choices = q.type === 'single' || q.type === 'multiple' ? q.choices : q.type === 'order' ? q.items : [];
  const filled = choices.length > 0 ? choices : [{ id: 'c-1', text: '' }, { id: 'c-2', text: '' }, { id: 'c-3', text: '' }];
  switch (type) {
    case 'single':
      return { ...base, type, choices: filled, answerId: q.type === 'single' ? q.answerId : '' };
    case 'multiple':
      return { ...base, type, choices: filled, answerIds: q.type === 'multiple' ? q.answerIds : [] };
    case 'order':
      return { ...base, type, items: filled, answerOrder: q.type === 'order' ? q.answerOrder : filled.map((c) => c.id) };
    case 'node':
      return { ...base, type, answerNodeIds: q.type === 'node' ? q.answerNodeIds : [] };
  }
}

export function addQuiz(s: Scenario, level: Level, id = newId('q', allIds(s))): { scenario: Scenario; id: string } {
  const q = withQuizType({ id, type: 'single', level, question: '', explanation: emptyModalExplanation(), choices: [], answerId: '' }, 'single');
  return { scenario: { ...s, quizzes: [...s.quizzes, q] }, id };
}

export function updateQuiz(s: Scenario, id: string, fn: (q: Quiz) => Quiz): Scenario {
  return { ...s, quizzes: s.quizzes.map((q) => (q.id === id ? fn(q) : q)) };
}

/** 問題を消す。確認ステップからの参照も外す */
export function removeQuiz(s: Scenario, id: string): Scenario {
  return {
    ...s,
    quizzes: s.quizzes.filter((q) => q.id !== id),
    steps: s.steps.map((st) => (st.kind === 'quiz' && st.quizId === id ? { ...st, quizId: '' } : st)),
  };
}

// ─────────────────────────────────────────────
// 書き出し・読み込み
// ─────────────────────────────────────────────

/** 書き出し用に整える：空の任意項目を落とし、levels を合わせる */
export function finalize(s: Scenario): Scenario {
  const synced = syncLevels(s);
  return {
    ...synced,
    keyPoints: synced.keyPoints.filter((k) => k.trim() !== ''),
    diagram: {
      ...synced.diagram,
      nodes: synced.diagram.nodes.map((n) => {
        const weaknesses = (n.weaknesses ?? []).filter((w) => w.trim() !== '');
        const { weaknesses: _w, ...rest } = n;
        void _w;
        return weaknesses.length > 0 ? { ...rest, weaknesses } : rest;
      }),
      edges: synced.diagram.edges.map((e) => {
        const out: DiagramEdge = { id: e.id, from: e.from, to: e.to, protocol: e.protocol };
        if (e.port?.trim()) out.port = e.port.trim();
        if (e.label?.trim()) out.label = e.label.trim();
        if (e.description && (e.description.beginner.trim() || e.description.deep.trim())) out.description = e.description;
        return out;
      }),
    },
    steps: synced.steps.map((st) => {
      const { presenterNote, ...rest } = st;
      const out = presenterNote?.trim() ? { ...rest, presenterNote } : rest;
      if (out.kind === 'attack' && out.residualRisk && !out.residualRisk.beginner.trim() && !out.residualRisk.deep.trim()) {
        const { residualRisk: _r, ...noRisk } = out;
        void _r;
        return noRisk as Step;
      }
      return out as Step;
    }),
  };
}

export function toJson(s: Scenario): string {
  return `${JSON.stringify(finalize(s), null, 2)}\n`;
}

/** 読み込んだ JSON がシナリオの形をしているかを大まかに確かめる（詳細はチェックで見る） */
export function parseScenarioJson(text: string): Scenario {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('JSONとして読み込めません。ファイルが壊れていないか確認してください。');
  }
  const d = data as Partial<Scenario> | null;
  if (
    !d ||
    typeof d !== 'object' ||
    typeof d.id !== 'string' ||
    !d.diagram ||
    !Array.isArray(d.diagram.zones) ||
    !Array.isArray(d.diagram.nodes) ||
    !Array.isArray(d.diagram.edges) ||
    !Array.isArray(d.steps) ||
    !Array.isArray(d.countermeasures) ||
    !Array.isArray(d.quizzes) ||
    !Array.isArray(d.keyPoints)
  ) {
    throw new Error('シナリオのファイルではないようです（id・diagram・steps などが見つかりません）。');
  }
  return d as Scenario;
}

// ─────────────────────────────────────────────
// チェック
// ─────────────────────────────────────────────

const THEMES: readonly ThemeId[] = ['A', 'B', 'C', 'D', 'E'];

/**
 * 作成画面のチェック：scenarioChecks のルールに、入力漏れと ID・ファイル名の形式を加える。
 * existingIds は公開中のシナリオ ID（新規作成で同じ ID を使うと上書きになるため知らせる）。
 */
export function checkDraft(d: Draft, opts: { existingIds?: readonly string[]; editingId?: string | null } = {}): Issue[] {
  const s = finalize(d.scenario);
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => issues.push({ severity: 'warning', path, message });
  const blank = (v: string | undefined) => !v || v.trim() === '';

  // ── 基本情報
  if (!/^[A-E]-\d{2}$/.test(s.id)) err('id', 'シナリオIDは「A-13」のように、テーマの英字・ハイフン・2桁の数字にしてください');
  else if (s.id[0] !== s.theme) err('id', `シナリオID「${s.id}」の先頭とテーマ「${s.theme}」が一致しません`);
  if (!THEMES.includes(s.theme)) err('theme', 'テーマを選んでください');
  if (!/^[A-E]-\d{2}(-[a-z0-9-]+)?\.json$/.test(d.fileName)) err('fileName', 'ファイル名は「A-13.json」または「A-13-英小文字.json」の形にしてください');
  else if (!d.fileName.startsWith(s.id)) err('fileName', `ファイル名はシナリオID「${s.id}」で始めてください`);
  if (opts.existingIds?.includes(s.id) && opts.editingId !== s.id) {
    warn('id', `「${s.id}」はすでに公開されています。このまま登録すると上書きになります`);
  }
  if (blank(s.title)) err('title', 'タイトルを入力してください');
  if (blank(s.summary)) err('summary', '概要を入力してください');
  if (!(s.estimatedMinutes > 0)) err('estimatedMinutes', '所要時間（分）を入力してください');
  if (s.keyPoints.length === 0) err('keyPoints', 'ポイントを1つ以上入力してください');

  // ── 構成図
  if (s.diagram.zones.length === 0) err('diagram.zones', 'ゾーンを1つ以上作ってください');
  if (s.diagram.nodes.length === 0) err('diagram.nodes', '機器を1つ以上置いてください');
  s.diagram.zones.forEach((z, i) => blank(z.label) && err(`diagram.zones[${i}]`, 'ゾーンの名前を入力してください'));
  s.diagram.nodes.forEach((n, i) => {
    const p = `diagram.nodes[${i}]`;
    if (blank(n.label)) err(p, '機器の名前を入力してください');
    if (blank(n.role.beginner) || blank(n.role.deep)) err(`${p}.role`, `「${n.label || n.id}」の役割の説明を、初学者向け・深掘りの両方入力してください`);
  });
  s.diagram.edges.forEach((e, i) => {
    if (blank(e.protocol)) err(`diagram.edges[${i}]`, `矢印「${edgeName(s, e.id)}」の通信の種類（例：HTTPS）を入力してください`);
  });

  // ── ステップ
  if (s.steps.length === 0) err('steps', 'ステップを1つ以上作ってください');
  s.steps.forEach((st, i) => {
    const p = `steps[${i}]`;
    if (blank(st.title)) err(p, `ステップ${i + 1}のタイトルを入力してください`);
    explanationBlank(st.explanation).forEach((f) => err(`${p}.explanation`, `ステップ${i + 1}の解説「${f}」が空です`));
    if (st.kind === 'quiz' && blank(st.quizId)) err(`${p}.quizId`, `ステップ${i + 1}（確認）で出す問題を選んでください`);
    if (st.kind === 'attack' && st.residualRisk && (blank(st.residualRisk.beginner) !== blank(st.residualRisk.deep))) {
      err(`${p}.residualRisk`, `ステップ${i + 1}の「防げないリスク」は、初学者向け・深掘りの両方入力してください`);
    }
  });

  // ── 対策
  s.countermeasures.forEach((c, i) => {
    const p = `countermeasures[${i}]`;
    if (blank(c.name)) err(p, `対策${i + 1}の名前を入力してください`);
    const pairs: [ModalText, string][] = [
      [c.summary, '要点'],
      [c.businessImpact, '業務への影響'],
      [c.residualRisk, '残るリスク'],
    ];
    pairs.forEach(([t, label]) => {
      if (blank(t.beginner) || blank(t.deep)) err(p, `対策「${c.name || c.id}」の${label}を、初学者向け・深掘りの両方入力してください`);
    });
    if (c.mitigatesStepIds.length === 0 && c.blocksEdgeIds.length === 0) warn(p, `対策「${c.name || c.id}」が、どの攻撃にも効かない設定になっています`);
  });

  // ── 問題
  s.quizzes.forEach((q, i) => {
    const p = `quizzes[${i}]`;
    if (blank(q.question)) err(p, `問題${i + 1}の問題文を入力してください`);
    explanationBlank(q.explanation).forEach((f) => err(`${p}.explanation`, `問題${i + 1}の解説「${f}」が空です`));
    const choices = q.type === 'single' || q.type === 'multiple' ? q.choices : q.type === 'order' ? q.items : [];
    if ((q.type === 'single' || q.type === 'multiple' || q.type === 'order') && choices.length < 2) err(p, `問題${i + 1}の選択肢を2つ以上作ってください`);
    choices.forEach((c, j) => blank(c.text) && err(p, `問題${i + 1}の選択肢${j + 1}が空です`));
    if (q.type === 'single' && blank(q.answerId)) err(`${p}.answerId`, `問題${i + 1}の正解を選んでください`);
  });

  // ── 既存の整合性ルール（文字数・ID参照・レベル順・対策の網羅など）
  for (const issue of checkScenario(s)) {
    // 入力漏れとして上で知らせたものと重なる指摘は省く
    if (issue.message.includes('"" が')) continue;
    issues.push({ ...issue, message: friendlyMessage(issue.message, s) });
  }
  return issues;
}

function explanationBlank(me: ModalExplanation): string[] {
  const out: string[] = [];
  const names = { conclusion: '結論', mechanism: 'なぜそうなるか', caution: '注意点' } as const;
  (['beginner', 'deep'] as const).forEach((m) =>
    (['conclusion', 'mechanism', 'caution'] as const).forEach((k) => {
      if (me[m][k].trim() === '') out.push(`${m === 'beginner' ? '初学者' : '深掘り'}・${names[k]}`);
    }),
  );
  return out;
}

/** 矢印の表示名：「攻撃者 → VPN装置」 */
export function edgeName(s: Scenario, id: string): string {
  const e = s.diagram.edges.find((x) => x.id === id);
  if (!e) return id;
  const label = (nid: string) => s.diagram.nodes.find((n) => n.id === nid)?.label || nid;
  return `${label(e.from)} → ${label(e.to)}`;
}

/** チェックの文面に出る内部 ID を、画面で見える名前に置き換える */
function friendlyMessage(message: string, s: Scenario): string {
  const names = new Map<string, string>();
  s.diagram.nodes.forEach((n) => names.set(n.id, `機器「${n.label}」`));
  s.diagram.edges.forEach((e) => names.set(e.id, `矢印「${edgeName(s, e.id)}」`));
  s.diagram.zones.forEach((z) => names.set(z.id, `ゾーン「${z.label}」`));
  s.steps.forEach((st, i) => names.set(st.id, `ステップ${i + 1}「${st.title}」`));
  s.countermeasures.forEach((c) => names.set(c.id, `対策「${c.name}」`));
  s.quizzes.forEach((q, i) => names.set(q.id, `問題${i + 1}`));
  return message
    .replace(/(ノード|エッジ|ゾーン|ステップ|対策|ミニ問題|攻撃ステップ) "([^"]+)"/g, (m, _kind: string, id: string) => names.get(id) ?? m)
    .replace(/"([^"]+)"/g, (m, id: string) => names.get(id) ?? m)
    .replace('mitigatesStepIds', '「断ち切る攻撃」')
    .replace('residualRisk', '「防げないリスク」')
    .replace('diagram.nodes', '機器')
    .replace('steps', 'ステップ');
}

/** 指摘の場所（path）から、直すためのタブと項目を決める */
export type EditorTab = 'basic' | 'diagram' | 'steps' | 'countermeasures' | 'quizzes' | 'check';

export function locateIssue(path: string, s: Scenario): { tab: EditorTab; id?: string } {
  const m = /^(diagram\.(zones|nodes|edges)|steps|countermeasures|quizzes)\[(\d+)\]/.exec(path);
  if (m) {
    const i = Number(m[3]);
    if (m[1] === 'diagram.zones') return { tab: 'diagram', id: s.diagram.zones[i]?.id };
    if (m[1] === 'diagram.nodes') return { tab: 'diagram', id: s.diagram.nodes[i]?.id };
    if (m[1] === 'diagram.edges') return { tab: 'diagram', id: s.diagram.edges[i]?.id };
    if (m[1] === 'steps') return { tab: 'steps', id: s.steps[i]?.id };
    if (m[1] === 'countermeasures') return { tab: 'countermeasures', id: s.countermeasures[i]?.id };
    return { tab: 'quizzes', id: s.quizzes[i]?.id };
  }
  if (path.startsWith('diagram')) return { tab: 'diagram' };
  if (path === 'steps') return { tab: 'steps' };
  return { tab: 'basic' };
}
