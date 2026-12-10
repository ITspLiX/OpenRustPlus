export function setupSteamInvite({ kind, resourceId, canManage }) {
  const button = document.querySelector('#inviteSteam');
  button.classList.toggle('hidden', !canManage);
  if (!canManage) return;
  const dialog = document.createElement('dialog'); dialog.className = 'invite-dialog';
  dialog.innerHTML = '<form><h2>Invite by Steam ID</h2><p>You can invite a Steam ID before its owner joins. They sign in with Steam, then accept under Account. Member access is required before they can build.</p><div class="friend-picker"><button type="button" data-load-friends>Load Steam friends</button><p class="hint" data-friends-status aria-live="polite">Choose a linked friend or enter a Steam ID below.</p><label class="hidden" data-friends-filter>Find a friend<input type="search" data-friends-search placeholder="Search name or Steam ID"></label><div data-friends-list class="friend-list"></div></div><label>Steam ID<input name="steamId" inputmode="numeric" pattern="7656119[0-9]{10}" maxlength="17" placeholder="7656119…" required></label><p class="err" role="alert"></p><div class="row"><button type="button" data-cancel>Cancel</button><button type="submit" class="primary">Send builder invitation</button></div></form>';
  document.body.append(dialog);
  button.onclick = () => { const status = dialog.querySelector('[role="alert"]'); status.textContent = ''; status.className = 'err'; dialog.querySelector('[data-cancel]').textContent = 'Cancel'; dialog.showModal(); };
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  let friends = [];
  const renderFriends = () => {
    const query = dialog.querySelector('[data-friends-search]').value.trim().toLowerCase();
    const matches = friends.filter((friend) => `${friend.name} ${friend.steamId}`.toLowerCase().includes(query));
    const rows = matches.slice(0, 100).map((friend) => {
      const row = document.createElement('div'); row.className = 'friend-choice';
      const select = document.createElement('button'); select.type = 'button'; select.disabled = !friend.canInvite;
      select.textContent = `${friend.name} · ${friend.steamId}`; select.title = friend.reason || 'Select this friend';
      select.onclick = () => { const input = dialog.querySelector('[name="steamId"]'); input.value = friend.steamId; input.focus(); };
      row.append(select);
      if (friend.reason) { const note = document.createElement('small'); note.textContent = friend.reason; row.append(note); }
      return row;
    });
    if (!matches.length) { const empty = document.createElement('p'); empty.className = 'hint'; empty.textContent = 'No matching linked Steam friends.'; rows.push(empty); }
    if (matches.length > 100) { const more = document.createElement('p'); more.className = 'hint'; more.textContent = `${matches.length - 100} more friends. Narrow the search to find them.`; rows.push(more); }
    dialog.querySelector('[data-friends-list]').replaceChildren(...rows);
  };
  dialog.querySelector('[data-friends-search]').oninput = renderFriends;
  dialog.querySelector('[data-load-friends]').onclick = async () => {
    const load = dialog.querySelector('[data-load-friends]'), status = dialog.querySelector('[data-friends-status]'); load.disabled = true;
    status.textContent = 'Loading Steam friends…';
    try {
      const response = await fetch('/api/me/steam/friends'); const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load Steam friends.');
      friends = result.friends || [];
      dialog.querySelector('[data-friends-filter]').classList.toggle('hidden', !friends.length);
      if (result.state === 'ready') {
        status.textContent = `${friends.length} friends have linked accounts here. ${result.unlinkedFriends || 0} other Steam friends are not linked here; enter their Steam ID manually to invite them.`;
        renderFriends();
      } else {
        dialog.querySelector('[data-friends-list]').replaceChildren(); status.textContent = result.message;
        if (result.state === 'link_required') { const link = document.createElement('a'); link.href = '/account.html'; link.target = '_blank'; link.rel = 'noopener'; link.textContent = ' Open Account'; status.append(link); }
      }
    } catch (error) { status.textContent = error.message; }
    finally { load.disabled = false; }
  };
  dialog.querySelector('form').onsubmit = async (event) => {
    event.preventDefault();
    const submit = dialog.querySelector('[type="submit"]'); submit.disabled = true;
    try {
      const response = await fetch('/api/builder-invites', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, resourceId, steamId: dialog.querySelector('[name="steamId"]').value.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send the invitation.');
      const status = dialog.querySelector('[role="alert"]'); status.className = 'hint'; status.textContent = 'Invitation sent. The recipient can accept it under Account → Builder invitations.'; dialog.querySelector('[data-cancel]').textContent = 'Close';
    } catch (error) { const status = dialog.querySelector('[role="alert"]'); status.className = 'err'; status.textContent = error.message; }
    finally { submit.disabled = false; }
  };
}
