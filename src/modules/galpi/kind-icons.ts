import matIcon from './assets/mat.svg'
import bolIcon from './assets/bol.svg'
import nolIcon from './assets/nol.svg'
import swimIcon from './assets/swim.svg'
import type { Kind } from './model'

/** 맛갈피 a bowl of 짬뽕, 볼갈피 a lit stage, 놀갈피 a game controller, 쉼갈피 a bed under the moon.
    Drawing rules: docs/documentations/galpi/kind-illustrations.md */
export const KIND_ICON: Record<Kind, string> = { mat: matIcon, bol: bolIcon, nol: nolIcon, swim: swimIcon }
