// A policy close is final. Failed upgrades need an HTTP check because browsers
// hide their HTTP status behind WebSocket close code 1006.
export async function sessionStillValid(closeCode, fetchFn = fetch) {
  if (closeCode === 1008) return false;
  try {
    const response = await fetchFn('/api/me', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return response.status !== 401 && response.status !== 403;
  } catch { return true; } // Temporary network failures retain reconnect behavior.
}
