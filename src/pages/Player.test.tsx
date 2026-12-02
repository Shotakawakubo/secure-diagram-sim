import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { Scenario } from '../types/scenario';
import { AppStateProvider } from '../state/AppState';
import { createRecordStore, type RecordStore } from '../lib/storage';
import { Player } from './ScenarioPage';

const a01 = JSON.parse(readFileSync(resolve(process.cwd(), 'public/scenarios/A-01-vpn-weak-auth.json'), 'utf8')) as Scenario;
const stepNo = (id: string) => a01.steps.findIndex((s) => s.id === id);

function setup(initialStep = 0) {
  const store: RecordStore = createRecordStore(null);
  const utils = render(
    <AppStateProvider store={store}>
      <Player scenario={a01} initialStep={initialStep} />
    </AppStateProvider>,
  );
  return { ...utils, store };
}

const edge = (container: HTMLElement, label: RegExp) => within(container).getByRole('button', { name: label });

describe('シナリオ再生画面', () => {
  it('次へ/戻るでステップが進み、表示したステップは完了として記録される', () => {
    const { store } = setup();
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[0]!.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '次へ →' }));
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[1]!.title })).toBeInTheDocument();
    expect(screen.getByText(`2 / ${a01.steps.length}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '← 戻る' }));
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[0]!.title })).toBeInTheDocument();
    expect(store.load().progress['A-01']!.completedStepIds).toEqual(['s-normal-path', 's-asset-boundary']);
  });

  it('←/→ キーでもステップを操作できる', () => {
    setup();
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
    expect(screen.getByRole('heading', { level: 2, name: a01.steps[1]!.title })).toBeInTheDocument();
  });

  it('解説モードを切り替えると、画面遷移なしで文面が差し替わる', () => {
    setup();
    const beginner = a01.steps[0]!.explanation.beginner.conclusion;
    const deep = a01.steps[0]!.explanation.deep.conclusion;
    expect(screen.getByText(beginner)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '深掘り' }));
    expect(screen.getByText(deep)).toBeInTheDocument();
    expect(screen.queryByText(beginner)).not.toBeInTheDocument();
  });

  it('対策を選ぶと遮断表示・業務影響・残存リスクが出て、外すと元に戻る', () => {
    const { container } = setup(stepNo('s-countermeasure'));
    const attackerEdge = () => edge(container, /攻撃者からVPN装置への通信/);
    expect(attackerEdge()).toHaveClass('attack');
    expect(screen.getByText(/まだ通る：流出したパスワード/)).toBeInTheDocument();

    const mfa = screen.getByRole('checkbox', { name: /多要素認証/ });
    fireEvent.click(mfa);
    expect(attackerEdge()).toHaveClass('blocked');
    expect(attackerEdge()).toHaveAccessibleName(/対策で遮断/);
    const cm = a01.countermeasures.find((c) => c.id === 'cm-mfa')!;
    expect(screen.getByText(cm.businessImpact.beginner)).toBeInTheDocument();
    expect(screen.getByText(cm.residualRisk.beginner)).toBeInTheDocument();
    expect(screen.getByText(/断ち切った：流出したパスワード/)).toBeInTheDocument();

    fireEvent.click(mfa);
    expect(attackerEdge()).toHaveClass('attack');
  });

  it('ノード選択問題：構成図のノードをクリックして回答し、正誤と解説が出て記録される', () => {
    const { container, store } = setup(stepNo('s-quiz-asset'));
    fireEvent.click(within(container).getByRole('button', { name: /^VPN装置(（.*）)?$/ }));
    fireEvent.click(screen.getByRole('button', { name: '回答する' }));
    expect(screen.getByText('× 不正解')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'もう一度解く' }));
    fireEvent.click(within(container).getByRole('button', { name: /^ファイルサーバー(（.*）)?$/ }));
    fireEvent.click(screen.getByRole('button', { name: '回答する' }));
    expect(screen.getByText('○ 正解')).toBeInTheDocument();
    const p = store.load().progress['A-01']!;
    expect(p.quizResults['q-asset']!.correct).toBe(true);
    expect(p.completedStepIds).toContain('s-quiz-asset');
  });

  it('順序並べ替え問題：↑↓ボタンで並べ替えて回答できる', () => {
    setup(stepNo('s-quiz-order'));
    // 初期表示：file, leak, auth, vpn → 正解：leak, vpn, auth, file
    const up = (text: string) => fireEvent.click(screen.getByRole('button', { name: `「${text}」を上へ` }));
    up('社員のIDとパスワードが他サービスから流出する'); // leak, file, auth, vpn
    up('攻撃者がVPN装置に接続する'); // leak, file, vpn, auth
    up('攻撃者がVPN装置に接続する'); // leak, vpn, file, auth
    up('認証サーバーで照合され、ログインが通る'); // leak, vpn, auth, file
    fireEvent.click(screen.getByRole('button', { name: '回答する' }));
    expect(screen.getByText('○ 正解')).toBeInTheDocument();
  });

  it('最後のステップでは結果画面へのリンクを出す', () => {
    setup(a01.steps.length - 1);
    expect(screen.getByRole('link', { name: '結果を見る →' })).toHaveAttribute('href', '#/scenario/A-01/result');
  });
});

describe('講師モード（F-11）', () => {
  it('講師モードにすると発表者メモが表示される', () => {
    const { container } = setup(0);
    const note = a01.steps[0]!.presenterNote!;
    expect(screen.queryByText(note)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '講師モード' }));
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(container.querySelector('.player')).toHaveClass('presenter');
  });
});
