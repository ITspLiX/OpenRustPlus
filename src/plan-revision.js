export function checkPlanRevision(plan, expectedRevision) {
  // Older API clients may omit the field. Current builders always supply it.
  if (expectedRevision === undefined) return;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw Object.assign(new Error('Invalid expected plan revision.'), {code:400});
  if (expectedRevision !== (plan?.revision || 0)) throw Object.assign(new Error('The shared plan changed. The latest plan has been loaded; review it and try again.'), {code:409});
}
