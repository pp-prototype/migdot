import type { Picture } from '../../../supabase/functions/_shared/daily-dots.ts'

/*
 * Month pictures; the month picks one in turn (pictureFor), the same for every account. A picture is one square
 * image cut into a grid of grid x grid cells. `pieces` lists the cells that carry the drawing (row-major index),
 * center first so the subject shows within the first days; the other cells are empty background and are there from
 * the start. Every picture has PIECES_PER_MONTH (30) pieces, so about thirty uses in a month complete it.
 * The images live in art.ts.
 *
 * For a new picture: a square image on a transparent background whose 6 x 6 grid has 30 cells with drawing on them.
 */
export const pictures: Picture[] = [
  {
    id: 'snow-lute', title: '눈꽃 연주자', grid: 6,
    pieces: [14, 15, 20, 21, 8, 9, 13, 16, 19, 22, 26, 27, 7, 10, 25, 28, 2, 3, 12, 17, 18, 23, 32, 33, 4, 11, 24, 29, 31, 34],
  },
]
