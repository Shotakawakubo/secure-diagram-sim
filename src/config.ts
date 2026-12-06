/** 公開リポジトリ（作成画面から GitHub に登録するときの案内に使う） */
export const REPO_URL = 'https://github.com/Shotakawakubo/secure-diagram-sim';
export const REPO_BRANCH = 'main';
/** シナリオのファイルを置くフォルダ */
export const SCENARIO_DIR = 'public/scenarios';

export const githubUploadUrl = () => `${REPO_URL}/upload/${REPO_BRANCH}/${SCENARIO_DIR}`;
export const githubFileUrl = (fileName: string) => `${REPO_URL}/blob/${REPO_BRANCH}/${SCENARIO_DIR}/${fileName}`;
export const githubActionsUrl = () => `${REPO_URL}/actions`;
