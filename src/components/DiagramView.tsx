import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Diagram, DiagramNode, StepKind } from '../types/scenario';
import type { DiagramState } from '../lib/playback';

/**
 * 構成図ビューア（F-02, F-03, F-05, F-06）。外部ライブラリを使わず SVG で描く。
 * 状態の区別は色だけに頼らず、アイコン（盾・警告・鍵）、線種（実線・破線）、テキスト（番号・×）でも示す。
 */
export interface DiagramViewProps {
  diagram: Diagram;
  state: DiagramState;
  stepKind: StepKind;
  reduceMotion: boolean;
  /** 詳細表示中のノード/エッジ */
  selectedId?: string | null;
  /** ノード選択問題で選んだノード */
  pickedNodeIds?: string[];
  /** ノード選択問題の候補（指定時は候補以外を薄く表示） */
  pickableNodeIds?: string[] | null;
  onNodeActivate?(id: string): void;
  onEdgeActivate?(id: string): void;
}

const NODE_W = 150;
const NODE_H = 58;
const MIN_SCALE = 1;
const MAX_SCALE = 3;

export const KIND_ICON: Record<DiagramNode['kind'], string> = {
  attacker: '☠',
  user: '👤',
  pc: '💻',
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

interface View {
  x: number;
  y: number;
  scale: number;
}

export function DiagramView(props: DiagramViewProps) {
  const { diagram, state, stepKind, reduceMotion, selectedId, pickedNodeIds = [], pickableNodeIds, onNodeActivate, onEdgeActivate } = props;
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ px: number; py: number; vx: number; vy: number; id: number } | null>(null);
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));

  const vw = diagram.width / view.scale;
  const vh = diagram.height / view.scale;

  const clamp = (v: View): View => {
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale));
    const w = diagram.width / scale;
    const h = diagram.height / scale;
    return { scale, x: Math.min(diagram.width - w, Math.max(0, v.x)), y: Math.min(diagram.height - h, Math.max(0, v.y)) };
  };

  const zoomAt = (factor: number, cx = view.x + vw / 2, cy = view.y + vh / 2) => {
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const w = diagram.width / scale;
      const h = diagram.height / scale;
      const rx = (cx - v.x) / (diagram.width / v.scale);
      const ry = (cy - v.y) / (diagram.height / v.scale);
      return clamp({ scale, x: cx - rx * w, y: cy - ry * h });
    });
  };

  // Ctrl/⌘ + ホイール（トラックパッドのピンチを含む）でズーム。通常のホイールはページのスクロールに使う
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setView((v) => {
        const w = diagram.width / v.scale;
        const h = diagram.height / v.scale;
        const cx = v.x + ((e.clientX - rect.left) / rect.width) * w;
        const cy = v.y + ((e.clientY - rect.top) / rect.height) * h;
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
        const nw = diagram.width / scale;
        const nh = diagram.height / scale;
        const x = Math.min(diagram.width - nw, Math.max(0, cx - ((cx - v.x) / w) * nw));
        const y = Math.min(diagram.height - nh, Math.max(0, cy - ((cy - v.y) / h) * nh));
        return { scale, x, y };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [diagram.width, diagram.height]);

  // 背景のドラッグでパン（ノード・エッジ上ではクリックを優先）
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (view.scale === 1) return;
    if ((e.target as Element).closest('.node, .edge')) return;
    drag.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = ((e.clientX - d.px) / rect.width) * vw;
    const dy = ((e.clientY - d.py) / rect.height) * vh;
    setView((v) => clamp({ ...v, x: d.vx - dx, y: d.vy - dy }));
  };
  const endDrag = () => (drag.current = null);

  const activateKeys = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  const attackTone = stepKind === 'attack' || Object.values(state.edges).some((e) => e.visual === 'attack');

  return (
    <div className={`diagram-wrap kind-${stepKind}`}>
      <div className="zoom-controls" role="group" aria-label="構成図の拡大縮小">
        <button type="button" onClick={() => zoomAt(1.3)} aria-label="拡大" disabled={view.scale >= MAX_SCALE}>＋</button>
        <button type="button" onClick={() => zoomAt(1 / 1.3)} aria-label="縮小" disabled={view.scale <= MIN_SCALE}>－</button>
        <button type="button" onClick={() => setView({ x: 0, y: 0, scale: 1 })} disabled={view.scale === 1}>全体</button>
      </div>
      <div className="diagram-scroll">
      <svg
        ref={svgRef}
        className={`diagram${view.scale > 1 ? ' pannable' : ''}`}
        viewBox={`${view.x} ${view.y} ${vw} ${vh}`}
        role="group"
        aria-label="構成図。ノードと通信経路を選ぶと詳細が表示されます"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <defs>
          {(['normal', 'focus', 'attack', 'blocked'] as const).map((k) => (
            <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className={`arrow-head ${k}`} />
            </marker>
          ))}
        </defs>

        {diagram.zones.map((z) => (
          <g key={z.id} className={`zone zone-${z.kind}`}>
            <rect x={z.x} y={z.y} width={z.width} height={z.height} rx={10} />
            <text x={z.x + 12} y={z.y + 22} className="zone-label">{z.label}</text>
          </g>
        ))}

        {diagram.edges.map((e) => {
          const a = nodes.get(e.from);
          const b = nodes.get(e.to);
          if (!a || !b) return null;
          const [x1, y1] = clipToBox(b.x, b.y, a.x, a.y);
          const [x2, y2] = clipToBox(a.x, a.y, b.x, b.y);
          const ev = state.edges[e.id] ?? { visual: 'normal' as const };
          const label = e.label ?? [e.protocol, e.port].filter(Boolean).join(' ');
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const animate = ev.visual === 'attack' && !reduceMotion;
          const statusText =
            ev.visual === 'attack' ? `攻撃経路${ev.attackOrder ? ` ${ev.attackOrder}番目` : ''}` : ev.visual === 'blocked' ? '対策で遮断' : ev.visual === 'focus' ? '注目' : '';
          return (
            <g
              key={e.id}
              className={`edge ${ev.visual}${selectedId === e.id ? ' selected' : ''}`}
              tabIndex={0}
              role="button"
              aria-label={`${a.label}から${b.label}への通信 ${label}${statusText ? `（${statusText}）` : ''}`}
              onClick={() => onEdgeActivate?.(e.id)}
              onKeyDown={activateKeys(() => onEdgeActivate?.(e.id))}
            >
              <line className="hit" x1={x1} y1={y1} x2={x2} y2={y2} />
              <line
                className={`stroke${animate ? ' animate' : ''}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                markerEnd={`url(#arrow-${ev.visual})`}
                style={animate ? { animationDelay: `${((ev.attackOrder ?? 1) - 1) * 0.7}s` } : undefined}
              />
              {ev.visual === 'blocked' && (
                <text x={mx} y={my + 7} textAnchor="middle" className="block-mark" aria-hidden="true">✕</text>
              )}
              <text x={mx} y={my - 10} textAnchor="middle" className="edge-label" aria-hidden="true">
                {ev.visual === 'attack' && ev.attackOrder ? `${ev.attackOrder}. ` : ''}
                {label}
              </text>
            </g>
          );
        })}

        {diagram.nodes.map((n) => {
          const nv = state.nodes[n.id] ?? { focus: false, attacked: false, protected: false };
          const picked = pickedNodeIds.includes(n.id);
          const dimmed = pickableNodeIds ? !pickableNodeIds.includes(n.id) : false;
          const cls = [
            'node',
            nv.attacked ? 'attacked' : nv.focus ? 'focus' : '',
            n.isAsset ? 'asset' : '',
            selectedId === n.id ? 'selected' : '',
            picked ? 'picked' : '',
            dimmed ? 'dimmed' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const badges: { text: string; cls: string }[] = [
            ...(n.isAsset ? [{ text: '🛡 資産', cls: 'asset' }] : []),
            ...(nv.attacked && n.kind !== 'attacker' ? [{ text: '⚠ 攻撃', cls: 'attacked' }] : []),
            ...(nv.protected ? [{ text: '🔒 対策', cls: 'protected' }] : []),
          ];
          const status = [
            n.isAsset ? '守るべき資産' : '',
            nv.attacked ? '攻撃経路上' : nv.focus ? '注目' : '',
            nv.protected ? '対策済み' : '',
            picked ? '選択中' : '',
          ]
            .filter(Boolean)
            .join('、');
          const left = n.x - NODE_W / 2;
          const top = n.y - NODE_H / 2;
          return (
            <g
              key={n.id}
              className={cls}
              tabIndex={dimmed ? -1 : 0}
              role="button"
              aria-pressed={pickableNodeIds !== undefined && pickableNodeIds !== null ? picked : undefined}
              aria-label={`${n.label}${status ? `（${status}）` : ''}`}
              onClick={() => !dimmed && onNodeActivate?.(n.id)}
              onKeyDown={activateKeys(() => !dimmed && onNodeActivate?.(n.id))}
            >
              <rect x={left} y={top} width={NODE_W} height={NODE_H} rx={8} />
              <text x={left + 10} y={n.y + 7} className="node-icon" aria-hidden="true">{KIND_ICON[n.kind]}</text>
              <text x={n.x + 12} y={n.y + 5} textAnchor="middle" className="node-label" style={{ fontSize: labelSize(n.label) }} aria-hidden="true">{n.label}</text>
              {badges.map((b, i) => (
                <g key={b.cls} className={`node-badge ${b.cls}`} aria-hidden="true" transform={`translate(${left + i * 62}, ${top - 22})`}>
                  <rect width={58} height={19} rx={9.5} />
                  <text x={29} y={14} textAnchor="middle">{b.text}</text>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      </div>
      <p className="diagram-hint">
        {attackTone ? '赤い矢印＝攻撃経路（番号は進む順）、灰色の破線と✕＝対策で遮断。' : '青＝このステップで注目する機器・経路。'}
        機器や線を選ぶと詳細が出ます。Ctrl＋ホイールでも拡大できます。
      </p>
    </div>
  );
}

/** ノード名が枠に収まるよう、長い名前は文字を小さくする */
export function labelSize(label: string): number {
  const len = [...label].reduce((w, ch) => w + (ch.charCodeAt(0) < 0x2000 ? 0.6 : 1), 0);
  return Math.max(10.5, Math.min(15, (NODE_W - 44) / len));
}

/** (fx,fy) から (tx,ty) へ向かう線分が、(tx,ty) を中心とするノード矩形の縁と交わる点 */
export function clipToBox(fx: number, fy: number, tx: number, ty: number): [number, number] {
  const dx = fx - tx;
  const dy = fy - ty;
  if (dx === 0 && dy === 0) return [tx, ty];
  const sx = Math.abs(dx) / (NODE_W / 2 + 6);
  const sy = Math.abs(dy) / (NODE_H / 2 + 6);
  const s = Math.max(sx, sy);
  return [tx + dx / s, ty + dy / s];
}
