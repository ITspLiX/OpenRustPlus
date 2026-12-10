export function summarizeTeamStats(data) {
  const members = Array.isArray(data?.members) ? data.members : [];
  if (!['ok', 'stale'].includes(data?.status)) return { available: false, covered: 0, total: members.length };
  const rows = members.filter(m => [m.stats?.kills, m.stats?.deaths].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0));
  if (!rows.length) return { available: false, covered: 0, total: members.length };
  const kills = rows.reduce((n, m) => n + m.stats.kills, 0), deaths = rows.reduce((n, m) => n + m.stats.deaths, 0);
  return { available: true, kills, deaths, kd: (deaths ? kills / deaths : kills).toFixed(2), covered: rows.length, total: members.length };
}
