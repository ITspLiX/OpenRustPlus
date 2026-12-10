export function eventAnnouncement(event, announce = {}) {
  const normal = announce[event.kind];
  if (event.kind !== 'daynight' || event.phase !== 'night') return normal;
  return { chat: !!(normal?.chat || announce.nightfall?.chat), discord: !!(normal?.discord || announce.nightfall?.discord) };
}
