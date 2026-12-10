export function createPlayerWatchResource({ read, write, changed = () => {}, now = Date.now }) {
  let revision = 0, flight = null;
  let state = { players: [], loading: false, mutating: false, error: null, updatedAt: null };
  const update = patch => { state = { ...state, ...patch }; changed(state); };
  function refresh() {
    if (state.mutating) return Promise.resolve(false);
    if (flight) return flight;
    const request = revision;
    update({ loading: true });
    flight = Promise.resolve().then(read).then(players => {
      if (request !== revision) return false;
      update({ players, error: null, updatedAt: now() }); return true;
    }, error => {
      if (request !== revision) return false;
      update({ error: error.message || 'Status query failed.', players: state.players.map(p => ({ ...p, status: 'unknown', statusLabel: 'Status unavailable', checkedAt: null, statusSource: 'The latest status query failed.' })) });
      return false;
    }).finally(() => {
      flight = null; update({ loading: false });
      if (request !== revision && !state.mutating) void refresh();
    });
    return flight;
  }
  async function mutate(method, value) {
    if (state.mutating) return false;
    revision++; update({ mutating: true });
    try { const players = await write(method, value); update({ players, error: null }); return true; }
    finally { update({ mutating: false }); void refresh(); }
  }
  return { refresh, mutate, peek: () => state };
}
