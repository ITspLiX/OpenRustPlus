export const CHINOOK_MARKER_LABEL = 'Chinook helicopter (CH-47)';
export const PATROL_HELI_MARKER_LABEL = 'Patrol helicopter';
export const CARGO_MARKER_LABEL = 'Cargo ship';
export const LOCKED_CRATE_MARKER_LABEL = 'Locked crate';
export const MAP_ICON_TYPES=Object.freeze(['ch47','heli','cargo','crate','rotor','shop','train']);
const images=new Map();let loading;
export function loadMapEventIcons(){
 if(loading)return loading;
 if(typeof Image==='undefined')return Promise.resolve(false);
 loading=Promise.all(MAP_ICON_TYPES.map(type=>new Promise(resolve=>{
  const img=new Image();img.onload=()=>{images.set(type,img);resolve(true);};img.onerror=()=>resolve(false);
  img.src=new URL('./assets/map-icons/'+type+'.png',import.meta.url).href;
 }))).then(results=>results.every(Boolean));return loading;
}
// Original Rust UI sprites. Helicopter layer dimensions/offsets are taken from
// the UI prefab RectTransforms; Unity Y points up, Canvas Y points down.
export function drawMapEventMarker(ctx,type,x,y,size=36,sprites=images){
 const img=sprites.get(type);if(!img||!['ch47','heli','cargo','crate'].includes(type))return false;
 const rotor=sprites.get('rotor');if((type==='ch47'||type==='heli')&&!rotor)return false;
 ctx.save();ctx.translate(x,y);ctx.imageSmoothingEnabled=true;
 if(type==='ch47'){
  ctx.scale(size/640,size/640);ctx.drawImage(img,-256,-256,512,512);
  ctx.drawImage(rotor,-128,-176-128,256,256);ctx.drawImage(rotor,-128,189-128,256,256);
 }else if(type==='heli'){
  ctx.scale(size/512,size/512);const body=100*3.323212146759033;
  ctx.drawImage(img,-body/2,-44-body/2,body,body);ctx.drawImage(rotor,-128,-116-128,256,256);
 }else ctx.drawImage(img,-size/2,-size/2,size,size);
 ctx.restore();return true;
}
export const drawChinookMarker=(ctx,x,y,size=36)=>drawMapEventMarker(ctx,'ch47',x,y,size);
export const drawPatrolHeliMarker=(ctx,x,y,size=36)=>drawMapEventMarker(ctx,'heli',x,y,size);
export const drawCargoShipMarker=(ctx,x,y,size=36)=>drawMapEventMarker(ctx,'cargo',x,y,size);
export const drawLockedCrateMarker=(ctx,x,y,size=30)=>drawMapEventMarker(ctx,'crate',x,y,size);
export function drawShopMarker(ctx,x,y,size=19,sprites=images){
 const img=sprites.get('shop');if(!img)return false;
 ctx.save();ctx.fillStyle='#f3f2e4';ctx.strokeStyle='#232a26';ctx.lineWidth=1;
 ctx.beginPath();ctx.arc(x,y,size*.6,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.drawImage(img,x-size/2,y-size/2,size,size);ctx.restore();return true;
}

const tintedTrains = new WeakMap();
export function drawTrainTunnelMarker(ctx,x,y,size=22,sprites=images){
 const img=sprites.get('train');if(!img)return false;
 let tinted=tintedTrains.get(img);
 if(!tinted){
  tinted=document.createElement('canvas');tinted.width=img.naturalWidth||128;tinted.height=img.naturalHeight||128;
  const paint=tinted.getContext('2d');paint.drawImage(img,0,0,tinted.width,tinted.height);
  paint.globalCompositeOperation='source-in';paint.fillStyle='#000';paint.fillRect(0,0,tinted.width,tinted.height);
  tintedTrains.set(img,tinted);
 }
 ctx.save();ctx.fillStyle='#f3f2e4';ctx.strokeStyle='#232a26';ctx.lineWidth=1;
 ctx.beginPath();ctx.arc(x,y,size/2,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.drawImage(tinted,x-size*.3,y-size*.36,size*.6,size*.72);ctx.restore();return true;
}
