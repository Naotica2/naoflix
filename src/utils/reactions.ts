import { DatabaseManager } from './DatabaseManager';

/**
 * Local like/dislike reactions for content (anime/film), persisted per device.
 * Stored under an IGNORE_DEFAULT_DB_ key; real state, not a fake counter.
 */
export type ReactionValue = 1 | -1 | 0;

export function reactionKey(contentType: string, contentId: string) {
  return `IGNORE_DEFAULT_DB_reaction_${contentType}_${contentId}` as any;
}

export async function getReaction(contentType: string, contentId: string): Promise<ReactionValue> {
  try {
    const v = await DatabaseManager.get(reactionKey(contentType, contentId));
    const n = v ? parseInt(v, 10) : 0;
    return n === 1 ? 1 : n === -1 ? -1 : 0;
  } catch {
    return 0;
  }
}

export async function setReaction(contentType: string, contentId: string, value: ReactionValue) {
  await DatabaseManager.set(reactionKey(contentType, contentId), String(value));
}
