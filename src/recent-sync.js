import {randomBytes,createHash} from 'node:crypto';
import {parseRecentPlayers} from '../public/recent-players.js';
export function createRecentSync({app,rust,getUser,now=Date.now}){
 const tickets=new Map(),pairings=new Map(),hash=value=>createHash('sha256').update(value).digest('hex');
 app.data.steamConnectDevices||=[];
 const scope=()=>String(rust.s.serverId||'');
 const clean=()=>{for(const [key,value]of tickets)if(value.expiresAt<=now())tickets.delete(key);};
 const allowed=owner=>['member','admin'].includes(getUser(owner)?.role);
 const device=code=>app.data.steamConnectDevices.find(entry=>entry.hash===hash(String(code||''))&&entry.expiresAt>now()&&allowed(entry.owner));
 return {
  startPair(){for(const [key,value]of pairings)if(value.expiresAt<=now())pairings.delete(key);if(pairings.size>=50)throw Error('Too many pending Connect connections. Retry shortly.');const id=randomBytes(24).toString('base64url'),secret=randomBytes(32).toString('base64url');pairings.set(id,{secretHash:hash(secret),expiresAt:now()+180000});return {id,secret};},
  approvePair(id,user){const pair=pairings.get(id);if(!pair||pair.expiresAt<=now()||pair.owner)throw Error('Connection request expired or was already approved.');if(!allowed(user.username))throw Error('Member access required.');pair.owner=user.username;return {approved:true};},
  pollPair(id,secret){const pair=pairings.get(id);if(!pair||pair.expiresAt<=now()||pair.secretHash!==hash(String(secret||'')))throw Error('Connection request expired.');if(!pair.owner)return {pending:true};if(!allowed(pair.owner))throw Error('Member access revoked.');const token=randomBytes(32).toString('base64url'),expiresAt=now()+30*86400000;app.data.steamConnectDevices=app.data.steamConnectDevices.filter(entry=>entry.expiresAt>now());if(app.data.steamConnectDevices.filter(entry=>entry.owner===pair.owner).length>=10)throw Error('Remove an old Connect connection first.');app.data.steamConnectDevices.push({id:randomBytes(12).toString('hex'),hash:hash(token),owner:pair.owner,expiresAt,createdAt:now()});app.save();pairings.delete(id);return {token,expiresAt};},
  devices(user){return app.data.steamConnectDevices.filter(entry=>entry.owner===user.username&&entry.expiresAt>now()).map(({id,createdAt,expiresAt})=>({id,createdAt,expiresAt}));},
  revoke(id,user){app.data.steamConnectDevices=app.data.steamConnectDevices.filter(entry=>entry.id!==id||entry.owner!==user.username);app.save();return {ok:true};},
  authorize(code){if(!device(code))throw Error('Connect connection expired or revoked. Reconnect in your browser.');return true;},
  issue(user){clean();if(!['member','admin'].includes(user?.role))throw Error('Member access required.');for(const [key,value]of tickets)if(value.owner===user.username)tickets.delete(key);if(tickets.size>=100)throw Error('Too many active sync codes.');const code=randomBytes(32).toString('base64url'),expiresAt=now()+600000;tickets.set(hash(code),{owner:user.username,scope:scope(),expiresAt});return {code,expiresAt};},
  receive(code,body){clean();if(typeof code!=='string'||!/^[\w-]{43}$/.test(code))throw Error('Invalid or expired recent-player sync code.');const key=hash(code),ticket=tickets.get(key),linked=device(code);if(!linked&&(!ticket||ticket.scope!==scope()||!allowed(ticket.owner)))throw Error('Invalid or expired recent-player sync code.');const owner=linked?.owner||ticket.owner;const players=parseRecentPlayers(JSON.stringify(body));app.data.steamObservations||={};for(const player of players)app.data.steamObservations[player.steamId]={currentGame:player.currentGame||null,steamState:player.steamState||null};if(Object.keys(app.data.steamObservations).length>1000)for(const key of Object.keys(app.data.steamObservations).slice(0,Object.keys(app.data.steamObservations).length-1000))delete app.data.steamObservations[key];app.data.recentSteamProfiles||={};if(!body.observationOnly)app.data.recentSteamProfiles[owner]={players,syncedAt:now(),source:'Connect Steam recent-player list'};app.save();tickets.delete(key);return {accepted:true,count:players.length};},
  list(user){return app.data.recentSteamProfiles?.[user.username]||{players:[],syncedAt:null};}
 };
}
