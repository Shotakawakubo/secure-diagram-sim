/**
 * 型（JSONスキーマ）では表せない整合性ルールの検証（仕様書 5章「整合性ルール」、8章「共通ルール」）。
 * ビルド時スクリプト（scripts/validate-scenarios.ts）とテストの両方から使う。
 * スキーマ検証を通過したデータを前提とする。
 */
import type { Explanation, ModalExplanation, ModalText, Scenario, ScenarioIndexEntry } from '../types/scenario';

export type Severity = 'error' | 'warning';

export interface Issue {
  severity: Severity;
  /** 問題箇所（例：steps[3].highlight.edgeIds[1]） */
  path: string;
  message: string;
}

/** 8章：1段あたりの目安の長さ（「程度」なので超過は警告にとどめる） */
export const LENGTH_LIMITS = { beginner: 60, deep: 120 } as const;

/** 8章：「完全に防げる」とは書かない */
const FORBIDDEN_PHRASES = ['完全に防げ', '完全に防ぐ', '100%防'];

export function checkScenario(s: Scenario): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => issues.push({ severity: 'warning', path, message });

  // ── ID の一意性（種類をまたいでも重複させない：ハイライトやエラー表示で取り違えないため）
  const seen = new Map<string, string>();
  const register = (id: string, path: string) => {
    const prev = seen.get(id);
    if (prev) err(path, `ID "${id}" が重複しています（${prev} と同じ）`);
    else seen.set(id, path);
  };
  s.diagram.zones.forEach((z, i) => register(z.id, `diagram.zones[${i}]`));
  s.diagram.nodes.forEach((n, i) => register(n.id, `diagram.nodes[${i}]`));
  s.diagram.edges.forEach((e, i) => register(e.id, `diagram.edges[${i}]`));
  s.steps.forEach((st, i) => register(st.id, `steps[${i}]`));
  s.countermeasures.forEach((c, i) => register(c.id, `countermeasures[${i}]`));
  s.quizzes.forEach((q, i) => register(q.id, `quizzes[${i}]`));

  const zones = new Map(s.diagram.zones.map((z) => [z.id, z]));
  const nodeIds = new Set(s.diagram.nodes.map((n) => n.id));
  const edgeIds = new Set(s.diagram.edges.map((e) => e.id));
  const stepById = new Map(s.steps.map((st) => [st.id, st]));
  const cmIds = new Set(s.countermeasures.map((c) => c.id));
  const quizIds = new Set(s.quizzes.map((q) => q.id));

  const refNode = (id: string, path: string) => {
    if (!nodeIds.has(id)) err(path, `ノード "${id}" が diagram.nodes にありません`);
  };
  const refEdge = (id: string, path: string) => {
    if (!edgeIds.has(id)) err(path, `エッジ "${id}" が diagram.edges にありません`);
  };

  // ── 構成図
  s.diagram.zones.forEach((z, i) => {
    if (z.x < 0 || z.y < 0 || z.x + z.width > s.diagram.width || z.y + z.height > s.diagram.height) {
      err(`diagram.zones[${i}]`, `ゾーン "${z.id}" がキャンバス（${s.diagram.width}×${s.diagram.height}）からはみ出しています`);
    }
  });
  s.diagram.nodes.forEach((n, i) => {
    const z = zones.get(n.zoneId);
    if (!z) {
      err(`diagram.nodes[${i}].zoneId`, `ゾーン "${n.zoneId}" が diagram.zones にありません`);
      return;
    }
    if (n.x < z.x || n.x > z.x + z.width || n.y < z.y || n.y > z.y + z.height) {
      err(`diagram.nodes[${i}]`, `ノード "${n.id}" の座標（${n.x}, ${n.y}）がゾーン "${z.id}" の外にあります`);
    }
  });
  s.diagram.edges.forEach((e, i) => {
    refNode(e.from, `diagram.edges[${i}].from`);
    refNode(e.to, `diagram.edges[${i}].to`);
    if (e.from === e.to) err(`diagram.edges[${i}]`, `エッジ "${e.id}" の from と to が同じです`);
  });
  if (!s.diagram.nodes.some((n) => n.isAsset)) {
    warn('diagram.nodes', '守るべき資産（isAsset: true）のノードがありません');
  }

  // ── ステップ
  let prevLevel = 0;
  s.steps.forEach((st, i) => {
    const p = `steps[${i}]`;
    if (st.level < prevLevel) {
      err(`${p}.level`, `ステップは Level の昇順に並べてください（Level ${prevLevel} の後に Level ${st.level}）`);
    }
    prevLevel = Math.max(prevLevel, st.level);
    st.highlight.nodeIds.forEach((id, j) => refNode(id, `${p}.highlight.nodeIds[${j}]`));
    st.highlight.edgeIds.forEach((id, j) => refEdge(id, `${p}.highlight.edgeIds[${j}]`));

    if (st.kind === 'attack' && st.highlight.edgeIds.length === 0) {
      err(`${p}.highlight.edgeIds`, '攻撃ステップには侵入経路のエッジを1つ以上指定してください');
    }
    if (st.kind === 'countermeasure') {
      if (st.countermeasureIds.length === 0) err(`${p}.countermeasureIds`, '対策ステップには対策を1つ以上指定してください');
      st.countermeasureIds.forEach((id, j) => {
        if (!cmIds.has(id)) err(`${p}.countermeasureIds[${j}]`, `対策 "${id}" が countermeasures にありません`);
      });
    }
    if (st.kind === 'quiz' && !quizIds.has(st.quizId)) {
      err(`${p}.quizId`, `ミニ問題 "${st.quizId}" が quizzes にありません`);
    }
  });

  // levels と steps の整合
  const stepLevels = [...new Set(s.steps.map((st) => st.level))].sort();
  const declared = [...new Set(s.levels)].sort();
  if (stepLevels.join(',') !== declared.join(',')) {
    err('levels', `levels [${declared.join(', ')}] が steps に含まれるレベル [${stepLevels.join(', ')}] と一致しません`);
  }

  // ── 対策
  s.countermeasures.forEach((c, i) => {
    const p = `countermeasures[${i}]`;
    c.targetNodeIds.forEach((id, j) => refNode(id, `${p}.targetNodeIds[${j}]`));
    c.blocksEdgeIds.forEach((id, j) => refEdge(id, `${p}.blocksEdgeIds[${j}]`));
    c.mitigatesStepIds.forEach((id, j) => {
      const st = stepById.get(id);
      if (!st) err(`${p}.mitigatesStepIds[${j}]`, `ステップ "${id}" が steps にありません`);
      else if (st.kind !== 'attack') err(`${p}.mitigatesStepIds[${j}]`, `ステップ "${id}" は attack ステップではありません（${st.kind}）`);
    });
    // 断ち切る攻撃ステップの経路と、遮断するエッジが1本も重ならないのは定義ミスの可能性が高い
    c.mitigatesStepIds.forEach((id) => {
      const st = stepById.get(id);
      if (st && st.kind === 'attack' && c.blocksEdgeIds.length > 0 && !st.highlight.edgeIds.some((e) => c.blocksEdgeIds.includes(e))) {
        warn(p, `対策 "${c.id}" は "${id}" を断ち切るとしていますが、その経路のエッジを1本も遮断していません`);
      }
    });
  });
  const offered = new Set(s.steps.flatMap((st) => (st.kind === 'countermeasure' ? st.countermeasureIds : [])));
  s.countermeasures.forEach((c, i) => {
    if (!offered.has(c.id)) warn(`countermeasures[${i}]`, `対策 "${c.id}" はどの対策ステップにも登場しません`);
  });

  // ── 攻撃ステップの網羅（テーマEは対象外）
  if (s.theme !== 'E') {
    const attacks = s.steps.filter((st) => st.kind === 'attack');
    if (attacks.length === 0) err('steps', '攻撃ステップが1つもありません');
    const mitigated = new Set(s.countermeasures.flatMap((c) => c.mitigatesStepIds));
    attacks.forEach((st) => {
      if (!mitigated.has(st.id) && !st.residualRisk) {
        err(
          `steps[${s.steps.indexOf(st)}]`,
          `攻撃ステップ "${st.id}" はどの対策の mitigatesStepIds にも含まれません。防げない攻撃なら residualRisk で明示してください`,
        );
      }
    });
  }

  // ── ミニ問題
  const referencedQuiz = new Set(s.steps.flatMap((st) => (st.kind === 'quiz' ? [st.quizId] : [])));
  s.quizzes.forEach((q, i) => {
    const p = `quizzes[${i}]`;
    if (!referencedQuiz.has(q.id)) warn(p, `ミニ問題 "${q.id}" はどの確認ステップからも参照されていません`);
    switch (q.type) {
      case 'single': {
        checkUnique(q.choices.map((c) => c.id), `${p}.choices`, err);
        if (!q.choices.some((c) => c.id === q.answerId)) err(`${p}.answerId`, `正解 "${q.answerId}" が choices にありません`);
        break;
      }
      case 'multiple': {
        checkUnique(q.choices.map((c) => c.id), `${p}.choices`, err);
        if (q.answerIds.length === 0) err(`${p}.answerIds`, '正解を1つ以上指定してください');
        q.answerIds.forEach((a, j) => {
          if (!q.choices.some((c) => c.id === a)) err(`${p}.answerIds[${j}]`, `正解 "${a}" が choices にありません`);
        });
        break;
      }
      case 'order': {
        checkUnique(q.items.map((c) => c.id), `${p}.items`, err);
        const items = q.items.map((c) => c.id).sort().join(',');
        const ans = [...q.answerOrder].sort().join(',');
        if (items !== ans) err(`${p}.answerOrder`, 'answerOrder は items の id をちょうど1回ずつ並べたものにしてください');
        if (q.items.map((c) => c.id).join(',') === q.answerOrder.join(',')) {
          warn(`${p}.items`, 'items の表示順が正解と同じです（並べ替える意味がありません）');
        }
        break;
      }
      case 'node': {
        if (q.answerNodeIds.length === 0) err(`${p}.answerNodeIds`, '正解のノードを1つ以上指定してください');
        q.answerNodeIds.forEach((id, j) => refNode(id, `${p}.answerNodeIds[${j}]`));
        q.candidateNodeIds?.forEach((id, j) => refNode(id, `${p}.candidateNodeIds[${j}]`));
        if (q.candidateNodeIds) {
          q.answerNodeIds.forEach((id, j) => {
            if (!q.candidateNodeIds?.includes(id)) err(`${p}.answerNodeIds[${j}]`, `正解 "${id}" が candidateNodeIds に含まれていません`);
          });
        }
        break;
      }
    }
  });

  // ── 文面のルール（8章）
  forEachText(s, (text, path) => {
    for (const phrase of FORBIDDEN_PHRASES) {
      if (text.includes(phrase)) err(path, `「${phrase}…」という表現は使わないでください（8章：「完全に防げる」とは書かない）`);
    }
  });
  forEachExplanation(s, (ex, mode, path) => {
    const limit = LENGTH_LIMITS[mode];
    (['conclusion', 'mechanism', 'caution'] as const).forEach((k) => {
      const len = [...ex[k]].length;
      if (len > limit) warn(`${path}.${mode}.${k}`, `${len}字（${mode === 'beginner' ? '初学者' : '深掘り'}モードの目安は${limit}字程度）`);
    });
  });

  return issues;
}

