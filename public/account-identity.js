// The WebSocket identity is authoritative for permissions. Only retain the fetched
// profile label when it still belongs to exactly the same local and Steam account.
export function mergeAccountIdentity(previous, current) {
  if (!current || !previous || current.username !== previous.username || current.steamId !== previous.steamId || current.discordId !== previous.discordId) return current;
  return { ...current, displayName: current.displayName || previous.displayName || current.username };
}
