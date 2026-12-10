export function monumentLabelForToken(token) {
  const words = String(token || '')
    .replace(/_display_name$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return words
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\s+Monument(?:\s+Name)?$/i, '')
    .trim();
}
