import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Scenario } from '../types/scenario';
import { KIND_ICON, clipToBox, labelSize } from '../components/DiagramView';
import { NODE_H, NODE_W } from '../lib/editor';

export type CanvasMode = 'select' | 'connect';

/**
 * 作成画面の構成図キャンバス。機器はドラッグ（または矢印キー）で動かし、
 * 「矢印をつなぐ」モードでは機器を2つ順に選ぶと矢印ができる。
 */
export function DiagramCanvas(props: {
  scenario: Scenario;
  selectedId: string | null;
  mode: CanvasMode;
  onSelect(id: string | null): void;
  onMove(id: string, x: number, y: number): void;
  onConnect(from: string, to: string): void;
}) {
  const { scenario, selectedId, mode, onSelect, onMove, onConnect } = props;
  const { diagram } = scenario;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; pointer: number; moved: boolean } | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));
  const pending = mode === 'connect' ? connectFrom : null;

  const toSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };

  const pickNode = (id: string) => {
    if (mode === 'connect') {
      if (!pending) {
        setConnectFrom(id);
        onSelect(id);
      } else if (pending !== id) {
        onConnect(pending, id);
        setConnectFrom(null);
      } else {
        setConnectFrom(null);
      }
      return;
    }
    onSelect(id);
  };

  const onNodeDown = (e: PointerEvent<SVGGElement>, id: string) => {
    if (mode !== 'select') return;
    const n = nodes.get(id);
    if (!n) return;
    const p = toSvg(e.clientX, e.clientY);
    drag.current = { id, dx: p.x - n.x, dy: p.y - n.y, pointer: e.pointerId, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
    onSelect(id);
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = toSvg(e.clientX, e.clientY);
    if (pending) setHover(p);
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    d.moved = true;
    onMove(d.id, p.x - d.dx, p.y - d.dy);
  };
  const endDrag = () => {
    drag.current = null;
  };

  const onNodeKey = (e: KeyboardEvent<SVGGElement>, id: string) => {
    const n = nodes.get(id);
    if (!n) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickNode(id);
      return;
    }
    const step = e.shiftKey ? 50 : 10;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const dlt = delta[e.key];
    if (dlt && mode === 'select') {
      e.preventDefault();
      onMove(id, n.x + dlt[0], n.y + dlt[1]);
    }
  };

  const from = pending ? nodes.get(pending) : undefined;

  return (
    <div className={`ed-canvas mode-${mode}`}>
      <svg
        ref={svgRef}
        className="diagram"
        viewBox={`0 0 ${diagram.width} ${diagram.height}`}
        role="group"
        aria-label="構成図の編集。機器を選んでドラッグ、または矢印キーで動かします"
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            onSelect(null);
            setConnectFrom(null);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setConnectFrom(null);
        }}
      >
        <defs>
          {(['normal', 'focus'] as const).map((k) => (
            <marker key={k} id={`ed-arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className={`arrow-head ${k}`} />
            </marker>
          ))}
          <pattern id="ed-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" className="ed-grid-line" />
          </pattern>
        </defs>
        <rect x={0} y={0} width={diagram.width} height={diagram.height} fill="url(#ed-grid)" pointerEvents="none" />

        {diagram.zones.map((z) => (
          <g
            key={z.id}
            className={`zone zone-${z.kind}${selectedId === z.id ? ' ed-selected' : ''}`}
            onPointerDown={(e) => {
              if (mode !== 'select') return;
              e.stopPropagation();
              onSelect(z.id);
            }}
          >
            <rect x={z.x} y={z.y} width={z.width} height={z.height} rx={10} />
            <text x={z.x + 12} y={z.y + 22} className="zone-label">{z.label || '（名前なし）'}</text>
          </g>
        ))}

        {diagram.edges.map((e) => {
          const a = nodes.get(e.from);
          const b = nodes.get(e.to);
          if (!a || !b) return null;
          const [x1, y1] = clipToBox(b.x, b.y, a.x, a.y);
          const [x2, y2] = clipToBox(a.x, a.y, b.x, b.y);
          const sel = selectedId === e.id;
          const label = e.label || [e.protocol, e.port].filter(Boolean).join(' ') || '（未入力）';
          return (
            <g
              key={e.id}
              className={`edge ${sel ? 'focus selected' : 'normal'}`}
              tabIndex={0}
              role="button"
              aria-label={`矢印：${a.label} から ${b.label}（${label}）`}
              onPointerDown={(ev) => {
                ev.stopPropagation();
                if (mode === 'select') onSelect(e.id);
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onSelect(e.id);
                }
              }}
            >
              <line className="hit" x1={x1} y1={y1} x2={x2} y2={y2} />
              <line className="stroke" x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#ed-arrow-${sel ? 'focus' : 'normal'})`} />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 10} textAnchor="middle" className="edge-label" aria-hidden="true">
                {label}
              </text>
            </g>
          );
        })}

        {from && hover && <line className="ed-rubber" x1={from.x} y1={from.y} x2={hover.x} y2={hover.y} />}

        {diagram.nodes.map((n) => {
          const left = n.x - NODE_W / 2;
          const top = n.y - NODE_H / 2;
          const cls = ['node', n.isAsset ? 'asset' : '', selectedId === n.id ? 'selected focus' : '', pending === n.id ? 'ed-from' : ''].filter(Boolean).join(' ');
          return (
            <g
              key={n.id}
              className={cls}
              tabIndex={0}
              role="button"
              aria-label={`機器：${n.label}${mode === 'connect' ? (pending ? '（ここへ矢印をつなぐ）' : '（ここから矢印をつなぐ）') : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onNodeDown(e, n.id);
              }}
              onClick={() => mode === 'connect' && pickNode(n.id)}
              onKeyDown={(e) => onNodeKey(e, n.id)}
            >
              <rect x={left} y={top} width={NODE_W} height={NODE_H} rx={8} />
              <text x={left + 10} y={n.y + 7} className="node-icon" aria-hidden="true">{KIND_ICON[n.kind]}</text>
              <text x={n.x + 12} y={n.y + 5} textAnchor="middle" className="node-label" style={{ fontSize: labelSize(n.label || '？') }} aria-hidden="true">
                {n.label || '（名前なし）'}
              </text>
              {n.isAsset && (
                <g className="node-badge asset" aria-hidden="true" transform={`translate(${left}, ${top - 22})`}>
                  <rect width={58} height={19} rx={9.5} />
                  <text x={29} y={14} textAnchor="middle">🛡 資産</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <p className="diagram-hint" aria-live="polite">
        {mode === 'connect'
          ? pending
            ? `「${nodes.get(pending)?.label}」から矢印を出します。つなぐ先の機器を選んでください（Escでやめる）。`
            : '矢印の出発点になる機器を選んでください。攻撃や通信が「出ていく側」です。'
          : '機器はドラッグで動かせます（選んで矢印キーでも動きます。Shiftを押すと大きく動きます）。'}
      </p>
    </div>
  );
}
