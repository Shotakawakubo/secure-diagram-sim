import { href, useRoute } from './lib/router';
import { useAppState } from './state/AppState';
import { HomePage } from './pages/HomePage';
import { ScenarioPage } from './pages/ScenarioPage';
import { ResultPage } from './pages/ResultPage';
import { SettingsPage } from './pages/SettingsPage';
import { GlossaryPage } from './pages/GlossaryPage';
import { KeyPointsPage } from './pages/KeyPointsPage';
import { EditorPage } from './pages/EditorPage';
import { GuidePage } from './pages/GuidePage';
import { EDITOR_ENABLED } from './config';

export function App() {
  const route = useRoute();
  const { persistent } = useAppState();

  return (
    <>
      {!persistent && (
        <div className="banner" role="status">
          このブラウザでは学習記録を保存できません。ページを閉じると進捗は消えます。
        </div>
      )}
      <header className="site-head">
        <a href={href.home()} className="brand">🛡 セキュア構成図シミュレーター</a>
        <nav className="site-nav">
          <a href={href.keypoints()} className="site-link">要点まとめ</a>
          <a href={href.glossary()} className="site-link">用語集</a>
          {EDITOR_ENABLED && <a href={href.editor()} className="site-link">シナリオを作る</a>}
          <a href={href.settings()} className="site-link">設定</a>
        </nav>
      </header>
      <main className="wrap">
        {(route.name === 'home' || (!EDITOR_ENABLED && (route.name === 'editor' || route.name === 'guide'))) && <HomePage />}
        {route.name === 'scenario' && <ScenarioPage id={route.id} step={route.step} presenter={route.presenter} />}
        {route.name === 'result' && <ResultPage id={route.id} />}
        {route.name === 'settings' && <SettingsPage />}
        {route.name === 'glossary' && <GlossaryPage q={route.q} />}
        {route.name === 'keypoints' && <KeyPointsPage q={route.q} />}
        {EDITOR_ENABLED && route.name === 'editor' && <EditorPage from={route.from} />}
        {EDITOR_ENABLED && route.name === 'guide' && <GuidePage />}
      </main>
    </>
  );
}
