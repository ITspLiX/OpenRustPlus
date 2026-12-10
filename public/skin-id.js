export function normalizeSkinId(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (!/^\d{1,20}$/.test(text) || BigInt(text) > 18446744073709551615n) throw new Error('Enter a numeric Rust skin ID, or leave it blank to use the default skin.');
  return BigInt(text) === 0n ? '' : BigInt(text).toString();
}