/** index.json の1件とシナリオ本体の一致を確認する */
export function checkIndexEntry(entry: ScenarioIndexEntry, s: Scenario): Issue[] {
  const issues: Issue[] = [];
  const p = `index[${entry.id}]`;
  const mismatch = (field: string, a: unknown, b: unknown) =>
    issues.push({ severity: 'error', path: `${p}.${field}`, message: `index.json（${String(a)}）とシナリオ本体（${String(b)}）が一致しません` });
  if (entry.id !== s.id) mismatch('id', entry.id, s.id);
  if (entry.theme !== s.theme) mismatch('theme', entry.theme, s.theme);
  if (entry.title !== s.title) mismatch('title', entry.title, s.title);
  if (entry.estimatedMinutes !== s.estimatedMinutes) mismatch('estimatedMinutes', entry.estimatedMinutes, s.estimatedMinutes);
  if ([...entry.levels].sort().join(',') !== [...s.levels].sort().join(',')) mismatch('levels', entry.levels, s.levels);
  if ((entry.difficulty ?? 'standard') !== (s.difficulty ?? 'standard')) mismatch('difficulty', entry.difficulty ?? 'standard', s.difficulty ?? 'standard');
  const base = entry.file.split('/').pop() ?? '';
  if (!base.startsWith(`${s.id}-`) && base !== `${s.id}.json`) {
    issues.push({ severity: 'error', path: `${p}.file`, message: `ファイル名 "${base}" はシナリオID "${s.id}" で始めてください` });
  }
  return issues;
}

