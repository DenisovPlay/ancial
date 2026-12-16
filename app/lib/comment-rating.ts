/** Like post voting: repeated direction is a no-op; opposite clears an existing vote. */
export function nextCommentVote(current: number, direction: 1 | -1, ratingsEnabled: boolean): number | null {
  if (!ratingsEnabled) return direction === 1 ? (current === 1 ? 0 : 1) : null;
  if (current === direction) return null;
  return current === -direction ? 0 : direction;
}
