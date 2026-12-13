/**
 * セキュア構成図シミュレーター：データ型の正（仕様書 5章）。
 *
 * - シナリオ1本 = JSONファイル1つ（Scenario 型）。構成図・ステップ・対策・ミニ問題をすべて内包する。
 * - JSONスキーマ（schema/scenario.schema.json）はこのファイルから `npm run schema` で生成する。
 * - 型で表せない整合性ルール（ID参照など）は src/lib/scenarioChecks.ts で検証する。
 */

// ─────────────────────────────────────────────
// 基本の列挙
// ─────────────────────────────────────────────

/** テーマ A〜E（7章） */
export type ThemeId = 'A' | 'B' | 'C' | 'D' | 'E';

/** 学習レベル（2章）。1=通り道と役割 / 2=弱点から被害まで / 3=対策の理由と残存リスク */
export type Level = 1 | 2 | 3;

/**
 * 難易度。省略時は標準。
 * advanced（上級）＝複数の段階をつなげた攻撃や、判断の難しい初動を扱う。対策を選んでも一部しか止まらない構成が多い
 */
export type Difficulty = 'standard' | 'advanced';

/** 解説モード（2章）。beginner=初学者 / deep=深掘り */
export type ExplainMode = 'beginner' | 'deep';

/** ステップ種別（F-04）。種類ごとにハイライト色を変える */
export type StepKind = 'explain' | 'attack' | 'countermeasure' | 'quiz';

/** ゾーン種別（4章のレイアウト：インターネット/DMZ/社内LAN/サーバーセグメント/クラウド） */
export type ZoneKind = 'internet' | 'dmz' | 'lan' | 'server' | 'cloud';

/** ノード種別。アイコンの出し分けに使う */
export type NodeKind =
  | 'attacker'
  | 'user'
  | 'pc'
  | 'server'
  | 'database'
  | 'firewall'
  | 'router'
  | 'vpn'
  | 'proxy'
  | 'idp'
  | 'directory'
  | 'mail'
  | 'dns'
  | 'saas'
  | 'other';

// ─────────────────────────────────────────────
// 解説テキスト
// ─────────────────────────────────────────────

/** モード別の短いテキスト（ノードの役割、業務影響など） */
export interface ModalText {
  beginner: string;
  deep: string;
}

/**
 * 3段構成の解説（8章）。
 * 結論・対策のポイント → なぜそうなるか（仕組み/攻撃経路） → 現場での注意点・残存リスク
 */
export interface Explanation {
  conclusion: string;
  mechanism: string;
  caution: string;
}

/** 同じステップに両モードの文面を持たせ、切替時に画面遷移なしで差し替える（2章） */
export interface ModalExplanation {
  beginner: Explanation;
  deep: Explanation;
}

// ─────────────────────────────────────────────
// 構成図
// ─────────────────────────────────────────────

