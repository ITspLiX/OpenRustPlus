export const CARGO_DOCK_MS = 10 * 60_000;
export const OIL_RIG_CRATE_MS = 15 * 60_000;
const ARRIVAL_RADIUS = 240;
const DEPARTURE_RADIUS = 340;
const OIL_RIG_RADIUS = 500;
const HARBOR_TOKEN = /^harbor.*display_name$/i;
const OIL_RIG_TOKEN = /oil.*rig|rig.*oil/i;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const harborName = (token) => String(token || '').replace(/_display_name$/i, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function updateCargoDock(markers, map, state = {}, now = Date.now()) {
  const harbors = (map?.monuments || []).filter((m) => HARBOR_TOKEN.test(m.token));
  const ship = (markers || []).find((m) => m.type === 'cargo');
  const previous = state.active;
  const near = ship && harbors.map((h) => ({ harbor: h, distance: distance(ship, h) }))
    .filter((x) => x.distance <= (previous?.token === x.harbor.token ? DEPARTURE_RADIUS : ARRIVAL_RADIUS))
    .sort((a, b) => a.distance - b.distance)[0];
  let active = previous || null;
  let candidate = state.candidate || null;
  const byHarbor = { ...(state.byHarbor || {}) };

  if (active && (!near || near.harbor.token !== active.token)) {
    byHarbor[active.token] = { ...active, departedAt: now, remainingMs: Math.max(0, CARGO_DOCK_MS - (now - active.arrivedAt)) };
    active = null;
  }

  if (!active && near) {
    if (candidate?.token === near.harbor.token) candidate = { ...candidate, samples: candidate.samples + 1 };
    else candidate = { token: near.harbor.token, samples: 1, arrivedAt: now };
    // Confirm proximity over two map polls to avoid starting the timer as the ship passes the harbor.
    if (candidate.samples >= 2) {
      active = { token: near.harbor.token, name: harborName(near.harbor.token), x: near.harbor.x, y: near.harbor.y, arrivedAt: candidate.arrivedAt };
      byHarbor[active.token] = active;
      candidate = null;
    }
  } else if (!near) candidate = null;

  if (active) {
    active = { ...active, x: near.harbor.x, y: near.harbor.y };
    byHarbor[active.token] = active;
  }
  return { active, candidate, byHarbor };
}

export function updateOilRigTimers(markers, map, state = {}, now = Date.now()) {
  const rigs = (map?.monuments || []).filter((m) => OIL_RIG_TOKEN.test(m.token));
  const chinooks = (markers || []).filter((m) => m.type === 'ch47');
  const timers = { ...(state.timers || {}) };
  const seen = Object.fromEntries(Object.entries(state.seen || {}).map(([key, ids]) => [key, [...ids]]));
  for (const rig of rigs) {
    const token = rig.token;
    const ids = seen[token] || (seen[token] = []);
    for (const heli of chinooks) {
      if (distance(heli, rig) > OIL_RIG_RADIUS) continue;
      const id = String(heli.id);
      if (ids.includes(id)) continue;
      ids.push(id);
      if (ids.length > 20) ids.shift();
      timers[token] = { token, name: harborName(token), x: rig.x, y: rig.y, startedAt: now, sourceMarkerId: id };
    }
  }
  for (const [token, timer] of Object.entries(timers)) if (now - timer.startedAt > OIL_RIG_CRATE_MS + 30 * 60_000) delete timers[token];
  return { timers, seen };
}
