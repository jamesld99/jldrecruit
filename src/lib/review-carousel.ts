/** Desktop shows and advances three reviews, tablet two, and a narrow screen one. */
export function visibleReviewCount(width: number) {
  if (!Number.isFinite(width) || width < 640) return 1;
  if (width < 1024) return 2;
  return 3;
}

/**
 * Moves a whole visible group. The last group may contain fewer reviews.
 * It does not wrap or repeat an earlier review to fill the row.
 */
export function reviewPageStart(current: number, total: number, visible: number, direction: -1 | 1) {
  const count = Math.max(1, Math.floor(visible));
  const size = Math.max(0, Math.floor(total));
  const start = Math.min(Math.max(0, Math.floor(current)), size);
  const next = start + direction * count;
  if (next < 0 || next >= size) return start;
  return next;
}

export function reviewsOnPage(total: number, visible: number, start: number) {
  const size = Math.max(0, Math.floor(total));
  const from = Math.min(Math.max(0, Math.floor(start)), size);
  const to = Math.min(size, from + Math.max(1, Math.floor(visible)));
  return { from, to };
}
