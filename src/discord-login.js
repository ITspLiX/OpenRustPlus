import {randomBytes,createHash} from 'node:crypto';
export function createDiscordLogin({config,fetchFn=fetch,now=Date.now}){
 const pending=new Map(),hash=value=>createHash('sha256').update(value||'').digest('hex');
 return {
  configured(){const c=config();return !!(c.clientId&&c.clientSecret);},
  begin({origin,browser,username=null,session=''}){
   const c=config();if(!c.clientId||!c.clientSecret)throw Error('Discord sign-in is not configured by the administrator yet.');
   for(const [key,value]of pending)if(value.expiresAt<=now())pending.delete(key);if(pending.size>=500)throw Error('Too many Discord sign-in requests.');
   const state=randomBytes(32).toString('base64url'),redirect=origin+'/api/login/discord/callback';pending.set(state,{origin,browser:hash(browser),username,session:hash(session),expiresAt:now()+600000,redirect});
   const url=new URL('https://discord.com/oauth2/authorize');for(const [key,value]of Object.entries({client_id:c.clientId,response_type:'code',scope:'identify',redirect_uri:redirect,state,prompt:'consent'}))url.searchParams.set(key,value);return url.href;
  },
  async finish(params,{origin,browser,username=null,session=''}){
   if([...params.keys()].some(key=>params.getAll(key).length!==1))throw Error('Invalid Discord response.');const state=params.get('state'),ticket=pending.get(state);pending.delete(state);
   if(!ticket||ticket.expiresAt<=now()||ticket.origin!==origin||ticket.browser!==hash(browser)||ticket.username!==username||ticket.session!==hash(session)||params.get('error')||!params.get('code')||(params.has('iss')&&params.get('iss')!=='https://discord.com'))throw Error('Discord login expired or belongs to another browser session.');
   const c=config(),body=new URLSearchParams({client_id:c.clientId,client_secret:c.clientSecret,grant_type:'authorization_code',code:params.get('code'),redirect_uri:ticket.redirect});
   const response=await fetchFn('https://discord.com/api/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:body.toString(),redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Discord authorization failed.');const token=await response.json();if(typeof token.access_token!=='string'||!String(token.scope||'').split(' ').includes('identify'))throw Error('Discord did not grant identity access.');
   const profile=await fetchFn('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});if(!profile.ok)throw Error('Discord identity lookup failed.');const user=await profile.json();if(!/^\d{17,20}$/.test(user.id||'')||user.bot)throw Error('Invalid Discord user identity.');return {id:user.id,name:String(user.global_name||user.username||user.id).replace(/[\u0000-\u001f\u007f]/g,'').slice(0,80)};
  }
 };
}
