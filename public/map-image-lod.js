// Retain the original for close zoom. Keep at most one small overview bitmap.
export function createMapImageLOD(changed = () => {}, resize = typeof createImageBitmap === 'function' ? createImageBitmap : null) {
  let source = null, overview = null, version = 0;
  function set(image) {
    if (image === source) return;
    const request = ++version;
    overview?.close?.(); overview = null; source = image;
    const width = image?.naturalWidth || image?.width, height = image?.naturalHeight || image?.height;
    if (!resize || !width || !height || Math.max(width, height) <= 4096) return;
    const ratio = 2048 / Math.max(width, height);
    Promise.resolve().then(() => resize(image, { resizeWidth: Math.max(1, Math.round(width * ratio)), resizeHeight: Math.max(1, Math.round(height * ratio)), resizeQuality: 'high' })).then(bitmap => {
      if (request !== version) { bitmap.close?.(); return; }
      overview = bitmap; changed();
    }).catch(() => {}); // Unsupported/failed resize keeps the original image.
  }
  function select(width, height) {
    return overview && width <= overview.width && height <= overview.height ? overview : source;
  }
  return { set, select, clear: () => set(null) };
}
