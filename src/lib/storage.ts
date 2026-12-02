/**
 * 学習記録の保存（F-09）。キーは secure-diagram-sim:v1 の1つ。
 * LocalStorage が使えない環境ではメモリ保持に切り替え、persistent=false を返す（画面上部に表示する）。
 */
import { STORAGE_KEY, type LearningRecord, type ScenarioProgress } from '../types/scenario';

export const emptyRecord = (): LearningRecord => ({ version: 1, explainMode: 'beginner', reduceMotion: false, progress: {} });

export const emptyProgress = (): ScenarioProgress => ({ completedStepIds: [], quizResults: {}, lastVisitedAt: new Date(0).toISOString() });

export interface RecordStore {
  persistent: boolean;
  load(): LearningRecord;
  save(r: LearningRecord): void;
  clear(): void;
}

function detect(storage: Storage | undefined | null): Storage | null {
  if (!storage) return null;
  try {
    const k = `${STORAGE_KEY}:probe`;
    storage.setItem(k, '1');
    storage.removeItem(k);
    return storage;
  } catch {
    return null;
  }
}

/** 壊れたデータや旧バージョンは捨てて既定値に戻す（不正な値で画面が落ちないように） */
export function parseRecord(raw: string | null): LearningRecord {
  if (!raw) return emptyRecord();
  try {
    const v = JSON.parse(raw) as Partial<LearningRecord>;
    if (v.version !== 1 || typeof v.progress !== 'object' || v.progress === null) return emptyRecord();
    const progress: Record<string, ScenarioProgress> = {};
    for (const [id, p] of Object.entries(v.progress)) {
      if (!p || typeof p !== 'object') continue;
      progress[id] = {
        completedStepIds: Array.isArray(p.completedStepIds) ? p.completedStepIds.filter((x) => typeof x === 'string') : [],
        quizResults: p.quizResults && typeof p.quizResults === 'object' ? p.quizResults : {},
        lastVisitedAt: typeof p.lastVisitedAt === 'string' ? p.lastVisitedAt : new Date(0).toISOString(),
      };
    }
    return {
      version: 1,
      explainMode: v.explainMode === 'deep' ? 'deep' : 'beginner',
      reduceMotion: v.reduceMotion === true,
      progress,
    };
  } catch {
    return emptyRecord();
  }
}

/** 読み込み用：学習記録として解釈できないファイルは null（壊れた部分のみ捨てる parseRecord より厳しい） */
export function importRecord(raw: string): LearningRecord | null {
  try {
    const v = JSON.parse(raw) as Partial<LearningRecord> | null;
    if (!v || v.version !== 1 || typeof v.progress !== 'object' || v.progress === null || Array.isArray(v.progress)) return null;
    return parseRecord(raw);
  } catch {
    return null;
  }
}

export function exportFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `secure-diagram-sim-record-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
}

export function createRecordStore(storage: Storage | undefined | null = globalThis.localStorage): RecordStore {
  const s = detect(storage);
  let memory = emptyRecord();
  if (!s) {
    return {
      persistent: false,
      load: () => memory,
      save: (r) => {
        memory = r;
      },
      clear: () => {
        memory = emptyRecord();
      },
    };
  }
  return {
    persistent: true,
    load: () => parseRecord(s.getItem(STORAGE_KEY)),
    save: (r) => {
      try {
        s.setItem(STORAGE_KEY, JSON.stringify(r));
      } catch {
        // 容量超過などは黙って諦める（次回保存で再試行される）
      }
    },
    clear: () => s.removeItem(STORAGE_KEY),
  };
}
