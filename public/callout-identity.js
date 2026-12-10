export function calloutSiteKey(site) {
  return typeof site?.token === 'string' && [site.x, site.y].every(Number.isFinite)
    ? `${site.token}@${site.x.toFixed(3)},${site.y.toFixed(3)}` : null;
}

export function sameCallout(a, b) {
  return a.token === b.token && a.label === b.label && (a.siteKey || null) === (b.siteKey || null);
}

export function findCalloutOverride(positions, site, label, monuments) {
  const target = { token: site.token, label, siteKey: calloutSiteKey(site) };
  const exact = positions.find((p) => sameCallout(p, target));
  if (exact) return exact;
  // Legacy records are safe only when their token identifies one location.
  return monuments.filter((m) => m.token === site.token).length === 1
    ? positions.find((p) => !p.siteKey && p.token === site.token && p.label === label) : undefined;
}
