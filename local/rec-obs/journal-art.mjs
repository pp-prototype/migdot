// Cuts the journal theme's art out of the images in art/rec-obs/journal/concepts/: the approved concepts (*-3.png),
// the sticker sheet (sticker_set.png) and the break scene (break-scene.png).
// Usage: node local/rec-obs/journal-art.mjs
// Rect pieces are copied as they are. Sticker pieces lose their background: a flood fill from the crop edge clears every
// pixel until it meets the sticker's white die-cut outline. Sheet pieces sit on a near-white background the same colour
// as that outline, so their fill stops at the thin grey edge around the outline instead (docs/documentations/rec-obs/
// journal-asset-requests.md lists what is final and what is still cut from a concept).
import { cutAll } from './art-cut.mjs'

const SRC = 'art/rec-obs/journal/concepts'
const OUT = 'public/_rec-obs/styles/journal/assets'

// [file, source, [x, y, width, height] in concept pixels (1672x941), kind, sticker options]
// Sticker options: open = crop edges the background fill starts from (a peeking sticker is cut flat where it hides
// behind a panel); grow = outline thickness kept around the drawing.
// Sheet options: open as above; the sheet's stickers were found as the connected shapes inside each grey edge.
const PIECES = [
  ['scene-town.png', 'b-3', [1318, 342, 344, 268], 'rect'],
  ['scene-levelup.png', 'c-3', [1318, 342, 344, 268], 'rect'],
  // The game area of the break scene, clear of the stickers drawn on its top left and bottom right corners.
  ['break-scene.png', 'break-scene', [188, 112, 1112, 625], 'rect'],
  ['item-best.png', 'a-3', [1342, 188, 78, 64], 'rect'],
  ['item-potion.png', 'a-3', [1427, 188, 70, 64], 'rect'],
  ['item-scroll.png', 'a-3', [1502, 188, 70, 64], 'rect'],
  ['item-gem.png', 'a-3', [1576, 188, 70, 64], 'rect'],
  ['button-char.png', 'a-3', [1343, 279, 58, 38], 'rect'],
  ['button-bag.png', 'a-3', [1406, 279, 58, 38], 'rect'],
  ['button-sword.png', 'a-3', [1468, 279, 58, 38], 'rect'],
  ['button-map.png', 'a-3', [1529, 279, 58, 38], 'rect'],
  ['button-gear.png', 'a-3', [1591, 279, 58, 38], 'rect'],
  ['emblem.png', 'a-3', [1340, 56, 50, 48], 'rect'],
  ['sticker-wizard.png', 'sticker_set', [38, 140, 439, 440], 'sheet'],
  ['sticker-knight.png', 'sticker_set', [471, 134, 415, 439], 'sheet'],
  ['sticker-priest.png', 'sticker_set', [886, 134, 426, 446], 'sheet'],
  // The adventurer down to the smile, cut flat where it hides behind the chat window.
  ['sticker-peek.png', 'sticker_set', [1314, 143, 384, 257], 'sheet', { open: 'tlr' }],
  ['break-cutin.png', 'sticker_set', [1722, 141, 416, 439], 'sheet'],
]

await cutAll(SRC, OUT, PIECES)
