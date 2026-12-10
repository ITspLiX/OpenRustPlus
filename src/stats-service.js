import http from 'node:http';
import {scrapeRfnTeam,validateStatsQuery} from './rfn-scraper.js';
let busy=false;const cache=new Map();
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
const server=http.createServer(async(req,res)=>{
 if(req.url==='/health'&&req.method==='GET')return send(res,200,{ok:true});
 if(req.url!=='/team'||req.method!=='POST')return send(res,404,{error:'Not found'});
 try{
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16000)throw new Error('Query too large.');}
  const query=validateStatsQuery(JSON.parse(raw)),key=JSON.stringify(query),entry=cache.get(key);
  if(entry&&Date.now()-entry.updatedAt<600000)return send(res,200,entry);
  if(busy)return send(res,429,{error:'Statistics refresh in progress. Please retry shortly.'});
  busy=true;try{const value=await scrapeRfnTeam(query);cache.set(key,value);if(cache.size>30)cache.delete(cache.keys().next().value);send(res,200,value);}finally{busy=false;}
 }catch(error){console.warn('[stats]',error.message);send(res,502,{error:'RustForNoobs statistics are temporarily unavailable. No values were inferred.'});}
});
server.listen(8090,'0.0.0.0');
