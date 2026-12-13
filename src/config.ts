/** 公開リポジトリ（作成画面から GitHub に登録するときの案内に使う） */
export const REPO_URL = 'https://github.com/Shotakawakubo/secure-diagram-sim';
export const REPO_BRANCH = 'main';
/** シナリオのファイルを置くフォルダ */
export const SCENARIO_DIR = 'public/scenarios';

export const githubUploadUrl = () => `${REPO_URL}/upload/${REPO_BRANCH}/${SCENARIO_DIR}`;
export const githubFileUrl = (fileName: string) => `${REPO_URL}/blob/${REPO_BRANCH}/${SCENARIO_DIR}/${fileName}`;
export const githubActionsUrl = () => `${REPO_URL}/actions`;

/** 公開サイト（ニュースの取得で、前回の news.json を引き継ぐときに使う） */
export const SITE_URL = 'https://shotakawakubo.github.io/secure-diagram-sim/';

/**
 * シナリオ作成画面（#/editor）とその使い方ガイド（#/guide）を出すか。
 * いまは一旦止めている。true に戻すと、ヘッダーのリンクと画面が復活する。
 */
export const EDITOR_ENABLED = false;
