const $ = (selector) => document.querySelector(selector);
async function api(method, url, body) {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Sign in to OpenRustPlus first.');
  return data;
}
function message(text, error = false) { $('#accountMessage').textContent = text; $('#accountMessage').className = error ? 'err' : ''; }
async function load() {
  const [me, steam, invites] = await Promise.all([api('GET', '/api/me'), api('GET', '/api/me/steam'), api('GET', '/api/me/builder-invites')]);
  $('#accountName').textContent = me.username;
  const discord=await api('GET','/api/me/discord');
  $('#discordStatus').textContent=discord.discordId?`Linked Discord: ${discord.discordName||discord.discordId} (${discord.discordId})`:discord.configured?'No Discord account linked.':'Discord OAuth must first be configured by an administrator.';
  $('#linkDiscord').disabled=!discord.configured;$('#linkDiscord').classList.toggle('hidden',!!discord.discordId);$('#unlinkDiscord').classList.toggle('hidden',!discord.discordId);
  if(me.role==='admin'){const config=await api('GET','/api/settings/discord-login');$('#discordLoginSetup').hidden=false;$('#discordRedirect').textContent=config.redirectUri;$('#discordClientId').value=config.clientId||'';$('#discordConfigForm').querySelector('button').disabled=config.fromEnvironment;}
  $('#steamStatus').textContent = steam.steamId ? `Verified Steam ID: ${steam.steamId}` : steam.available ? 'No Steam account linked.' : steam.message;
  $('#friendsStatus').textContent = steam.friendsConfigured ? 'The Steam friends picker is configured. Load friends from either builder’s invitation dialog after linking Steam.' : 'Manual Steam ID invitations are available. An administrator can enable the friends picker under Admin → Steam friends.';
  $('#linkSteam').classList.toggle('hidden', !!steam.steamId); $('#linkSteam').disabled = !steam.available;
  $('#unlinkSteam').classList.toggle('hidden', !steam.steamId);
  renderInvites($('#incomingInvites'), invites.incoming, true);
  renderInvites($('#outgoingInvites'), invites.outgoing, false);
}
function renderInvites(root, invitations, incoming, canAccept = true) {
  if (!invitations.length) { root.textContent = incoming ? 'No pending invitations.' : 'No invitations awaiting a reply.'; return; }
  root.replaceChildren(...invitations.map((invite) => {
    const row = document.createElement('div'); row.className = 'invite-row';
    const name = document.createElement('strong'); name.textContent = `${invite.name} · ${invite.kind === 'base' ? 'Base' : 'Ship'}`;
    const detail = document.createElement('p'); detail.className = 'dim';
    detail.textContent = `${incoming ? `From ${invite.invitedBy}` : `To ${invite.recipient || 'Steam user not joined yet'} (${invite.steamId})`} · ${invite.serverName} · Expires ${new Date(invite.expiresAt).toLocaleDateString('en-US')}`;
    row.append(name, detail);
    if (incoming) {
      const accept = document.createElement('button'); accept.className = 'primary'; accept.textContent = canAccept ? 'Accept and open' : 'Member access required'; accept.disabled = !canAccept;
      if (!canAccept) { const help = document.createElement('p'); help.className = 'hint'; help.textContent = 'Accept a dashboard session invitation or ask an administrator for member access, then return here to accept this builder invitation.'; row.append(help); }
      accept.onclick = async () => {
        accept.disabled = true;
        try {
          const result = await api('POST', `/api/me/builder-invites/${encodeURIComponent(invite.id)}/accept`, {});
          if (result.available) location.assign(result.href);
          else { message(`Invitation accepted. Ask an administrator to connect ${result.serverName || 'the invited Rust server'} before opening this builder.`); await load(); }
        } catch (error) { message(error.message, true); accept.disabled = false; }
      };
      row.append(accept);
    }
    const remove = document.createElement('button'); remove.textContent = incoming ? 'Decline' : 'Cancel invitation';
    remove.onclick = async () => { try { await api('DELETE', `/api/me/builder-invites/${encodeURIComponent(invite.id)}`); await load(); } catch (error) { message(error.message, true); } };
    row.append(remove); return row;
  }));
}
$('#linkSteam').onclick = async () => {
  $('#linkSteam').disabled = true;
  try { const result = await api('POST', '/api/me/steam/start', {}); location.assign(result.url); }
  catch (error) { message(error.message, true); $('#linkSteam').disabled = false; }
};
$('#unlinkSteam').onsubmit = async (event) => {
  event.preventDefault();
  try { await api('DELETE', '/api/me/steam', { password: $('#unlinkPassword').value }); $('#unlinkPassword').value = ''; message('Steam account unlinked.'); await load(); }
  catch (error) { message(error.message, true); }
};
const params = new URLSearchParams(location.search);
$('#linkDiscord').onclick=async()=>{try{const result=await api('POST','/api/me/discord/start',{});location.assign(result.url);}catch(error){message(error.message,true);}};
$('#unlinkDiscord').onsubmit=async event=>{event.preventDefault();try{await api('DELETE','/api/me/discord',{password:$('#discordUnlinkPassword').value});$('#discordUnlinkPassword').value='';message('Discord account unlinked.');await load();}catch(error){message(error.message,true);}};
$('#discordConfigForm').onsubmit=async event=>{event.preventDefault();try{await api('PUT','/api/settings/discord-login',{clientId:$('#discordClientId').value,clientSecret:$('#discordClientSecret').value});$('#discordClientSecret').value='';message('Discord sign-in configured. You can link your account now.');await load();}catch(error){message(error.message,true);}};
if(params.get('discord')==='linked')message('Discord account linked successfully.');
if(params.has('discordError'))message(params.get('discordError'),true);
if (params.get('steam') === 'linked') message('Steam account linked successfully.');
if (params.has('steamError')) message(params.get('steamError'), true);
if (location.search) history.replaceState(null, '', '/account.html');
load().catch((error) => message(error.message, true));
