export const RUST_GRID_SIZE = 146.28571428571428;
export const OCEAN_PADDING_GRIDS = 4;

// AppMap.background is a server-provided RGB color, not a terrain image URL.
export function mapOceanColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#1b5064';
}

export function gridLabelWorldPosition(col, row, mapSize, inset = RUST_GRID_SIZE * 0.12) {
  const size = Number(mapSize), x = Number(col), y = Number(row);
  if (!Number.isFinite(size) || size <= 0 || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return null;
  const pad = Math.max(0, Math.min(RUST_GRID_SIZE / 2, Number(inset) || 0));
  return { x: x * RUST_GRID_SIZE + pad, y: size - y * RUST_GRID_SIZE - pad };
}

// Return image dimensions with a colored-ocean extension outside the playable grid.
// The original playable area remains exactly the same size and position.
export function expandedMapGeometry({ width, height, oceanMargin = 0, mapSize }, oceanGrids = OCEAN_PADDING_GRIDS, viewportAspect = 1) {
  const iw = Math.max(1, Number(width) || 1), ih = Math.max(1, Number(height) || 1);
  const margins = typeof oceanMargin === 'object' && oceanMargin ? oceanMargin : { x: oceanMargin, y: oceanMargin };
  const marginX = Math.max(0, Number(margins.x) || 0), marginY = Math.max(0, Number(margins.y) || 0), worldSize = Math.max(1, Number(mapSize) || 1);
  const gridWidth = Math.max(1, iw - 2 * marginX), gridHeight = Math.max(1, ih - 2 * marginY);
  const minimumPadX = Math.ceil(Math.max(0, Number(oceanGrids) || 0) * RUST_GRID_SIZE * gridWidth / worldSize);
  const minimumPadY = Math.ceil(Math.max(0, Number(oceanGrids) || 0) * RUST_GRID_SIZE * gridHeight / worldSize);
  let padX = minimumPadX, padY = minimumPadY;
  const aspect = Number(viewportAspect);
  if (Number.isFinite(aspect) && aspect > 0) {
    let outWidth = iw + 2 * padX, outHeight = ih + 2 * padY;
    if (outWidth / outHeight < aspect) padX = Math.max(padX, Math.ceil((aspect * outHeight - iw) / 2));
    else if (outWidth / outHeight > aspect) padY = Math.max(padY, Math.ceil((outWidth / aspect - ih) / 2));
    outWidth = iw + 2 * padX; outHeight = ih + 2 * padY;
  }
  const widthOut = iw + 2 * padX, heightOut = ih + 2 * padY;
  return {
    width: widthOut, height: heightOut,
    oceanMarginX: marginX + padX, oceanMarginY: marginY + padY,
    oceanMargin: Math.min(marginX + padX, marginY + padY),
    // Keep the original game-world square centered; the rest is ocean and is
    // included in the minimum zoom so wide screens never show dark gutters.
    grid: { x: marginX + padX, y: marginY + padY, w: gridWidth, h: gridHeight },
    view: { x: 0, y: 0, w: widthOut, h: heightOut },
    padX, padY,
  };
}

export function mapViewportRects({ width, height, oceanMargin = 0, mapSize }, oceanGrids = OCEAN_PADDING_GRIDS) {
  const iw = Math.max(1, Number(width) || 1), ih = Math.max(1, Number(height) || 1);
  const margins = typeof oceanMargin === 'object' && oceanMargin ? oceanMargin : { x: oceanMargin, y: oceanMargin };
  const marginX = Math.min(Math.max(0, Number(margins.x) || 0), iw / 2), marginY = Math.min(Math.max(0, Number(margins.y) || 0), ih / 2);
  const worldSize = Math.max(1, Number(mapSize) || 1);
  const grid = { x: marginX, y: marginY, w: Math.max(1, iw - 2 * marginX), h: Math.max(1, ih - 2 * marginY) };
  const padX = Math.min(marginX, Math.max(0, oceanGrids) * RUST_GRID_SIZE * grid.w / worldSize);
  const padY = Math.min(marginY, Math.max(0, oceanGrids) * RUST_GRID_SIZE * grid.h / worldSize);
  return {
    grid,
    view: { x: grid.x - padX, y: grid.y - padY, w: grid.w + 2 * padX, h: grid.h + 2 * padY },
  };
}
