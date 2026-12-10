const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Interpolates moving map markers between Rust+ snapshots without inventing a new destination. */
export function createMarkerSmoother({ types = ['cargo', 'heli', 'ch47'], defaultDurationMs = 3000, minDurationMs = 500, maxDurationMs = 5000 } = {}) {
  const states = new Map();
  let previousAt = 0;

  const positionAt = (state, now) => {
    if (!state.durationMs) return { ...state.to, moving: false };
    const progress = clamp((now - state.startedAt) / state.durationMs, 0, 1);
    // Linear interpolation preserves steady speed across regular snapshots.
    // Easing every poll caused a repeated slow-down/acceleration every 3 s.
    const eased = progress;
    return {
      x: state.from.x + (state.to.x - state.from.x) * eased,
      y: state.from.y + (state.to.y - state.from.y) * eased,
      moving: progress < 1,
    };
  };

  function update(markers, receivedAt = Date.now(), now = receivedAt) {
    const present = new Set();
    for (const marker of markers || []) {
      if (!types.includes(marker.type) || marker.id == null || !Number.isFinite(marker.x) || !Number.isFinite(marker.y)) continue;
      const id = String(marker.id), target = { x: marker.x, y: marker.y };
      present.add(id);
      let state = states.get(id);
      if (!state) {
        state = { from: target, to: target, startedAt: receivedAt, durationMs: 0 };
        states.set(id, state);
      } else if (state.to.x !== target.x || state.to.y !== target.y) {
        const current = positionAt(state, now);
        const gap = previousAt ? receivedAt - previousAt : defaultDurationMs;
        state.from = { x: current.x, y: current.y };
        state.to = target;
        state.startedAt = receivedAt;
        state.durationMs = clamp(gap, minDurationMs, maxDurationMs);
      }
    }
    for (const id of states.keys()) if (!present.has(id)) states.delete(id);
    previousAt = receivedAt;
    return frame(now);
  }

  function frame(now = Date.now()) {
    const positions = new Map(); let moving = false;
    for (const [id, state] of states) {
      const position = positionAt(state, now);
      positions.set(id, position);
      moving ||= position.moving;
    }
    return { positions, moving };
  }

  function clear() { states.clear(); previousAt = 0; }
  return { update, frame, clear };
}
