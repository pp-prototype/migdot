import type { Picture } from '../../../supabase/functions/_shared/daily-dots.ts'

/*
 * Placeholder month pictures; the month picks one in turn (pictureFor), the same for every account. The real set
 * will be drawn later for MIG DOT: replace or add entries here. Every picture is 10 x 6 = 60 cells, about two apps a
 * day for a month: '#' is the picture, '.' the background (both get filled, so the silhouette shows as it fills).
 */
export const pictures: Picture[] = [
  { id: 'heart', title: '하트', rows: [
    '.###..###.',
    '##########',
    '##########',
    '.########.',
    '..######..',
    '....##....',
  ] },
  { id: 'mountain', title: '산', rows: [
    '....#.....',
    '...###..#.',
    '..########',
    '.#########',
    '##########',
    '##########',
  ] },
  { id: 'fish', title: '물고기', rows: [
    '..#####...',
    '.#######.#',
    '#.########',
    '##########',
    '.#######.#',
    '..#####...',
  ] },
  { id: 'house', title: '작은 집', rows: [
    '....##....',
    '...####...',
    '..######..',
    '.########.',
    '.##.##.##.',
    '.########.',
  ] },
  { id: 'cat', title: '고양이', rows: [
    '.#..#.....',
    '.####.....',
    '.#.##....#',
    '.#####..#.',
    '..#######.',
    '..##..##..',
  ] },
]
