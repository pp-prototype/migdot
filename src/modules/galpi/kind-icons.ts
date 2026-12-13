import matIcon from './assets/mat_1.webp'
import bolIcon from './assets/bol_1.webp'
import nolIcon from './assets/nol_1.webp'
import swimIcon from './assets/swim_1.webp'
import type { Kind } from './model'

/**
 * Version 1 drawings: 맛갈피 a bowl of 짬뽕, 볼갈피 a lit stage, 놀갈피 a game controller, 쉼갈피 a bed under the moon.
 * The `<kind>_1.png` masters are 1254 px; the app uses 256 px WebP crops of them (about 15 KB each).
 * Drawing rules: docs/documentations/galpi/kind-illustrations.md
 */
export const KIND_ICON: Record<Kind, string> = { mat: matIcon, bol: bolIcon, nol: nolIcon, swim: swimIcon }
