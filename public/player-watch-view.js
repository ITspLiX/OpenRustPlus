const order={on_server:0,other_server:1,steam_online:2,steam_offline:3,offline:4,unknown:5};
export function visibleWatchedPlayers(players,{query='',status='all'}={}){
 const needle=query.trim().toLocaleLowerCase();
 return (players||[]).filter(player=>(status==='all'||player.status===status)&&(!needle||(player.name+' '+player.steamId).toLocaleLowerCase().includes(needle))).sort((a,b)=>(order[a.status]??5)-(order[b.status]??5)||a.name.localeCompare(b.name)||a.steamId.localeCompare(b.steamId));
}
