import type { Picture } from '../../../supabase/functions/_shared/daily-dots.ts'

/*
 * Month pictures, the same for every account: each starts in its `from` month and stays until the next one starts
 * (pictureFor), so adding a picture never changes an earlier month. A picture is one square
 * image cut into a grid of grid x grid cells. `pieces` lists the cells that carry the drawing (row-major index); the
 * month draws the order they come in. The other cells are empty background and are there from the start. Every
 * picture has PIECES_PER_MONTH (30) pieces, so about thirty uses in a month complete it. The images are in art.ts.
 *
 * Adding a picture: docs/development/mig-dot/dot-pictures.md (rules for drawing it and `npm run dots:picture`).
 */
export const pictures: Picture[] = [
  {
    id: 'snow-lute', title: '눈꽃 연주자', from: '2026-01', grid: 6,
    pieces: [2, 3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34],
  },
]
