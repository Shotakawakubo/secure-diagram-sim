import { href, useRoute } from './lib/router';
import { useAppState } from './state/AppState';
import { HomePage } from './pages/HomePage';
import { ScenarioPage } from './pages/ScenarioPage';
import { ResultPage } from './pages/ResultPage';
import { SettingsPage } from './pages/SettingsPage';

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
        <a href={href.settings()} className="site-link">設定</a>
      </header>
      <main className="wrap">
        {route.name === 'home' && <HomePage />}
        {route.name === 'scenario' && <ScenarioPage id={route.id} step={route.step} />}
        {route.name === 'result' && <ResultPage id={route.id} />}
        {route.name === 'settings' && <SettingsPage />}
      </main>
    </>
  );
}
