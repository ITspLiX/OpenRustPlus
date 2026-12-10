export function parseRecentPlayers(input){
 if(typeof input!=='string'||input.length>500000)throw new Error('Choose a recent-player JSON file smaller than 500 KB.');
 const data=JSON.parse(input);if(data?.format!=='orp-steam-recent-players'||data.version!==1||!Array.isArray(data.players)||data.players.length>500)throw new Error('Choose an OpenRustPlus Steam recent-player export.');
 const seen=new Set();return data.players.flatMap(row=>{
  if(row?.appId!==252490||!/^7656119\d{10}$/.test(row.steamId||'')||seen.has(row.steamId))return [];
  const name=String(row.name||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,128);if(!name||name==='[unknown]')return [];
  let currentGame;
  let steamState;
  if(row.steamState&&Number.isInteger(row.steamState.state)&&row.steamState.state>=0&&row.steamState.state<=6&&Number.isInteger(row.steamState.observedAt)&&row.steamState.observedAt>0&&row.steamState.observedAt<=Date.now()/1000+300)steamState={state:row.steamState.state,observedAt:row.steamState.observedAt};
  const p=row.currentGame;
  if(p&&typeof p.ip==='string'&&/^(?:\d{1,3}\.){3}\d{1,3}$/.test(p.ip)&&p.ip.split('.').every(n=>Number(n)<=255)&&Number.isInteger(p.queryPort)&&p.queryPort>=0&&p.queryPort<=65535&&Number.isInteger(p.gamePort)&&p.gamePort>=0&&p.gamePort<=65535&&Number.isInteger(p.observedAt)&&p.observedAt>0&&p.observedAt<=Date.now()/1000+300)currentGame={ip:p.ip,queryPort:p.queryPort,gamePort:p.gamePort,observedAt:p.observedAt};
  seen.add(row.steamId);return [{steamId:row.steamId,name,playedAt:Number.isInteger(row.playedAt)&&row.playedAt>0?row.playedAt:null,...(currentGame?{currentGame}:{} ),...(steamState?{steamState}:{})}];
 });
}
