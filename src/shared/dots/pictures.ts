import type { Picture } from '../../../supabase/functions/_shared/daily-dots.ts'

/*
 * Placeholder dot pictures, filled in this order and then again from the start. The real set will be drawn later
 * for MIG DOT; replace or add entries here ('#' is a cell to paint). Keep the first one small so the first picture
 * is done within about a week, and let each next one take longer.
 */
export const pictures: Picture[] = [
  { id: 'sprout', title: '새싹', rows: [
    '.....',
    '.#.#.',
    '..#..',
    '..#..',
    '.###.',
  ] },
  { id: 'heart', title: '하트', rows: [
    '.#.#.',
    '#####',
    '#####',
    '.###.',
    '..#..',
  ] },
  { id: 'house', title: '작은 집', rows: [
    '...#...',
    '..###..',
    '.#####.',
    '#######',
    '.##.##.',
    '.##.##.',
    '.#####.',
  ] },
  { id: 'cat', title: '고양이', rows: [
    '#......#',
    '##....##',
    '########',
    '##.##.##',
    '########',
    '###..###',
    '.######.',
    '..####..',
  ] },
  { id: 'gold-dot', title: '금색 점', rows: [
    '...####...',
    '.########.',
    '.########.',
    '##########',
    '##########',
    '##########',
    '##########',
    '.########.',
    '.########.',
    '...####...',
  ] },
]
