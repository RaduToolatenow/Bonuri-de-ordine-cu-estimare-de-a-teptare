import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, readTheme } from '../src/theme';
import { ThemeSwitch } from '../src/ThemeSwitch';

const root = document.documentElement;

describe('ThemeSwitch (DS-008, D-025)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    root.removeAttribute('data-theme');
  });

  it('starts on Auto with nothing saved, leaving the theme to the device', () => {
    render(<ThemeSwitch />);

    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Auto' })).toBeChecked();
    expect(root).not.toHaveAttribute('data-theme');
  });

  it('forces dark when Întunecat is chosen and keeps it on the device; Auto clears both', async () => {
    const user = userEvent.setup();
    render(<ThemeSwitch />);

    await user.click(screen.getByRole('radio', { name: 'Întunecat' }));
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    await user.click(screen.getByRole('radio', { name: 'Luminos' }));
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('theme')).toBe('light');

    await user.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(root).not.toHaveAttribute('data-theme');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('applies the saved choice at start and shows it as checked', () => {
    localStorage.setItem('theme', 'dark');

    applyTheme(readTheme());
    render(<ThemeSwitch />);

    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByRole('radio', { name: 'Întunecat' })).toBeChecked();
  });

  it('falls back to Auto for an unknown saved value', () => {
    localStorage.setItem('theme', 'purple');

    expect(readTheme()).toBe('auto');
  });

  it('still switches for the page when the device refuses storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = userEvent.setup();

    expect(readTheme()).toBe('auto');
    render(<ThemeSwitch />);
    await user.click(screen.getByRole('radio', { name: 'Întunecat' }));

    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByRole('radio', { name: 'Întunecat' })).toBeChecked();
  });

  it('moves between the choices with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<ThemeSwitch />);

    await user.tab();
    expect(screen.getByRole('radio', { name: 'Auto' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('radio', { name: 'Luminos' })).toBeChecked();
    expect(root).toHaveAttribute('data-theme', 'light');
  });
});
