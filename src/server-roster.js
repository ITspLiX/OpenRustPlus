import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {queryA2SPlayers} from './a2s-players.js';

export function createServerRoster({app,rust,query=queryA2SPlayers,now=Date.now,demo=false}){
  app.data.rosterTargets||={};app.data.rosterTracks||={};
  let cache=null,pending=null;
  const scope=()=>String(rust.s.serverId||'');
  const target=()=>app.data.rosterTargets[scope()]||null;
  const key=name=>createHash('sha256').update(scope()+'\0'+name).digest('hex').slice(0,32);
  function configure(value){
    if(!scope())throw new Error('Connect a Rust server first.');
    if(!value){delete app.data.rosterTargets[scope()];cache=null;app.save();return;}
    const host=String(value.host||'').trim(),port=Number(value.port);
    if(isIP(host)!==4||!Number.isInteger(port)||port<1||port>65535)throw new Error('Use the Rust server IPv4 address and its UDP query port.');
    const first=Number(host.split('.')[0]);if(first===0||first===127||first>=224||host.startsWith('169.254.'))throw new Error('This query address is not supported.');
    app.data.rosterTargets[scope()]={host,port};cache=null;app.save();
  }
  async function get(){
    const id=scope(),endpoint=target(),signature=JSON.stringify([id,endpoint]);
    if(!id||!rust.connected)return {status:'disconnected',players:[],tracked:list(),message:'Connect a Rust server to load its player list.'};
    if(!demo&&!endpoint)return {status:'not_configured',players:[],tracked:list(),message:'An administrator must configure the UDP A2S query address. The Rust+ companion port is not the query port.'};
    if(cache?.signature===signature&&now()-cache.at<30000)return result();
    if(pending?.signature===signature)return pending.promise;
    const task={signature};task.promise=(async()=>{
      try{
        const rows=demo?[{index:0,name:'Raider',score:0,durationSeconds:720},{index:1,name:'Chris',score:0,durationSeconds:1800},{index:2,name:'Anna',score:0,durationSeconds:600}]:await query(endpoint.host,endpoint.port);
        if(scope()!==id||JSON.stringify([scope(),target()])!==signature)throw new Error('The active server changed. Refresh the list.');
        const counts=new Map();for(const row of rows)counts.set(row.name,(counts.get(row.name)||0)+1);
        const players=rows.map(row=>({...row,key:key(row.name),trackable:!!row.name&&counts.get(row.name)===1}));
        const tracks=app.data.rosterTracks[id]||[];
        for(const tracked of tracks){const hits=players.filter(p=>p.name===tracked.name);const online=hits.length>0;if(typeof tracked.online==='boolean'&&tracked.online!==online)rust.event?.('track',`${tracked.name} ${online?'joined':'left'} (A2S name match; identity unverified)`);tracked.online=online;tracked.ambiguous=hits.length>1;tracked.lastChecked=now();}
        app.save();cache={signature,at:now(),players,status:'ok',message:''};
      }catch(error){if(scope()!==id)throw error;cache={signature,at:now(),players:cache?.signature===signature?cache.players:[],status:'error',message:error.message};}
      return result();
    })().finally(()=>{if(pending===task)pending=null;});pending=task;return task.promise;
  }
  function list(){return (app.data.rosterTracks[scope()]||[]).map(row=>({...row}));}
  function result(){return {status:cache.status,players:cache.players,tracked:list(),updatedAt:cache.at,stale:cache.status!=='ok',message:cache.message,target:target(),identity:'name-only'};}
  async function track(playerKey){
    const id=scope(),data=await get();if(id!==scope()||data.status!=='ok')throw new Error('Refresh a successful player list before tracking.');
    const player=data.players.find(p=>p.key===playerKey&&p.trackable);if(!player)throw new Error('This name is missing or ambiguous. It cannot be tracked reliably.');
    const tracks=app.data.rosterTracks[id]||=[];if(!tracks.some(p=>p.key===player.key)){if(tracks.length>=100)throw new Error('Up to 100 names can be tracked per server.');tracks.push({key:player.key,name:player.name,online:true,addedAt:now(),lastChecked:now(),identity:'name-only'});app.save();}return list();
  }
  function untrack(playerKey){app.data.rosterTracks[scope()]=(app.data.rosterTracks[scope()]||[]).filter(p=>p.key!==playerKey);app.save();return list();}
  const timer=setInterval(()=>{if(list().length)void get().catch(()=>{});},30000);timer.unref?.();
  return {get,track,untrack,configure,target,list,stop:()=>clearInterval(timer)};
}