/** 座標系はキャンバス左上を原点とするSVGユーザー単位 */
export interface Zone {
  id: string;
  label: string;
  kind: ZoneKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagramNode {
  id: string;
  label: string;
  kind: NodeKind;
  /** 所属ゾーン。zones[].id に実在すること */
  zoneId: string;
  /** ノード中心の座標。所属ゾーンの矩形内にあること */
  x: number;
  y: number;
  /** 守るべき資産なら true（盾アイコン表示） */
  isAsset: boolean;
  /** F-03：クリック時に表示する役割の説明 */
  role: ModalText;
  /** F-03：関連する脆弱性・弱点（概念レベルの記述。CVE番号は深掘りで必要な場合のみ） */
  weaknesses?: string[];
}

export interface DiagramEdge {
  id: string;
  /** 通信の開始側ノード。攻撃アニメーションの矢印は from → to の向きに描く */
  from: string;
  to: string;
  /** 例：'HTTPS'、'SSL-VPN'、'SMB' */
  protocol: string;
  /** 例：'443/TCP'。ポートを持たない経路（メール受信など）は省略可 */
  port?: string;
  /** ラベルを個別に指定したい場合のみ（省略時は protocol + port） */
  label?: string;
  /** F-03：クリック時に表示する説明 */
  description?: ModalText;
}

export interface Diagram {
  width: number;
  height: number;
  zones: Zone[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

// ─────────────────────────────────────────────
// ステップ
// ─────────────────────────────────────────────

/** 各ステップで強調するノード・エッジ。attack ステップでは edgeIds の並び順にアニメーションする */
export interface Highlight {
  nodeIds: string[];
  edgeIds: string[];
}

interface StepBase {
  id: string;
  level: Level;
  title: string;
  highlight: Highlight;
  explanation: ModalExplanation;
  /** F-11 講師モード用の発表者メモ */
  presenterNote?: string;
}

/** 説明ステップ：構成図の資産・境界・役割を確認する（Level 1 中心）。テーマEでは対応手順もこれで並べる */
export interface ExplainStep extends StepBase {
  kind: 'explain';
}

/** 攻撃ステップ：侵入経路をエッジ単位で追う（Level 2 中心） */
export interface AttackStep extends StepBase {
  kind: 'attack';
  /**
   * どの対策でも防げない攻撃に付ける残存リスクの説明。
   * いずれかの対策の mitigatesStepIds に含まれない attack ステップでは必須（テーマEを除く）
   */
  residualRisk?: ModalText;
}

/** 対策ステップ：対策パネルを開き、選べる対策を提示する（Level 3 中心） */
export interface CountermeasureStep extends StepBase {
  kind: 'countermeasure';
  /** このステップで対策パネルに並べる対策。countermeasures[].id に実在すること */
  countermeasureIds: string[];
}

/** 確認ステップ：ミニ問題を出す */
export interface QuizStep extends StepBase {
  kind: 'quiz';
  /** quizzes[].id に実在すること */
  quizId: string;
}

export type Step = ExplainStep | AttackStep | CountermeasureStep | QuizStep;

// ─────────────────────────────────────────────
// 対策
// ─────────────────────────────────────────────

export interface Countermeasure {
  id: string;
  name: string;
  /** 対策の要点（チェックボックス横の短い説明） */
  summary: ModalText;
  /** 対策を施す機器。適用時に緑の鍵アイコンを付ける */
  targetNodeIds: string[];
  /** 適用時に遮断表示（灰色の破線と×印）にするエッジ */
  blocksEdgeIds: string[];
  /** この対策で断ち切れる attack ステップ */
  mitigatesStepIds: string[];
  /** 業務影響（8章：残存リスクと必ず対で書く） */
  businessImpact: ModalText;
  /** 残存リスク（「完全に防げる」とは書かない） */
  residualRisk: ModalText;
}

// ─────────────────────────────────────────────
// ミニ問題（F-08）
// ─────────────────────────────────────────────

export interface Choice {
  id: string;
  text: string;
}

interface QuizBase {
  id: string;
  level: Level;
  question: string;
  /** 回答後に表示する解説 */
  explanation: ModalExplanation;
}

/** 単一選択 */
export interface SingleChoiceQuiz extends QuizBase {
  type: 'single';
  choices: Choice[];
  answerId: string;
}

/** 複数選択（すべて一致で正解） */
export interface MultipleChoiceQuiz extends QuizBase {
  type: 'multiple';
  choices: Choice[];
  answerIds: string[];
}

/** 順序並べ替え。items は表示順（シャッフル済みの想定）、answerOrder が正解の並び */
export interface OrderQuiz extends QuizBase {
  type: 'order';
  items: Choice[];
  answerOrder: string[];
}

/** ノード選択：構成図上のノードをクリックして回答する */
export interface NodeSelectQuiz extends QuizBase {
  type: 'node';
  /** 正解のノード。複数ある場合はすべて選んで正解 */
  answerNodeIds: string[];
  /** クリック可能なノードを絞る場合に指定（省略時は全ノード） */
  candidateNodeIds?: string[];
}

export type Quiz = SingleChoiceQuiz | MultipleChoiceQuiz | OrderQuiz | NodeSelectQuiz;

// ─────────────────────────────────────────────
// シナリオ本体
// ─────────────────────────────────────────────

export interface Scenario {
  /** データ形式のバージョン。破壊的変更時に上げる */
  schemaVersion: 1;
  /** 例：'A-01'。ファイル名の先頭と一致させる */
  id: string;
  theme: ThemeId;
  title: string;
  /** シナリオカードに出す1〜2文の概要 */
  summary: string;
  /** 含まれるレベル。steps[].level の集合と一致すること */
  levels: Level[];
  /** 所要時間（分） */
  estimatedMinutes: number;
  /** 難易度。省略時は標準 */
  difficulty?: Difficulty;
  diagram: Diagram;
  /** Level の昇順に並べる */
  steps: Step[];
  countermeasures: Countermeasure[];
  quizzes: Quiz[];
  /** 結果画面「要点のまとめ」 */
  keyPoints: string[];
}

// ─────────────────────────────────────────────
// シナリオ一覧（public/scenarios/index.json）
// ─────────────────────────────────────────────

export interface ScenarioIndexEntry {
  id: string;
  /** public/scenarios/ からの相対パス */
  file: string;
  theme: ThemeId;
  title: string;
  levels: Level[];
  estimatedMinutes: number;
  /** 上級のときだけ載せる */
  difficulty?: Difficulty;
}

export interface ScenarioIndex {
  schemaVersion: 1;
  scenarios: ScenarioIndexEntry[];
}

// ─────────────────────────────────────────────
// 用語集（F-10、public/glossary.json）
// ─────────────────────────────────────────────

export interface GlossaryEntry {
  /** 本文中で照合する表記（例：'VPN'）。長いものから優先して照合する */
  term: string;
  /** 同じ用語の別表記（例：'多要素認証'） */
  aliases?: string[];
  /** 正式名称（例：'Virtual Private Network'） */
  fullName: string;
  /** 初学者向けの一言説明（身近な例え） */
  beginner: string;
  /** 深掘り向けの説明 */
  deep: string;
  /** 用語集ページでの分類 */
  category: GlossaryCategory;
}

/** 用語の分類（用語集ページの絞り込みに使う） */
export type GlossaryCategory = 'attack' | 'auth' | 'network' | 'defense' | 'crypto' | 'mailweb' | 'cloud' | 'ops';

export interface Glossary {
  schemaVersion: 1;
  entries: GlossaryEntry[];
}

// ─────────────────────────────────────────────
// 学習記録（F-09、LocalStorage）
// ─────────────────────────────────────────────

/** LocalStorage のキーはこの1つにまとめる（5章） */
export const STORAGE_KEY = 'secure-diagram-sim:v1';

export interface QuizResult {
  correct: boolean;
  /** ISO 8601 */
  answeredAt: string;
}

export interface ScenarioProgress {
  completedStepIds: string[];
  quizResults: Record<string, QuizResult>;
  /** ISO 8601 */
  lastVisitedAt: string;
}

export interface LearningRecord {
  version: 1;
  explainMode: ExplainMode;
  reduceMotion: boolean;
  /** キーはシナリオID */
  progress: Record<string, ScenarioProgress>;
}
