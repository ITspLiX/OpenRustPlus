import {randomBytes,createHash} from 'node:crypto';
export const AUDIO_EVENTS=Object.freeze({'cargo-spawn':'Cargo spawn cue','oilrig-alarm':'Oil Rig alarm','oilrig-reset':'Oil Rig reset cue','excavator-start':'Excavator start cue','deepsea-open':'Deep Sea opening cue'});
export function createAudioLinks({now=Date.now}={}){
 const links=new Map(),last=new Map();const hash=s=>createHash('sha256').update(s).digest('hex');
 const scope=rust=>JSON.stringify([rust.s.serverId,rust.s.info?.seed,rust.s.info?.mapSize,rust.s.info?.wipeTime]);
 const clean=()=>{for(const [key,value]of links)if(value.expiresAt<=now())links.delete(key);};
 return {issue(user,rust){clean();if(user?.role!=='admin'||!rust.connected||!rust.s.serverId)throw new Error('Connect a Rust server as admin first.');for(const [key,value]of links)if(value.owner===user.username)links.delete(key);if(links.size>=30)throw new Error('Too many active sound links.');const code=randomBytes(32).toString('base64url'),expiresAt=now()+3600000;links.set(hash(code),{owner:user.username,scope:scope(rust),expiresAt});return {code,expiresAt};},
  receive(code,body,rust,getUser){clean();if(typeof code!=='string'||!/^[\w-]{43}$/.test(code))throw new Error('Invalid or expired sound link.');const ticket=links.get(hash(code));if(!ticket||getUser(ticket.owner)?.role!=='admin'||!rust.connected||ticket.scope!==scope(rust))throw new Error('Invalid or expired sound link.');
   if(!Object.hasOwn(AUDIO_EVENTS,body?.kind)||typeof body.similarity!=='number'||!Number.isFinite(body.similarity)||body.similarity<.94||body.similarity>1)throw new Error('Invalid sound observation.');
   const key=ticket.scope+':'+body.kind,previous=last.get(key);if(previous&&now()-previous<120000)return {accepted:false,duplicate:true};last.set(key,now());if(last.size>500)last.delete(last.keys().next().value);
   rust.event('audio','Possible '+AUDIO_EVENTS[body.kind]+' heard · audio similarity '+Math.round(body.similarity*100)+'% (unverified, reported by '+ticket.owner+')');return {accepted:true};
  }
 };
}
