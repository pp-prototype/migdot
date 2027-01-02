export function pasteScreenshot(event: ClipboardEvent, save: (file: File) => void) {
  if (event.target instanceof Element && event.target.closest('textarea, input:not([type=file]), [contenteditable]')) return
  const image = Array.from(event.clipboardData?.files ?? []).find(file => file.type.startsWith('image/'))
  if (!image) return
  event.preventDefault()
  save(image)
}
