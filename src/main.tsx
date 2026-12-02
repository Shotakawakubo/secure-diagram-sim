import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppStateProvider } from './state/AppState';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppStateProvider>
      <App />
    </AppStateProvider>
  </StrictMode>,
);

// F-13：本番のみ Service Worker を登録する（開発中はキャッシュで混乱しないように無効）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // SW が有効になる前に読み込んだシナリオもキャッシュに入れる
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((u) => u.startsWith(window.location.origin) && u.endsWith('.json'));
        reg.active?.postMessage({ type: 'cache-urls', urls });
      })
      .catch(() => {
        // 登録できない環境（プライベートモード等）ではオンライン専用で動く
      });
  });
}
