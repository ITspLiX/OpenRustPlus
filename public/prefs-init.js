// Apply local presentation hints before the stylesheet to avoid a flash on first paint.
try {
  const theme = localStorage.getItem('orp.theme');
  if (['system', 'light', 'dark', 'taiga', 'rust', 'bumbar', 'nordlicht', 'fieldnotes', 'splix'].includes(theme)) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === 'system' ? 'light dark' : ['light', 'taiga', 'fieldnotes'].includes(theme) ? 'light' : 'dark';
  }
  localStorage.removeItem('orp.lang');
} catch { /* storage may be unavailable */ }
