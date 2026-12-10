export const THEMES = Object.freeze([
  ['system', 'System'], ['light', 'Light'], ['dark', 'Dark'], ['taiga', 'PIPPO 🐯'], ['rust', 'RUST'],
  ['splix', 'spLiX · Obsidian'], ['bumbar', 'bumbar · Hangar'], ['nordlicht', 'Nordlicht'], ['fieldnotes', 'Field Notes'],
]);
export const isTheme = (value) => THEMES.some(([key]) => key === value);
export const themeColorScheme = (theme) => theme === 'system' ? 'light dark' : ['light', 'taiga', 'fieldnotes'].includes(theme) ? 'light' : 'dark';
