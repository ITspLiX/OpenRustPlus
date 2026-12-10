export function steamProfileUrl(steamId) {
  const id = String(steamId ?? '');
  return /^7656119\d{10}$/.test(id) ? `https://steamcommunity.com/profiles/${id}` : null;
}
