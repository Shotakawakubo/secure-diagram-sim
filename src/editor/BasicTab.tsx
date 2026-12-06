import type { ThemeId } from '../types/scenario';
import { THEME_LABEL } from '../components/Parts';
import type { DraftApi } from './useDraft';
import { Segmented, StringListField, TextArea, TextField } from './fields';

export function BasicTab({ api }: { api: DraftApi }) {
  const { draft, update, setScenario } = api;
  const s = draft.scenario;
  return (
    <div className="ed-form">
      <Segmented<ThemeId>
        label="テーマ"
        value={s.theme}
        options={(Object.keys(THEME_LABEL) as ThemeId[]).map((t) => ({ value: t, label: `${t}：${THEME_LABEL[t]}` }))}
        onChange={(theme) =>
          update((d) => {
            // ID の先頭の英字もテーマに合わせる（ファイル名がIDと同じなら一緒に直す）
            const id = /^[A-E]-/.test(d.scenario.id) ? `${theme}${d.scenario.id.slice(1)}` : d.scenario.id;
            const fileName = d.fileName.startsWith(d.scenario.id) ? `${id}${d.fileName.slice(d.scenario.id.length)}` : d.fileName;
            return { scenario: { ...d.scenario, theme, id }, fileName };
          })
        }
      />
      <div className="ed-two">
        <TextField
          label="シナリオID"
          width="short"
          required
          value={s.id}
          hint="例：A-13。テーマの英字・ハイフン・2桁の数字"
          onChange={(id) =>
            update((d) => {
              const fileName = d.fileName.startsWith(d.scenario.id) ? `${id}${d.fileName.slice(d.scenario.id.length)}` : d.fileName;
              return { scenario: { ...d.scenario, id }, fileName };
            }, 'id')
          }
        />
        <TextField
          label="ファイル名"
          width="short"
          required
          value={draft.fileName}
          hint="例：A-13.json または A-13-meeting-url.json（英小文字・数字・ハイフン）"
          onChange={(fileName) => update((d) => ({ ...d, fileName }), 'fileName')}
        />
      </div>
      <TextField label="タイトル" required value={s.title} placeholder="例：Web会議のURLがSNSに出回り、知らない人が社内会議に入ってくる" onChange={(title) => setScenario((x) => ({ ...x, title }), 'title')} />
      <TextArea label="概要（一覧のカードに出る説明。2〜3文）" rows={3} value={s.summary} onChange={(summary) => setScenario((x) => ({ ...x, summary }), 'summary')} />
      <div className="ed-field short">
        <label htmlFor="ed-minutes">所要時間（分）</label>
        <input
          id="ed-minutes"
          type="number"
          min={1}
          max={120}
          value={s.estimatedMinutes}
          onChange={(e) => setScenario((x) => ({ ...x, estimatedMinutes: Number(e.target.value) }), 'minutes')}
        />
      </div>
      <p className="ed-hint">レベル（{s.levels.join('・')}）は、ステップに付けたレベルから自動で決まります。</p>
      <StringListField
        label="要点のまとめ（結果画面と「要点まとめ」ページに出ます）"
        hint="1つ1文で、学んだ人に覚えてほしいことを3つほど。"
        values={s.keyPoints}
        addLabel="ポイントを追加"
        onChange={(keyPoints) => setScenario((x) => ({ ...x, keyPoints }), 'keyPoints')}
      />
    </div>
  );
}
