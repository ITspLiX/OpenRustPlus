const STEAM_ID=/^7656119\d{10}$/;
export function createTeamStats({rust,fetchFn=fetch,serviceUrl=process.env.STATS_SERVICE_URL||'',now=Date.now}={}){
 const cache=new Map(),pending=new Map();
 return {async get(range='wipe'){
  if(!['wipe','lifetime'].includes(range))throw new Error('Choose wipe or lifetime statistics.');
  const members=(rust.s.team?.members||[]).filter(m=>STEAM_ID.test(String(m.steamId))).slice(0,12).map(m=>({steamId:String(m.steamId),name:m.name}));
  const info=rust.s.info||{},name=String(info.name||'');
  const base={source:'https://rustfornoobs.com/leaderboard',server:'Solo Duo Trio Quad | Monthly | EU',range,members:members.map(m=>({...m,stats:null})),updatedAt:null};
  if(!/rustfornoobs/i.test(name)||!/monthly/i.test(name)||!/(quad|4.max)/i.test(name)||!/(\bEU\b|europe)/i.test(name))return {...base,status:'unsupported',message:'Leaderboard integration is available for RustForNoobs Monthly Quad EU. Local deaths are recorded separately.'};
  if(!serviceUrl)return {...base,status:'unavailable',message:'The statistics collector is not configured.'};
  if(!members.length)return {...base,status:'empty',message:'No team members available from Rust+.'};
  const key=JSON.stringify([rust.s.serverId,info.seed,info.wipeTime,range,members.map(m=>m.steamId).sort()]),entry=cache.get(key);
  if(entry&&now()-entry.checkedAt<600000)return entry.value;
  if(pending.has(key))return pending.get(key);
  const request=(async()=>{
   try{
    const response=await fetchFn(serviceUrl+'/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({range,members}),signal:AbortSignal.timeout(100000),redirect:'error'});
    if(!response.ok)throw new Error('Collector unavailable');
    const data=await response.json();if(!Array.isArray(data.members)||data.members.some(m=>!members.some(x=>x.steamId===m.steamId)))throw new Error('Invalid collector response');
    const value={...data,status:'ok'};cache.set(key,{checkedAt:now(),value});if(cache.size>20)cache.delete(cache.keys().next().value);return value;
   }catch{return entry?{...entry.value,status:'stale',message:'Refresh failed. Showing the last successful collection.'}:{...base,status:'unavailable',message:'RustForNoobs statistics are temporarily unavailable. Try again shortly.'};}
   finally{pending.delete(key);}
  })();pending.set(key,request);return request;
 }};
}
export function teamStatsChat(data,selector=''){
 let rows=data.members||[];if(selector)rows=rows.filter(m=>m.steamId===selector||m.name.toLowerCase().includes(selector.toLowerCase()));
 if(data.status!=='ok'&&data.status!=='stale')return data.message||'Statistics unavailable.';
 if(!rows.length)return 'No matching team member.';
 const text=rows.map(m=>m.stats?`${m.name}: ${m.stats.kills} K / ${m.stats.deaths} D / ${(m.stats.deaths?m.stats.kills/m.stats.deaths:m.stats.kills).toFixed(2)} KD`:`${m.name}: no leaderboard entry`);
 return `${data.status==='stale'?'Cached ':''}RFN ${data.range}: `+text.join(' | ');
}
