import data from './levels.json';
import type { LevelDef } from './logic.ts';

/** 全 100 面を 1 本に ならべる（ワールドは なし）。id は 通し番号の 文字列（"1"〜"100"）。 */
export const ALL_LEVELS: LevelDef[] = data as unknown as LevelDef[];
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id);
export const nextLevelId = (id: string): string | null => {
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1]!.id : null;
};
