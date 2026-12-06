import { useId, type ReactNode } from 'react';
import type { Explanation, ModalExplanation, ModalText } from '../types/scenario';
import { LENGTH_LIMITS } from '../lib/scenarioChecks';

/** 1行の入力欄 */
export function TextField(props: {
  label: string;
  value: string;
  onChange(v: string): void;
  hint?: string;
  placeholder?: string;
  width?: 'short' | 'full';
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className={`ed-field${props.width === 'short' ? ' short' : ''}`}>
      <label htmlFor={id}>
        {props.label}
        {props.required && <span className="ed-req">必須</span>}
      </label>
      <input id={id} type="text" value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} />
      {props.hint && <p className="ed-hint">{props.hint}</p>}
    </div>
  );
}

/** 複数行の入力欄。limit を渡すと文字数を表示し、超えたら知らせる */
export function TextArea(props: { label: ReactNode; value: string; onChange(v: string): void; limit?: number; rows?: number; placeholder?: string; hint?: string }) {
  const id = useId();
  const len = [...props.value].length;
  const over = props.limit !== undefined && len > props.limit;
  return (
    <div className="ed-field">
      <label htmlFor={id}>{props.label}</label>
      <textarea id={id} rows={props.rows ?? 2} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} aria-invalid={over || undefined} />
      <p className={`ed-hint${over ? ' over' : ''}`}>
        {props.hint}
        {props.limit !== undefined && (
          <span className="ed-count">
            {len} / {props.limit}字{over ? '（目安を超えています）' : ''}
          </span>
        )}
      </p>
    </div>
  );
}

/** 初学者向け・深掘りの2つの文章 */
export function ModalTextFields({ label, value, onChange, hint }: { label: string; value: ModalText; onChange(v: ModalText): void; hint?: string }) {
  return (
    <fieldset className="ed-group">
      <legend>{label}</legend>
      {hint && <p className="ed-hint">{hint}</p>}
      <div className="ed-two">
        <TextArea label="初学者向け" value={value.beginner} onChange={(v) => onChange({ ...value, beginner: v })} />
        <TextArea label="深掘り" value={value.deep} onChange={(v) => onChange({ ...value, deep: v })} />
      </div>
    </fieldset>
  );
}

const PARTS: { key: keyof Explanation; label: string; hint: string }[] = [
  { key: 'conclusion', label: '結論・ポイント', hint: 'このステップで一番伝えたいこと' },
  { key: 'mechanism', label: 'なぜそうなるか', hint: '仕組みや通り道（例：攻撃者 → VPN装置 → サーバー）' },
  { key: 'caution', label: '注意点・残存リスク', hint: '現場で気をつけること、残る危険' },
];

/** 3段構成の解説を、初学者向け・深掘りの2列で入力する */
export function ExplanationFields({ value, onChange }: { value: ModalExplanation; onChange(v: ModalExplanation): void }) {
  return (
    <fieldset className="ed-group">
      <legend>解説</legend>
      <p className="ed-hint">初学者向けは1つ{LENGTH_LIMITS.beginner}字、深掘りは{LENGTH_LIMITS.deep}字が目安です。「完全に防げる」とは書きません。</p>
      {PARTS.map((p) => (
        <div key={p.key} className="ed-two">
          <TextArea
            label={`初学者：${p.label}`}
            hint={p.hint}
            limit={LENGTH_LIMITS.beginner}
            value={value.beginner[p.key]}
            onChange={(v) => onChange({ ...value, beginner: { ...value.beginner, [p.key]: v } })}
          />
          <TextArea
            label={`深掘り：${p.label}`}
            limit={LENGTH_LIMITS.deep}
            value={value.deep[p.key]}
            onChange={(v) => onChange({ ...value, deep: { ...value.deep, [p.key]: v } })}
          />
        </div>
      ))}
    </fieldset>
  );
}

/** 文字列のリスト（ポイント、弱点など） */
export function StringListField({ label, values, onChange, addLabel, hint }: { label: string; values: string[]; onChange(v: string[]): void; addLabel: string; hint?: string }) {
  return (
    <fieldset className="ed-group">
      <legend>{label}</legend>
      {hint && <p className="ed-hint">{hint}</p>}
      {values.map((v, i) => (
        <div key={i} className="ed-row">
          <input
            type="text"
            aria-label={`${label} ${i + 1}`}
            value={v}
            onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button type="button" className="ed-icon-btn" aria-label={`${label} ${i + 1} を削除`} onClick={() => onChange(values.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="ed-add" onClick={() => onChange([...values, ''])}>
        ＋ {addLabel}
      </button>
    </fieldset>
  );
}

/** 選択式（ラジオボタン風のボタン群） */
export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange(v: T): void }) {
  return (
    <div className="ed-field">
      <span className="ed-label">{label}</span>
      <div className="ed-seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 左に一覧、右に編集欄の2列レイアウト */
export function ListDetail({ list, detail }: { list: ReactNode; detail: ReactNode }) {
  return (
    <div className="ed-listdetail">
      <nav className="ed-list">{list}</nav>
      <div className="ed-detail">{detail}</div>
    </div>
  );
}

/** 一覧の1行 */
export function ListItem({ selected, onSelect, children, issues }: { selected: boolean; onSelect(): void; children: ReactNode; issues?: number }) {
  return (
    <button type="button" className={`ed-item${selected ? ' selected' : ''}`} aria-current={selected || undefined} onClick={onSelect}>
      <span className="ed-item-body">{children}</span>
      {!!issues && <span className="ed-item-issues" aria-label={`要修正 ${issues}件`}>{issues}</span>}
    </button>
  );
}

/** 並べ替え・削除の小さなボタン群 */
export function ItemTools({ onUp, onDown, onDelete, deleteLabel }: { onUp?(): void; onDown?(): void; onDelete(): void; deleteLabel: string }) {
  return (
    <div className="ed-tools">
      {onUp && (
        <button type="button" onClick={onUp}>
          ↑ 上へ
        </button>
      )}
      {onDown && (
        <button type="button" onClick={onDown}>
          ↓ 下へ
        </button>
      )}
      <button
        type="button"
        className="danger"
        onClick={() => {
          if (window.confirm(`${deleteLabel}を削除しますか？（「元に戻す」で取り消せます）`)) onDelete();
        }}
      >
        {deleteLabel}を削除
      </button>
    </div>
  );
}
