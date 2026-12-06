import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { Scenario, ScenarioIndex } from '../types/scenario';
import { AppStateProvider } from '../state/AppState';
import { createRecordStore } from '../lib/storage';
import { newScenario } from '../lib/editor';
import { DRAFT_KEY } from '../editor/useDraft';
import { Editor } from './EditorPage';

const index = JSON.parse(readFileSync(resolve(process.cwd(), 'public/scenarios/index.json'), 'utf8')) as ScenarioIndex;

function setup(scenario: Scenario = newScenario('A-90', 'A'), editingId: string | null = null) {
  const store = createRecordStore(null);
  const utils = render(
    <AppStateProvider store={store}>
      <Editor initial={{ scenario, fileName: `${scenario.id}.json`, editingId, savedAt: 't' }} entries={index.scenarios} onClose={() => {}} />
    </AppStateProvider>,
  );
  return { ...utils, store };
}

const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));

describe('シナリオ作成画面', () => {
  beforeEach(() => window.localStorage.clear());

  it('機器を置き、矢印をつなぎ、元に戻せる', () => {
    setup();
    tab(/2 構成図/);
    fireEvent.click(screen.getByText('＋ 機器を追加'));
    fireEvent.click(screen.getByRole('button', { name: /攻撃者/ }));
    fireEvent.click(screen.getByText('＋ 機器を追加'));
    fireEvent.click(screen.getByRole('button', { name: /サーバー$/ }));
    const canvas = screen.getByRole('group', { name: /構成図の編集/ });
    expect(within(canvas).getAllByRole('button', { name: /^機器：/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole('radio', { name: /矢印をつなぐ/ }));
    fireEvent.click(within(canvas).getByRole('button', { name: /機器：攻撃者/ }));
    fireEvent.click(within(canvas).getByRole('button', { name: /機器：サーバー/ }));
    expect(within(canvas).getByRole('button', { name: /矢印：攻撃者 から サーバー/ })).toBeInTheDocument();
    // 作った矢印がそのまま選ばれ、通信の種類を入力できる
    expect(screen.getByRole('heading', { name: '矢印：攻撃者 → サーバー' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '↶ 元に戻す' }));
    expect(within(canvas).queryByRole('button', { name: /矢印：/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '↷ やり直す' }));
    expect(within(canvas).getByRole('button', { name: /矢印：攻撃者 から サーバー/ })).toBeInTheDocument();
  });

  it('チェックの指摘から、直す場所へ移動できる', () => {
    setup();
    tab(/6 確認と書き出し/);
    expect(screen.getByText('タイトルを入力してください')).toBeInTheDocument();
    const item = screen.getByText('タイトルを入力してください').closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: /基本で直す/ }));
    const title = screen.getByLabelText(/タイトル/);
    fireEvent.change(title, { target: { value: '新しいシナリオ' } });
    tab(/6 確認と書き出し/);
    expect(screen.queryByText('タイトルを入力してください')).toBeNull();
  });

  it('公開中のシナリオを開くと、要修正なしでプレビューでき、学習記録は付かない', () => {
    const a01 = JSON.parse(readFileSync(resolve(process.cwd(), 'public/scenarios/A-01-vpn-weak-auth.json'), 'utf8')) as Scenario;
    const { store } = setup(a01, 'A-01');
    tab(/6 確認と書き出し/);
    expect(screen.getByText('✓ 問題は見つかりませんでした。書き出して登録できます。')).toBeInTheDocument();
    expect(screen.queryByText(/要修正 \d+件/)).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[0]!.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A-01.json をダウンロード/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '次へ →' }));
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[1]!.title })).toBeInTheDocument();
    expect(store.load().progress['A-01']).toBeUndefined();
  });

  it('入力は下書きとして自動で保存される', async () => {
    vi.useFakeTimers();
    try {
      setup();
      fireEvent.change(screen.getByLabelText(/タイトル/), { target: { value: '保存のテスト' } });
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      const saved = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? '{}') as { scenario?: Scenario };
      expect(saved.scenario?.title).toBe('保存のテスト');
    } finally {
      vi.useRealTimers();
    }
  });
});
