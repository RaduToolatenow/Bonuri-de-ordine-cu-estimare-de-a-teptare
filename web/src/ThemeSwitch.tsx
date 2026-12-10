import { useState } from 'react';
import { readTheme, saveTheme, Theme } from './theme';

const CHOICES: { theme: Theme; icon: string; label: string }[] = [
  { theme: 'auto', icon: '◐', label: 'Auto' },
  { theme: 'light', icon: '☀', label: 'Luminos' },
  { theme: 'dark', icon: '☾', label: 'Întunecat' },
];

/**
 * The theme switch (DS-008, D-025), in the corner of every screen. Native radios, so the
 * arrow keys move the choice; on a phone only the icons show, and each keeps its label.
 */
export function ThemeSwitch() {
  const [theme, setTheme] = useState(readTheme);

  function choose(next: Theme) {
    saveTheme(next);
    setTheme(next);
  }

  return (
    <fieldset className="theme-switch">
      <legend className="visually-hidden">Tema</legend>
      {CHOICES.map((choice) => (
        <label className="theme-option" key={choice.theme}>
          <input
            type="radio"
            name="theme"
            value={choice.theme}
            checked={theme === choice.theme}
            onChange={() => choose(choice.theme)}
          />
          <span className="theme-face">
            <span className="theme-icon" aria-hidden="true">
              {choice.icon}
            </span>
            <span className="theme-text">{choice.label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
