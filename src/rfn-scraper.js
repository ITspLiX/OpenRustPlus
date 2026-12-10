import {chromium} from 'playwright-core';
export const RFN_URL='https://rustfornoobs.com/leaderboard';
export const RFN_SERVER='Solo Duo Trio Quad | Monthly | EU';
export function parseLeaderboardRows(rows){
 const num=value=>{const text=String(value).trim();if(!/^\d[\d.,\s]*$/.test(text))return null;const n=Number(text.replace(/[.,\s]/g,''));return Number.isSafeInteger(n)&&n>=0?n:null;};
 return rows.filter(r=>r.length>=10).map(r=>({rank:num(r[0]),name:String(r[1]).trim(),kills:num(r[2]),deaths:num(r[3]),kd:num(r[4]),killDistance:num(r[5]),scientists:num(r[6]),bradleys:num(r[7]),helicopters:num(r[8]),rockets:num(r[9])}));
}
export function parseLeaderboardCategories(tables){
 const categories={};for(const [index,table] of tables.entries()){
  const name=['PVP','Gambling','Looted','Gathered'][index];if(!name||index===0)continue;
  const rows=table.rows.filter(row=>row.length===table.headers.length&&row.length>2);
  if(rows.length>1)throw new Error('Ambiguous category results.');
  categories[name]=rows.length?table.headers.slice(2).map((label,i)=>({label:String(label).replace(/[^\p{L}\p{N}\s/()-]/gu,'').trim(),value:/^\d[\d.,\s]*$/.test(rows[0][i+2])?Number(rows[0][i+2].replace(/[.,\s]/g,'')):null})):[];
 }return categories;
}
export function validateStatsQuery(value){
 if(!value||!['wipe','lifetime'].includes(value.range)||!Array.isArray(value.members)||value.members.length>12)throw new Error('Invalid team statistics query.');
 const members=value.members.map(m=>({steamId:String(m.steamId||''),name:String(m.name||'').slice(0,80)}));
 if(members.some(m=>!/^7656119\d{10}$/.test(m.steamId)))throw new Error('Team members must have valid Steam64 IDs.');
 return {range:value.range,members};
}
export async function scrapeRfnTeam(query,{executablePath=process.env.CHROMIUM_PATH,timeout=90000}={}){
 const {range,members}=validateStatsQuery(query);
 const browser=await chromium.launch({executablePath,headless:true,args:['--disable-dev-shm-usage']});
 const kill=setTimeout(()=>browser.close().catch(()=>{}),timeout);kill.unref?.();
 try{
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{const u=new URL(route.request().url());return u.hostname==='rustfornoobs.com'?route.continue():route.abort();});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  await page.goto(RFN_URL,{waitUntil:'networkidle'});
  // The prerendered controls precede the Blazor circuit's first render.
  await page.waitForTimeout(1200);
  const buttons=page.getByRole('button'),serverMenu=page.locator('button[id^="dropdownMenuButton_"]');await serverMenu.click();
  await buttons.filter({hasText:/europe/i}).click();await page.getByText(RFN_SERVER,{exact:true}).click();
  await serverMenu.filter({hasText:RFN_SERVER}).waitFor();
  await serverMenu.click();
  await page.getByRole('button',{name:range==='wipe'?'Since wipe':'Lifetime',exact:true}).click();
  await page.waitForTimeout(1200);
  const results=[];
  for(const member of members){
   const input=page.getByPlaceholder('Search by ID or username');await input.fill(member.steamId);await input.blur();
   await page.evaluate(()=>{window.__orpStatsMutations=0;window.__orpStatsObserver?.disconnect();const parent=document.querySelector('table')?.parentElement;if(!parent)throw Error('Leaderboard table missing');window.__orpStatsObserver=new MutationObserver(changes=>{if(changes.some(c=>c.target.closest?.('table')||Array.from(c.removedNodes).some(n=>n.nodeName==='TABLE'||n.nodeName==='TR')))window.__orpStatsMutations++;});window.__orpStatsObserver.observe(parent,{childList:true,subtree:true,characterData:true});});
   await page.locator('a').filter({hasText:/^Search$/}).click();
   // Require a fresh table update; never reuse the previous member's row.
   await page.waitForFunction(()=>window.__orpStatsMutations>0);
   await page.waitForTimeout(700);
   await page.locator('a').filter({hasText:/^Search$/}).waitFor({state:'visible'});
   const rows=await page.locator('table:visible tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.querySelectorAll('td')).map(c=>c.textContent.trim())));
   const parsed=parseLeaderboardRows(rows);
   if(parsed.length>1)throw new Error('Leaderboard returned ambiguous player results ('+parsed.length+' rows).');
   const tables=await page.locator('table').evaluateAll(tables=>tables.map(table=>({headers:Array.from(table.querySelectorAll('th')).map(x=>x.textContent.trim()),rows:Array.from(table.querySelectorAll('tbody tr')).map(row=>Array.from(row.querySelectorAll('td')).map(x=>x.textContent.trim()))})));
   results.push({...member,stats:parsed[0]||null,categories:parseLeaderboardCategories(tables),match:'steamid'});
  }
  return {source:RFN_URL,server:RFN_SERVER,range,updatedAt:Date.now(),members:results};
 }finally{clearTimeout(kill);await browser.close();}
}
