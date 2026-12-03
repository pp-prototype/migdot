import type { CSSProperties } from 'react'

// Adapted from post-it-learner f304de0, src/board-layout.mjs.
export const BOARD_PAGE_SIZE = 12;

export function boardPage<T>(notes: T[], requestedPage: number) {
  const pages = Math.max(1, Math.ceil(notes.length / BOARD_PAGE_SIZE));
  const page = Math.max(0, Math.min(requestedPage, pages - 1));
  return { page, pages, notes: notes.slice(page * BOARD_PAGE_SIZE, (page + 1) * BOARD_PAGE_SIZE) };
}

export function notePosition(index: number, total = BOARD_PAGE_SIZE): CSSProperties & Record<`--${string}`, number | string> {
  // Bounded coordinates keep all cards within the same board, with intentional overlap.
  // Rows spread over the rows actually used, so a short board is not left half empty.
  const jitter = [0, .025, -.015, .012][index % 4];
  const rows = Math.max(1, Math.ceil(total / 4)) - 1;
  const mobileRows = Math.max(1, Math.ceil(total / 3)) - 1;
  return {
    '--x': Math.max(0, Math.min(1, (index % 4) / 3 + jitter)),
    '--y': rows ? Math.max(0, Math.min(1, Math.floor(index / 4) / rows + jitter)) : 0,
    '--mobile-x': Math.max(0, Math.min(1, (index % 3) / 2 + jitter)),
    '--mobile-y': mobileRows ? Math.max(0, Math.min(1, Math.floor(index / 3) / mobileRows + jitter)) : 0,
    '--rotation': `${[-7, 5, -4, 8, -6, 3, 6, -3, 4, -8, 5, -4][index % 12]}deg`,
    '--layer': BOARD_PAGE_SIZE - index,
  };
}

/** Board height in rows, for the CSS that sizes the cork to its notes. */
export function boardRows(total: number): CSSProperties & Record<`--${string}`, number> {
  return { '--rows': Math.max(1, Math.ceil(total / 4)), '--mobile-rows': Math.max(1, Math.ceil(total / 3)) };
}
