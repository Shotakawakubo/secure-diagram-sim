import type { Scenario, StepKind } from '../types/scenario';
import type { DiagramState } from '../lib/playback';
import { DiagramView } from '../components/DiagramView';

/**
 * 図をクリックして機器・矢印を選ぶ（ステップの強調、対策の対象、問題の正解など）。
 * 表示は再生画面と同じ部品を使う。tone=attack では矢印に選んだ順の番号が付く。
 */
export function PickDiagram(props: {
  scenario: Scenario;
  nodeIds: string[];
  edgeIds: string[];
  tone: 'focus' | 'attack' | 'blocked';
  onToggleNode?(id: string): void;
  onToggleEdge?(id: string): void;
  /** 機器に付けるもう1種類の印（例：対策の対象＝鍵） */
  protectedNodeIds?: string[];
  caption: string;
}) {
  const { scenario, nodeIds, edgeIds, tone, onToggleNode, onToggleEdge, protectedNodeIds = [], caption } = props;
  const state: DiagramState = { nodes: {}, edges: {} };
  scenario.diagram.nodes.forEach((n) => {
    const on = nodeIds.includes(n.id);
    state.nodes[n.id] = { focus: on && tone !== 'attack', attacked: on && tone === 'attack', protected: protectedNodeIds.includes(n.id) };
  });
  scenario.diagram.edges.forEach((e) => {
    const i = edgeIds.indexOf(e.id);
    state.edges[e.id] = i < 0 ? { visual: 'normal' } : tone === 'attack' ? { visual: 'attack', attackOrder: i + 1 } : { visual: tone };
  });
  const kind: StepKind = tone === 'attack' ? 'attack' : 'explain';
  return (
    <div className="ed-pick">
      <p className="ed-hint">{caption}</p>
      <DiagramView
        diagram={scenario.diagram}
        state={state}
        stepKind={kind}
        reduceMotion
        onNodeActivate={onToggleNode}
        onEdgeActivate={onToggleEdge}
      />
    </div>
  );
}

export const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
