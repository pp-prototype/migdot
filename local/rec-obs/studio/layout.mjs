// OBS layout presets for a 1920x1080 canvas, kept from PlayREC Studio v0.4.2.
// Shared by the browser Studio and the Node tests. Rects are [x, y, width, height].
export const CANVAS = Object.freeze({ width: 1920, height: 1080 })

export const PRESETS = Object.freeze({
  retro: {
    label: '4:3 RETRO',
    game: [24, 72, 1248, 936], chat: [1318, 646, 556, 398],
    log: [1296, 24, 600, 528], chatBox: [1296, 576, 600, 480], head: [24, 24, 1248, 36], foot: [24, 1020, 1248, 36],
  },
  wide: {
    label: '16:9 FHD',
    game: [24, 128, 1488, 837], chat: [1558, 694, 316, 350],
    log: [1536, 24, 360, 576], chatBox: [1536, 624, 360, 432], head: [24, 24, 1488, 88], foot: [24, 980, 1488, 76],
  },
})

/** OBS scene item transform that fits a source inside rect, keeping its aspect ratio and clearing crops. */
export function transform([x, y, width, height]) {
  return {
    positionX: x, positionY: y, rotation: 0, alignment: 5,
    boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0, boundsWidth: width, boundsHeight: height,
    scaleX: 1, scaleY: 1, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0,
  }
}
export const TRANSFORM_KEYS = Object.freeze(Object.keys(transform([0, 0, 1, 1])))

/** Browser source settings for the overlay, pointing at this local server. */
export function overlaySettings(origin, mode, withChat) {
  return {
    is_local_file: false, url: `${origin}/overlay?mode=${mode}${withChat ? '&chat' : ''}`, width: CANVAS.width, height: CANVAS.height,
    css: 'body { margin: 0; background: transparent; overflow: hidden; }',
  }
}
