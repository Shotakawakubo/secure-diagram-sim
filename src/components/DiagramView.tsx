import type { Diagram, DiagramNode, StepKind } from '../types/scenario';

/**
 * 構成図の描画（F-02 の土台）。Phase 0 では静的な描画とステップ単位のハイライトのみ。
 * ズーム・パン、攻撃アニメーション、対策による遮断表示は Phase 1 で追加する。
 */
export interface DiagramViewProps {
  diagram: Diagram;
  highlightNodeIds?: string[];
  highlightEdgeIds?: string[];
  /** ハイライトの色分けに使う（説明=青、攻撃=赤 など） */
  stepKind?: StepKind;
}

const NODE_W = 120;
const NODE_H = 52;

const KIND_ICON: Record<DiagramNode['kind'], string> = {
  attacker: '☠',
  user: '👤',
  pc: '🖥',
  server: '🗄',
  database: '🛢',
  firewall: '🧱',
  router: '⇄',
  vpn: '🚪',
  proxy: '↔',
  idp: '🔑',
  directory: '📇',
  mail: '✉',
  dns: '🌐',
  saas: '☁',
  other: '•',
};

export function DiagramView({ diagram, highlightNodeIds = [], highlightEdgeIds = [], stepKind = 'explain' }: DiagramViewProps) {
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));
  const tone = stepKind === 'attack' ? 'attack' : 'focus';

  return (
    <svg
      className="diagram"
      viewBox={`0 0 ${diagram.width} ${diagram.height}`}
      role="img"
      aria-label="構成図"
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
        </marker>
        <marker id="arrow-attack" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="arrow-head attack" />
        </marker>
      </defs>

      {diagram.zones.map((z) => (
        <g key={z.id} className={`zone zone-${z.kind}`}>
          <rect x={z.x} y={z.y} width={z.width} height={z.height} rx={10} />
          <text x={z.x + 12} y={z.y + 22} className="zone-label">
            {z.label}
          </text>
        </g>
      ))}

      {diagram.edges.map((e) => {
        const a = nodes.get(e.from);
        const b = nodes.get(e.to);
        if (!a || !b) return null;
        const [x1, y1] = clipToBox(b.x, b.y, a.x, a.y);
        const [x2, y2] = clipToBox(a.x, a.y, b.x, b.y);
        const on = highlightEdgeIds.includes(e.id);
        const order = highlightEdgeIds.indexOf(e.id);
        const label = e.label ?? [e.protocol, e.port].filter(Boolean).join(' ');
        return (
          <g key={e.id} className={`edge${on ? ` on ${tone}` : ''}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={on && tone === 'attack' ? 'url(#arrow-attack)' : 'url(#arrow)'} />
            <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 8} textAnchor="middle" className="edge-label">
              {on && tone === 'attack' ? `${order + 1}. ` : ''}
              {label}
            </text>
          </g>
        );
      })}

      {diagram.nodes.map((n) => {
        const on = highlightNodeIds.includes(n.id);
        return (
          <g key={n.id} className={`node${on ? ` on ${tone}` : ''}${n.isAsset ? ' asset' : ''}`}>
            <rect x={n.x - NODE_W / 2} y={n.y - NODE_H / 2} width={NODE_W} height={NODE_H} rx={8} />
            <text x={n.x} y={n.y - 4} textAnchor="middle" className="node-icon" aria-hidden="true">
              {KIND_ICON[n.kind]}
              {n.isAsset ? ' 🛡' : ''}
              {on && tone === 'attack' ? ' ⚠' : ''}
            </text>
            <text x={n.x} y={n.y + 16} textAnchor="middle" className="node-label">
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** (fx,fy) から (tx,ty) へ向かう線分が、(tx,ty) を中心とするノード矩形の縁と交わる点 */
function clipToBox(fx: number, fy: number, tx: number, ty: number): [number, number] {
  const dx = fx - tx;
  const dy = fy - ty;
  if (dx === 0 && dy === 0) return [tx, ty];
  const sx = Math.abs(dx) / (NODE_W / 2 + 6);
  const sy = Math.abs(dy) / (NODE_H / 2 + 6);
  const s = Math.max(sx, sy);
  return [tx + dx / s, ty + dy / s];
}
