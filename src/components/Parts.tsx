import { useMemo, useState, type ReactNode } from 'react';
import type { DiagramEdge, DiagramNode, ExplainMode, Explanation, GlossaryEntry, Scenario, StepKind } from '../types/scenario';
import { useGlossaryEntries } from '../data/load';
import { buildMatchers, segmentText } from '../lib/glossary';
import { href } from '../lib/router';
import { useAppState } from '../state/AppState';
import { KIND_ICON } from './DiagramView';

export const KIND_LABEL: Record<StepKind, string> = {
  explain: '説明',
  attack: '攻撃',
  countermeasure: '対策',
  quiz: '確認',
};

export const KIND_ICON_TEXT: Record<StepKind, string> = {
  explain: 'ℹ',
  attack: '⚠',
  countermeasure: '🔒',
  quiz: '✎',
};

/** F-07：全画面共通の解説モード切替。設定は学習記録に保存される */
export function ModeToggle() {
  const { mode, setMode } = useAppState();
  const opt = (m: ExplainMode, label: string) => (
    <button type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
      {label}
    </button>
  );
  return (
    <div className="mode" role="group" aria-label="解説モード">
      {opt('beginner', '初学者')}
      {opt('deep', '深掘り')}
    </div>
  );
}

/**
 * 3段構成の解説（8章）。本文中の用語は初出だけ用語集へのリンクにする（F-10）。
 * 解説が切り替わったら開いている用語を閉じるため、呼び出し側で key を付けること。
 */
export function ExplanationView({ ex, compact = false }: { ex: Explanation; compact?: boolean }) {
  const H = compact ? 'h4' : 'h3';
  const entries = useGlossaryEntries();
  const matchers = useMemo(() => buildMatchers(entries), [entries]);
  const [open, setOpen] = useState<GlossaryEntry | null>(null);

  const linked = new Set<string>();
  const rich = (text: string): ReactNode[] =>
    segmentText(text, matchers, linked).map((s, i) =>
      'entry' in s ? (
        <button
          key={i}
          type="button"
          className="gloss"
          aria-expanded={open?.term === s.entry.term}
          aria-label={`${s.text}（用語の説明を${open?.term === s.entry.term ? '閉じる' : '開く'}）`}
          onClick={() => setOpen((o) => (o?.term === s.entry.term ? null : s.entry))}
        >
          {s.text}
        </button>
      ) : (
        <span key={i}>{s.text}</span>
      ),
    );

  return (
    <div className="explanation">
      <H>結論・ポイント</H>
      <p>{rich(ex.conclusion)}</p>
      <H>なぜそうなるか</H>
      <p>{rich(ex.mechanism)}</p>
      <H>注意点・残存リスク</H>
      <p>{rich(ex.caution)}</p>
      {open && <GlossaryCard entry={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** 用語の説明カード（本文中の用語を選んだときに出す） */
export function GlossaryCard({ entry, onClose }: { entry: GlossaryEntry; onClose(): void }) {
  const { mode } = useAppState();
  return (
    <aside className="gloss-card" role="note" aria-label={`用語：${entry.term}`}>
      <button type="button" className="close" onClick={onClose} aria-label="用語の説明を閉じる">✕</button>
      <p className="gloss-term">
        {entry.term}
        <span className="muted small full-name">{entry.fullName}</span>
      </p>
      <p>{entry[mode]}</p>
      <a className="small" href={href.glossary(entry.term)}>用語集で見る</a>
    </aside>
  );
}

/** F-03：ノード/エッジの詳細 */
export function DetailBox({ scenario, id, onClose }: { scenario: Scenario; id: string; onClose(): void }) {
  const { mode } = useAppState();
  const node = scenario.diagram.nodes.find((n) => n.id === id);
  const edge = scenario.diagram.edges.find((e) => e.id === id);
  if (!node && !edge) return null;
  return (
    <section className="detail" aria-label="詳細">
      <button type="button" className="close" onClick={onClose} aria-label="詳細を閉じる">✕</button>
      {node ? <NodeDetail node={node} mode={mode} scenario={scenario} /> : <EdgeDetail edge={edge!} mode={mode} scenario={scenario} />}
    </section>
  );
}

function NodeDetail({ node, mode, scenario }: { node: DiagramNode; mode: ExplainMode; scenario: Scenario }) {
  const zone = scenario.diagram.zones.find((z) => z.id === node.zoneId);
  const related = scenario.diagram.edges.filter((e) => e.from === node.id || e.to === node.id);
  const label = (id: string) => scenario.diagram.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    <>
      <p className="detail-title">
        <span aria-hidden="true">{KIND_ICON[node.kind]} </span>
        {node.label}
        {node.isAsset && <span className="tag asset">🛡 守るべき資産</span>}
      </p>
      <p className="muted small">配置：{zone?.label}</p>
      <p>{node.role[mode]}</p>
      {related.length > 0 && (
        <>
          <h4>通信（プロトコル/ポート）</h4>
          <ul>
            {related.map((e) => (
              <li key={e.id}>
                {label(e.from)} → {label(e.to)}：{e.protocol}
                {e.port ? ` ${e.port}` : ''}
              </li>
            ))}
          </ul>
        </>
      )}
      {node.weaknesses && node.weaknesses.length > 0 && (
        <>
          <h4>関連する弱点</h4>
          <ul>{node.weaknesses.map((w) => <li key={w}>{w}</li>)}</ul>
        </>
      )}
    </>
  );
}

function EdgeDetail({ edge, mode, scenario }: { edge: DiagramEdge; mode: ExplainMode; scenario: Scenario }) {
  const label = (id: string) => scenario.diagram.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    <>
      <p className="detail-title">
        {label(edge.from)} → {label(edge.to)}
      </p>
      <p>
        <span className="tag">{edge.protocol}</span>
        {edge.port && <span className="tag">{edge.port}</span>}
      </p>
      {edge.description && <p>{edge.description[mode]}</p>}
    </>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export const THEME_LABEL: Record<Scenario['theme'], string> = {
  A: 'リモートワーク・VPN・ゼロトラスト',
  B: 'Web公開・DMZ・TLS/PKI',
  C: '認証基盤・権限・横展開',
  D: 'DNS・メール・外部連携',
  E: 'インシデント初動・ログ',
};
