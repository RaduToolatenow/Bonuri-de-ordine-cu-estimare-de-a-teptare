/**
 * The theme choice (D-025): Auto follows the device; Luminos and Întunecat force a theme.
 * It is kept on this device only. A device that refuses storage still switches for the page.
 */
export type Theme = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'theme';

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

/** tokens.css reads data-theme to set color-scheme; without it, the device decides. */
export function applyTheme(theme: Theme) {
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

export function saveTheme(theme: Theme) {
  applyTheme(theme);
  try {
    if (theme === 'auto') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage refused (private mode, a locked kiosk): the choice lasts for this page only.
  }
}
