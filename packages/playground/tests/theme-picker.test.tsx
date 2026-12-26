import { fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemePicker } from '../components/theme-picker.tsx';
import { stubMatchMedia } from './helpers.ts';

const THEME_STORAGE_KEY = 'selected-theme';

function radioByName(label: string): HTMLInputElement {
  return screen.getByRole('radio', { name: label });
}

beforeEach(() => {
  localStorage.clear();
  stubMatchMedia(false);
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('ThemePicker defaults', () => {
  it('should default to the light theme when the system prefers light and nothing is stored', () => {
    render(<ThemePicker />);

    expect(radioByName('Light').checked).toBe(true);
    expect(radioByName('Dark').checked).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-light');
  });

  it('should default to the dark theme when the system prefers dark and nothing is stored', () => {
    stubMatchMedia(true);

    render(<ThemePicker />);

    expect(radioByName('Dark').checked).toBe(true);
    expect(radioByName('Light').checked).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-dark');
  });

  it('should prefer the stored theme over the system color scheme', () => {
    stubMatchMedia(true);
    localStorage.setItem(THEME_STORAGE_KEY, 'dracula');

    render(<ThemePicker />);

    expect(radioByName('Dracula').checked).toBe(true);
    expect(radioByName('Dark').checked).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dracula');
  });
});

describe('ThemePicker selection', () => {
  it('should update the selected radio and persist the choice when a user picks a theme', () => {
    render(<ThemePicker />);
    const night = radioByName('Night');

    fireEvent.click(night);

    expect(night.checked).toBe(true);
    expect(radioByName('Light').checked).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('night');
  });

  it('should ignore a change event whose radio is not checked', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'custom-light');
    render(<ThemePicker />);
    const coffee = radioByName('Coffee');

    coffee.checked = false;
    fireEvent.change(coffee);

    expect(radioByName('Light').checked).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-light');
  });
});
