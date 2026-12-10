export function createPlayerHistory({roster,fetchFn=fetch,url=process.env.PLAYER_HISTORY_URL||'',token=process.env.PLAYER_HISTORY_TOKEN||''}){
 async function request(path){const response=await fetchFn(url+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000),redirect:'error'});if(!response.ok)throw new Error('Session history service is unavailable.');return response.json();}
 return {async get(name){
  const target=roster.target();if(!target||!url||!token)return {status:'not_configured',message:'Session history is not configured for this server.',sessions:[]};
  const health=await request('/health');if(health.server_address!==target.host+':'+target.port)return {status:'wrong_server',message:'Session collector belongs to a different server.',sessions:[]};
  const players=await request('/players');const matches=players.filter(player=>player.name===name);
  if(matches.length!==1)return {status:'not_found',message:'No unique recorded history for this exact name yet.',sessions:[]};
  const profile=await request('/players/'+encodeURIComponent(matches[0].player_key));
  return {status:'ok',name:profile.name,identity:'name-only',lastPollAt:health.last_poll_at,stale:!!health.last_error||!health.last_poll_at||Date.now()/1000-health.last_poll_at>90,totalSessions:profile.total_sessions,totalTimeSeconds:profile.total_time_seconds,currentSessionSeconds:profile.current_session_seconds,sessions:profile.sessions.slice(0,100).map(row=>({startedAt:row.started_at,endedAt:row.ended_at,score:row.score}))};
 }};
}
