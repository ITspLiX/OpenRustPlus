const dot = (a,b) => a.reduce((sum,n,i)=>sum+n*b[i],0);
export function fitPerspectiveCamera(width,height,pieces,{azimuth=45,elevation=35,zoom=1,offsetX=0,offsetY=0}={}) {
  const points=pieces.length?pieces:[{x:-10,y:-10,level:0},{x:10,y:10,level:0}];
  const bounds=['x','y','level'].map(key=>[Math.min(...points.map(p=>p[key]||0)),Math.max(...points.map(p=>p[key]||0))]);
  const target=bounds.map(([min,max],i)=>(min+max)/2*(i===2?.82:1));
  const radius=Math.max(2,...points.map(p=>Math.hypot(p.x-target[0],p.y-target[1],(p.level||0)*.82-target[2])+1.5));
  const yaw=azimuth*Math.PI/180,pitch=Math.max(15,Math.min(75,elevation))*Math.PI/180;
  const right=[-Math.sin(yaw),Math.cos(yaw),0],up=[-Math.cos(yaw)*Math.sin(pitch),-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch)];
  const forward=[-Math.cos(yaw)*Math.cos(pitch),-Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch)];
  const focal=Math.max(1,height)/2/Math.tan(25*Math.PI/180),halfAngle=Math.atan(Math.min(Math.max(1,width),Math.max(1,height))/2/focal);
  const distance=Math.max(radius*1.15,radius/Math.sin(halfAngle)/Math.max(.35,zoom));
  return {target,right,up,forward,distance,focal,position:target.map((n,i)=>n-forward[i]*distance),centerX:width/2+offsetX,centerY:height/2+offsetY,unit:focal/distance,perspective:true};
}
export function projectPerspective(x,y,level,camera) {
  const delta=[x-camera.target[0],y-camera.target[1],level*.82-camera.target[2]],depth=camera.distance+dot(delta,camera.forward);
  const safeDepth=Math.max(.01,depth);
  return {x:camera.centerX+camera.focal*dot(delta,camera.right)/safeDepth,y:camera.centerY-camera.focal*dot(delta,camera.up)/safeDepth,depth,visible:depth>.01};
}
export function unprojectPerspective(x,y,level,camera) {
  const nx=(x-camera.centerX)/camera.focal,ny=(camera.centerY-y)/camera.focal;
  const ray=camera.forward.map((n,i)=>n+camera.right[i]*nx+camera.up[i]*ny);
  if(Math.abs(ray[2])<1e-9)return null;
  const distance=(level*.82-camera.position[2])/ray[2];
  if(distance<=0)return null;
  return {x:camera.position[0]+ray[0]*distance,y:camera.position[1]+ray[1]*distance};
}