// ─────────────────────────────────────────────

function checkUnique(ids: string[], path: string, err: (p: string, m: string) => void) {
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length > 0) err(path, `ID が重複しています：${[...new Set(dup)].join(', ')}`);
}

function forEachModalText(t: ModalText | undefined, path: string, fn: (text: string, path: string) => void) {
  if (!t) return;
  fn(t.beginner, `${path}.beginner`);
  fn(t.deep, `${path}.deep`);
}

function forEachExplanation(s: Scenario, fn: (ex: Explanation, mode: 'beginner' | 'deep', path: string) => void) {
  const visit = (me: ModalExplanation, path: string) => {
    fn(me.beginner, 'beginner', path);
    fn(me.deep, 'deep', path);
  };
  s.steps.forEach((st, i) => visit(st.explanation, `steps[${i}].explanation`));
  s.quizzes.forEach((q, i) => visit(q.explanation, `quizzes[${i}].explanation`));
}

function forEachText(s: Scenario, fn: (text: string, path: string) => void) {
  forEachExplanation(s, (ex, mode, path) => {
    fn(ex.conclusion, `${path}.${mode}.conclusion`);
    fn(ex.mechanism, `${path}.${mode}.mechanism`);
    fn(ex.caution, `${path}.${mode}.caution`);
  });
  s.diagram.nodes.forEach((n, i) => forEachModalText(n.role, `diagram.nodes[${i}].role`, fn));
  s.diagram.edges.forEach((e, i) => forEachModalText(e.description, `diagram.edges[${i}].description`, fn));
  s.steps.forEach((st, i) => {
    if (st.kind === 'attack') forEachModalText(st.residualRisk, `steps[${i}].residualRisk`, fn);
  });
  s.countermeasures.forEach((c, i) => {
    forEachModalText(c.summary, `countermeasures[${i}].summary`, fn);
    forEachModalText(c.businessImpact, `countermeasures[${i}].businessImpact`, fn);
    forEachModalText(c.residualRisk, `countermeasures[${i}].residualRisk`, fn);
  });
  s.keyPoints.forEach((k, i) => fn(k, `keyPoints[${i}]`));
}
