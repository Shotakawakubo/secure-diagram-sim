import { useEffect, useState } from 'react';

/** ハッシュルーティング（GitHub Pages でサーバー設定不要） */
export type Route =
  | { name: 'home' }
  | { name: 'scenario'; id: string; step: number; presenter: boolean }
  | { name: 'result'; id: string }
  | { name: 'settings' }
  | { name: 'glossary'; q: string }
  | { name: 'keypoints'; q: string }
  | { name: 'editor'; from: string }
  | { name: 'guide' };

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'scenario' && parts[1]) {
    if (parts[2] === 'result') return { name: 'result', id: parts[1] };
    // ?step=N（1始まり）で指定ステップから開く。勉強会でステップを共有する用途
    const params = new URLSearchParams(query);
    const n = Number(params.get('step'));
    return { name: 'scenario', id: parts[1], step: Number.isInteger(n) && n >= 1 ? n - 1 : 0, presenter: params.get('presenter') === '1' };
  }
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'guide') return { name: 'guide' };
  if (parts[0] === 'editor') return { name: 'editor', from: new URLSearchParams(query).get('from') ?? '' };
  if (parts[0] === 'keypoints') return { name: 'keypoints', q: new URLSearchParams(query).get('q') ?? '' };
  if (parts[0] === 'glossary') return { name: 'glossary', q: new URLSearchParams(query).get('q') ?? '' };
  return { name: 'home' };
}

export const href = {
  home: () => '#/',
  scenario: (id: string, step?: number, presenter = false) => {
    const q = new URLSearchParams();
    if (step) q.set('step', String(step + 1));
    if (presenter) q.set('presenter', '1');
    const qs = q.toString();
    return `#/scenario/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`;
  },
  glossary: (q?: string) => `#/glossary${q ? `?q=${encodeURIComponent(q)}` : ''}`,
  editor: (from?: string) => `#/editor${from ? `?from=${encodeURIComponent(from)}` : ''}`,
  guide: () => '#/guide',
  keypoints: (q?: string) => `#/keypoints${q ? `?q=${encodeURIComponent(q)}` : ''}`,
  result: (id: string) => `#/scenario/${encodeURIComponent(id)}/result`,
  settings: () => '#/settings',
};

/** 履歴を増やさずに URL だけ書き換える（hashchange は発火しない） */
export function replaceHash(hash: string) {
  if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => {
      const next = parseHash(window.location.hash);
      setRoute((prev) => {
        // 同じシナリオ内でステップだけ変わった場合はスクロールしない
        const samePage = prev.name === next.name && 'id' in prev && 'id' in next && prev.id === next.id;
        if (!samePage) window.scrollTo(0, 0);
        return next;
      });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
