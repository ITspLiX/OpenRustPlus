export function trackedSteamPresence({app,rust,target,now=Date.now()}){
 return (app.data.steamWatch||[]).map(player=>{
  const member=rust.connected?(rust.s.team?.members||[]).find(member=>String(member.steamId)===player.steamId):null;
  if(member&&typeof member.isOnline==='boolean')return {...player,status:member.isOnline?'on_server':'offline',statusLabel:member.isOnline?'Online on this server':'Offline on this server',statusSource:'Rust+ team',checkedAt:now};
  const observed=app.data.steamObservations?.[player.steamId],game=observed?.currentGame,state=observed?.steamState;
  const checked=Math.max(game?.observedAt||0,state?.observedAt||0)*1000;
  if(!checked||now-checked>120000||checked>now+300000)return {...player,status:'unknown',statusLabel:'Status unknown · start Connect monitoring',statusSource:'No fresh observation',checkedAt:checked||null};
  if(game&&now-game.observedAt*1000<=120000){const same=target&&game.ip===target.host&&game.queryPort===target.port;return {...player,status:same?'on_server':'other_server',statusLabel:same?'Steam reports this server':'Steam reports another Rust server',statusSource:'Connect / Steam',checkedAt:game.observedAt*1000};}
  if(state&&now-state.observedAt*1000<=120000)return {...player,status:state.state===0?'steam_offline':'steam_online',statusLabel:state.state===0?'Steam offline or invisible · server unknown':'Steam online · server unknown',statusSource:'Connect / Steam',checkedAt:state.observedAt*1000};
  return {...player,status:'unknown',statusLabel:'Server status unknown',statusSource:'Connect / Steam',checkedAt:checked};
 });
}
