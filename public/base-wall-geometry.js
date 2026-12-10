import { pieceWallHeight } from './base-geometry.js';

export function wallOpening(piece) {
  if (!['doorway','door','double-door','window'].includes(piece.type)) return null;
  return {width:piece.type==='double-door'?.84:.6,bottom:piece.type==='window'?.38:0,top:piece.type==='window'?.74:.82};
}
export function wallPanels(piece) {
  const height=pieceWallHeight(piece.type),opening=wallOpening(piece);
  const rectangles=opening ? [
    [-.5,-opening.width/2,0,height,'frame'],[opening.width/2,.5,0,height,'frame'],
    [-opening.width/2,opening.width/2,opening.top,height,'frame'],
    ...(opening.bottom>0?[[-opening.width/2,opening.width/2,0,opening.bottom,'frame']]:[]),
    ...(['door','double-door'].includes(piece.type)&&!piece.open?[[-opening.width/2,opening.width/2,0,opening.top,'door']]:[]),
  ] : [[-.5,.5,0,height,'frame']];
  const point=(along,up)=>piece.rotation%2===0 ? [piece.x+along,piece.y,piece.level+up] : [piece.x,piece.y+along,piece.level+up];
  return rectangles.map(([left,right,bottom,top,role])=>({role,vertices:[point(left,bottom),point(right,bottom),point(right,top),point(left,top)]}));
}
export function wallBarrierIntervals(piece) {
  const opening=wallOpening(piece);
  if (opening && (piece.type==='doorway'||(['door','double-door'].includes(piece.type)&&piece.open))) return [[-.5,-opening.width/2],[opening.width/2,.5]];
  return [[-.5,.5]];
}
