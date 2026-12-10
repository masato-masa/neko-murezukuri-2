import data from './levels.json';
import proto from './proto6.json';
import type { LevelDef } from './logic.ts';

/** 全 100 面を 1 本に ならべる（ワールドは なし）。id は 通し番号の 文字列（"1"〜"100"）。 */
export const ALL_LEVELS: LevelDef[] = data as unknown as LevelDef[];
/** 6×6 固定の 試作面（id は p1〜p5。本編の 通し番号・保存とは 混ぜない。テストツールから 開く） */
export const PROTO_LEVELS: LevelDef[] = proto as unknown as LevelDef[];
export const isProto = (id: string): boolean => /^p\d+$/.test(id);
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id) ?? PROTO_LEVELS.find((l) => l.id === id);
export const nextLevelId = (id: string): string | null => {
  if (isProto(id)) {
    const j = PROTO_LEVELS.findIndex((l) => l.id === id);
    return j >= 0 && j + 1 < PROTO_LEVELS.length ? PROTO_LEVELS[j + 1]!.id : null;
  }
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1]!.id : null;
};
