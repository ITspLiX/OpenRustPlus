// Small single-resource cache: responses from a previous account/server never win.
export function createScopedResource(load, changed = () => {}, ttl = 30000, now = Date.now) {
  let key, generation = 0, next = 0, pending = false;
  let state = { status: 'idle', value: null };
  function reset() { generation++; key = undefined; next = 0; pending = false; state = { status: 'idle', value: null }; }
  function get(scope) {
    if (scope !== key) { reset(); key = scope; }
    if (!pending && now() >= next) {
      pending = true; const request = generation;
      state = { ...state, status: 'loading' };
      Promise.resolve().then(() => load(scope)).then(value => {
        if (request !== generation) return;
        state = { status: 'ready', value };
      }, () => {
        if (request !== generation) return;
        state = { status: 'error', value: null };
      }).finally(() => {
        if (request !== generation) return;
        pending = false; next = now() + ttl; changed();
      });
    }
    return state;
  }
  return { get, reset };
}
