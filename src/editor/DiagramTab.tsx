import { useState } from 'react';
import type { NodeKind, ZoneKind } from '../types/scenario';
import { KIND_ICON } from '../components/DiagramView';
import {
  NODE_KIND_LABEL,
  ZONE_KIND_LABEL,
  addEdge,
  addNode,
  allIds,
  newId,
  addZone,
  moveNode,
  removeEdge,
  removeNode,
  removeZone,
  threeColumnZones,
  updateEdge,
  updateNode,
  updateZone,
} from '../lib/editor';
import type { DraftApi } from './useDraft';
import { DiagramCanvas, type CanvasMode } from './DiagramCanvas';
import { ItemTools, ModalTextFields, StringListField, TextField } from './fields';

const NODE_KINDS = Object.keys(NODE_KIND_LABEL) as NodeKind[];
const ZONE_KINDS = Object.keys(ZONE_KIND_LABEL) as ZoneKind[];

export function DiagramTab({ api, focusId }: { api: DraftApi; focusId?: string }) {
  const { draft, setScenario } = api;
  const s = draft.scenario;
  const [selected, setSelected] = useState<string | null>(focusId ?? null);
  const [mode, setMode] = useState<CanvasMode>('select');

  const zone = s.diagram.zones.find((z) => z.id === selected);
  const node = s.diagram.nodes.find((n) => n.id === selected);
  const edge = s.diagram.edges.find((e) => e.id === selected);
  const nodeLabel = (id: string) => s.diagram.nodes.find((n) => n.id === id)?.label || id;

  // 新しい部品の ID は、更新の前に今の状態から決めておく（作ったものをすぐ選ぶため）
  const add = (kind: NodeKind) => {
    const id = newId('n', allIds(s));
    setScenario((x) => addNode(x, kind, id).scenario);
    setSelected(id);
    setMode('select');
  };

  return (
    <div className="ed-diagram">
      <div className="ed-toolbar" role="toolbar" aria-label="構成図の道具">
        <div className="ed-seg" role="radiogroup" aria-label="操作">
          <button type="button" role="radio" aria-checked={mode === 'select'} onClick={() => setMode('select')}>
            ✋ 選ぶ・動かす
          </button>
          <button type="button" role="radio" aria-checked={mode === 'connect'} onClick={() => setMode('connect')} disabled={s.diagram.nodes.length < 2}>
            ➜ 矢印をつなぐ
          </button>
        </div>
        <details className="ed-palette">
          <summary>＋ 機器を追加</summary>
          <div className="ed-palette-grid">
            {NODE_KINDS.map((k) => (
              <button key={k} type="button" onClick={(e) => { add(k); (e.currentTarget.closest('details') as HTMLDetailsElement).open = false; }}>
                <span aria-hidden="true">{KIND_ICON[k]}</span> {NODE_KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </details>
        <button
          type="button"
          onClick={() => {
            const id = newId('z', allIds(s));
            setScenario((x) => addZone(x, id).scenario);
            setSelected(id);
          }}
        >
          ＋ ゾーンを追加
        </button>
        <button
          type="button"
          onClick={() => {
            if (s.diagram.zones.length > 0 && !window.confirm('ゾーンを「インターネット／境界／サーバー」の3列に置き換えますか？（機器はそのまま残ります）')) return;
            setScenario((x) => {
              const zones = threeColumnZones();
              return updateZone({ ...x, diagram: { ...x.diagram, zones } }, zones[0]!.id, (z) => z);
            });
          }}
        >
          ゾーンを3列に並べる
        </button>
      </div>

      <DiagramCanvas
        scenario={s}
        selectedId={selected}
        mode={mode}
        onSelect={setSelected}
        onMove={(id, x, y) => setScenario((sc) => moveNode(sc, id, x, y), `move:${id}`)}
        onConnect={(from, to) => {
          const id = newId('e', allIds(s));
          setScenario((x) => addEdge(x, from, to, id).scenario);
          setSelected(id);
          setMode('select');
        }}
      />

      <section className="ed-props" aria-label="選んだものの設定">
        {!zone && !node && !edge && (
          <p className="muted">
            図の機器・矢印・ゾーンを選ぶと、ここで名前や説明を編集できます。まず「＋ 機器を追加」で機器を置き、「➜ 矢印をつなぐ」で通信や攻撃の通り道を作ってください。
          </p>
        )}

        {zone && (
          <div className="ed-form">
            <h3>ゾーン</h3>
            <TextField label="名前" value={zone.label} required onChange={(label) => setScenario((x) => updateZone(x, zone.id, (z) => ({ ...z, label })), `zone:${zone.id}:label`)} />
            <div className="ed-field">
              <label htmlFor="ed-zone-kind">種類（色が変わります）</label>
              <select id="ed-zone-kind" value={zone.kind} onChange={(e) => setScenario((x) => updateZone(x, zone.id, (z) => ({ ...z, kind: e.target.value as ZoneKind })))}>
                {ZONE_KINDS.map((k) => (
                  <option key={k} value={k}>{ZONE_KIND_LABEL[k]}</option>
                ))}
              </select>
            </div>
            <div className="ed-nums">
              {(['x', 'y', 'width', 'height'] as const).map((k) => (
                <label key={k}>
                  {{ x: '左端', y: '上端', width: '幅', height: '高さ' }[k]}
                  <input
                    type="number"
                    step={10}
                    value={zone[k]}
                    onChange={(e) => setScenario((x) => updateZone(x, zone.id, (z) => ({ ...z, [k]: Number(e.target.value) })), `zone:${zone.id}:${k}`)}
                  />
                </label>
              ))}
            </div>
            <p className="ed-hint">キャンバスの大きさは 幅{s.diagram.width} × 高さ{s.diagram.height} です。</p>
            <ItemTools deleteLabel="ゾーン" onDelete={() => { setScenario((x) => removeZone(x, zone.id)); setSelected(null); }} />
          </div>
        )}

        {node && (
          <div className="ed-form">
            <h3>
              <span aria-hidden="true">{KIND_ICON[node.kind]} </span>機器
            </h3>
            <div className="ed-two">
              <TextField label="名前" value={node.label} required onChange={(label) => setScenario((x) => updateNode(x, node.id, (n) => ({ ...n, label })), `node:${node.id}:label`)} />
              <div className="ed-field">
                <label htmlFor="ed-node-kind">種類（アイコン）</label>
                <select id="ed-node-kind" value={node.kind} onChange={(e) => setScenario((x) => updateNode(x, node.id, (n) => ({ ...n, kind: e.target.value as NodeKind })))}>
                  {NODE_KINDS.map((k) => (
                    <option key={k} value={k}>{KIND_ICON[k]} {NODE_KIND_LABEL[k]}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="ed-check">
              <input type="checkbox" checked={node.isAsset} onChange={(e) => setScenario((x) => updateNode(x, node.id, (n) => ({ ...n, isAsset: e.target.checked })))} />
              守るべき資産（🛡 の印が付きます。シナリオに1つ以上必要です）
            </label>
            <p className="ed-hint">置き場所：{s.diagram.zones.find((z) => z.id === node.zoneId)?.label ?? '（ゾーンの外）'}（ドラッグした場所のゾーンに自動で入ります）</p>
            <ModalTextFields
              label="役割の説明（機器を選んだときに出ます）"
              value={node.role}
              onChange={(role) => setScenario((x) => updateNode(x, node.id, (n) => ({ ...n, role })), `node:${node.id}:role`)}
            />
            <StringListField
              label="関連する弱点（任意）"
              values={node.weaknesses ?? []}
              addLabel="弱点を追加"
              onChange={(weaknesses) => setScenario((x) => updateNode(x, node.id, (n) => ({ ...n, weaknesses })), `node:${node.id}:weak`)}
            />
            <ItemTools
              deleteLabel="機器"
              onDelete={() => {
                setScenario((x) => removeNode(x, node.id));
                setSelected(null);
              }}
            />
            <p className="ed-hint">機器を削除すると、つながっている矢印も一緒に消えます。</p>
          </div>
        )}

        {edge && (
          <div className="ed-form">
            <h3>矢印：{nodeLabel(edge.from)} → {nodeLabel(edge.to)}</h3>
            <div className="ed-two">
              <TextField
                label="通信の種類"
                required
                value={edge.protocol}
                placeholder="例：HTTPS、SMB、メール"
                onChange={(protocol) => setScenario((x) => updateEdge(x, edge.id, (e) => ({ ...e, protocol })), `edge:${edge.id}:protocol`)}
              />
              <TextField
                label="ポート（任意）"
                width="short"
                value={edge.port ?? ''}
                placeholder="例：443/TCP"
                onChange={(port) => setScenario((x) => updateEdge(x, edge.id, (e) => ({ ...e, port })), `edge:${edge.id}:port`)}
              />
            </div>
            <TextField
              label="図に出す短いラベル（任意。空なら通信の種類とポート）"
              value={edge.label ?? ''}
              placeholder="例：盗んだパスワード"
              onChange={(label) => setScenario((x) => updateEdge(x, edge.id, (e) => ({ ...e, label })), `edge:${edge.id}:label`)}
            />
            <ModalTextFields
              label="説明（矢印を選んだときに出ます。任意）"
              value={edge.description ?? { beginner: '', deep: '' }}
              onChange={(description) => setScenario((x) => updateEdge(x, edge.id, (e) => ({ ...e, description })), `edge:${edge.id}:desc`)}
            />
            <div className="ed-tools">
              <button type="button" onClick={() => setScenario((x) => updateEdge(x, edge.id, (e) => ({ ...e, from: e.to, to: e.from })))}>
                ⇄ 向きを逆にする
              </button>
            </div>
            <ItemTools
              deleteLabel="矢印"
              onDelete={() => {
                setScenario((x) => removeEdge(x, edge.id));
                setSelected(null);
              }}
            />
          </div>
        )}
      </section>
    </div>
  );
}
