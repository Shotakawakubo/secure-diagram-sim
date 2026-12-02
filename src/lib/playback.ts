/**
 * ステップ再生時の表示状態の導出（F-04〜F-06、4章「表示ルール」）。
 * 画面から切り離した純粋関数にして、テストで検証する。
 */
import type { Countermeasure, Scenario, Step } from '../types/scenario';

export type EdgeVisual = 'normal' | 'focus' | 'attack' | 'blocked';

export interface NodeVisual {
  focus: boolean;
  /** 攻撃で侵害（赤の太枠と警告アイコン） */
  attacked: boolean;
  /** 対策を施した機器（緑の鍵アイコン） */
  protected: boolean;
}

export interface EdgeView {
  visual: EdgeVisual;
  /** 攻撃経路の順番（1始まり）。攻撃表示のときのみ */
  attackOrder?: number;
}

export interface DiagramState {
  nodes: Record<string, NodeVisual>;
  edges: Record<string, EdgeView>;
}

/** 対策パネルに並べる対策：現在位置までの対策ステップで提示されたもの（対策ステップ以降に表示） */
export function availableCountermeasures(s: Scenario, stepIndex: number): Countermeasure[] {
  const ids = new Set<string>();
  s.steps.slice(0, stepIndex + 1).forEach((st) => {
    if (st.kind === 'countermeasure') st.countermeasureIds.forEach((id) => ids.add(id));
  });
  return s.countermeasures.filter((c) => ids.has(c.id));
}

/** 選んだ対策で断ち切れる attack ステップの ID */
export function mitigatedStepIds(s: Scenario, selected: readonly string[]): Set<string> {
  const out = new Set<string>();
  s.countermeasures.filter((c) => selected.includes(c.id)).forEach((c) => c.mitigatesStepIds.forEach((id) => out.add(id)));
  return out;
}

export function attackSteps(s: Scenario): Extract<Step, { kind: 'attack' }>[] {
  return s.steps.filter((st): st is Extract<Step, { kind: 'attack' }> => st.kind === 'attack');
}

export function deriveDiagramState(s: Scenario, stepIndex: number, selectedCountermeasures: readonly string[]): DiagramState {
  const step = s.steps[stepIndex];
  const nodes: Record<string, NodeVisual> = {};
  const edges: Record<string, EdgeView> = {};
  s.diagram.nodes.forEach((n) => (nodes[n.id] = { focus: false, attacked: false, protected: false }));
  s.diagram.edges.forEach((e) => (edges[e.id] = { visual: 'normal' }));
  if (!step) return { nodes, edges };

  const available = availableCountermeasures(s, stepIndex);
  // パネルに出ていない対策は効かせない（戻る操作で対策前の攻撃を見直せるように）
  const active = available.filter((c) => selectedCountermeasures.includes(c.id));
  const blocked = new Set(active.flatMap((c) => c.blocksEdgeIds));
  const mitigated = mitigatedStepIds(s, active.map((c) => c.id));

  if (available.length > 0 && step.kind !== 'explain') {
    // 対策フェーズ：全攻撃経路を重ねて表示し、対策の効果を見せる
    let order = 0;
    for (const atk of attackSteps(s)) {
      const alive = !mitigated.has(atk.id);
      for (const id of atk.highlight.edgeIds) {
        const ev = edges[id];
        if (!ev) continue;
        if (blocked.has(id)) {
          ev.visual = 'blocked';
        } else if (alive) {
          if (ev.visual !== 'attack') ev.attackOrder = ++order;
          ev.visual = 'attack';
        }
      }
      if (alive) atk.highlight.nodeIds.forEach((id) => nodes[id] && (nodes[id].attacked = true));
    }
    step.highlight.nodeIds.forEach((id) => nodes[id] && (nodes[id].focus = true));
    step.highlight.edgeIds.forEach((id) => {
      const ev = edges[id];
      if (ev && ev.visual === 'normal') ev.visual = 'focus';
    });
  } else if (step.kind === 'attack') {
    step.highlight.edgeIds.forEach((id, i) => {
      const ev = edges[id];
      if (ev) {
        ev.visual = 'attack';
        ev.attackOrder = i + 1;
      }
    });
    step.highlight.nodeIds.forEach((id) => nodes[id] && (nodes[id].attacked = true));
  } else {
    step.highlight.nodeIds.forEach((id) => nodes[id] && (nodes[id].focus = true));
    step.highlight.edgeIds.forEach((id) => edges[id] && (edges[id].visual = 'focus'));
  }

  active.forEach((c) => c.targetNodeIds.forEach((id) => nodes[id] && (nodes[id].protected = true)));
  return { nodes, edges };
}
