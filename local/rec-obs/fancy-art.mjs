// Cuts the fancy theme's placeholder art out of the approved concepts in art/rec-obs/fancy/concepts/
// (combat squad: combat-play-2, combat-play-3, combat-break-1; docs/meetings/2026-12-13-rec-obs-fancy-remaster.md).
// Usage: node local/rec-obs/fancy-art.mjs
// Everything here is a placeholder until the asset requests in docs/documentations/rec-obs/fancy-asset-requests.md
// come back. Concept pixels are 1672x941 (about 0.87 of the 1920x1080 overlay).
import { cutAll } from './art-cut.mjs'

const SRC = 'art/rec-obs/fancy/concepts'
const OUT = 'public/_rec-obs/styles/fancy/assets'

// [file, source, [x, y, width, height], kind, options]: see art-cut.mjs. largest drops patches of panel that a
// neighbouring panel border walls in next to a sticker.
// cutout: the squad wears white and their effects cross the outline, so these use art-cut.mjs's cutout kind.
const PIECES = [
  // Side-column diorama: the owner on the counter with its VHS hammer, above the operator's head. No clear scene yet:
  // the only one (combat-play-2) has a damage number painted in, and numbers stay in HTML.
  ['scene-shop.png', 'combat-play-3', [1316, 320, 340, 186], 'rect'],
  // The squad resting under the TV wall, below the blade sticker and its painted damage number, above the painted
  // dialogue and caution tape.
  ['break-scene.png', 'combat-break-1', [20, 175, 1000, 460], 'rect'],
  // The owner's thumbs-up cut-in, cut flat above the courier sticker; the clear box drops the tip of his hair.
  ['break-cutin.png', 'combat-break-1', [834, 472, 443, 318], 'cutout', { open: 'tlr', close: 5, clear: [[372, 282, 71, 36]] }],
  // The blade fighter from combat-play-2 (the version without a painted damage number), cut flat under the sword arm:
  // below it the drawing has no outline against the grey game area.
  ['sticker-blade.png', 'combat-play-2', [0, 0, 390, 160], 'cutout', { open: 'tr', neutral: true }],
  // The pink-haired girl with her laptop from combat-break-1, down to her hands, cut flat on the chat window's border.
  // The clear box drops a corner of the concept's chat tab under the laptop.
  ['sticker-laptop.png', 'combat-break-1', [1436, 518, 226, 116], 'cutout', { open: 'tlr', erode: 4, clear: [[0, 106, 44, 10]] }],
  // The heavy courier from the muzzle flash to the backpack; the painted tracers are left out (CSS draws them).
  ['sticker-gunner.png', 'combat-play-3', [905, 710, 398, 231], 'cutout', { open: 'tlr', neutral: true }],
]

await cutAll(SRC, OUT, PIECES)
