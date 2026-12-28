import { fireEvent, render, screen } from '@testing-library/preact';
import { beforeEach, describe, expect, it } from 'vitest';

import { ThemePicker } from '../components/theme-picker.tsx';
import { stubMatchMedia } from './helpers.ts';

const THEME_STORAGE_KEY = 'selected-theme';

function radioByName(label: string): HTMLInputElement {
  return screen.getByRole('radio', { name: label });
}

beforeEach(() => {
  stubMatchMedia(false);
});

describe('ThemePicker defaults', () => {
  it('should default to the light theme when the system prefers light and nothing is stored', () => {
    render(<ThemePicker />);

    expect(radioByName('Light')).toBeChecked();
    expect(radioByName('Dark')).not.toBeChecked();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-light');
  });

  it('should default to the dark theme when the system prefers dark and nothing is stored', () => {
    stubMatchMedia(true);

    render(<ThemePicker />);

    expect(radioByName('Dark')).toBeChecked();
    expect(radioByName('Light')).not.toBeChecked();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-dark');
  });

  it('should prefer the stored theme over the system color scheme', () => {
    stubMatchMedia(true);
    localStorage.setItem(THEME_STORAGE_KEY, 'dracula');

    render(<ThemePicker />);

    expect(radioByName('Dracula')).toBeChecked();
    expect(radioByName('Dark')).not.toBeChecked();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dracula');
  });
});

describe('ThemePicker selection', () => {
  it('should update the selected radio and persist the choice when a user picks a theme', () => {
    render(<ThemePicker />);
    const night = radioByName('Night');

    fireEvent.click(night);

    expect(night).toBeChecked();
    expect(radioByName('Light')).not.toBeChecked();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('night');
  });

  it('should ignore a change event whose radio is not checked', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'custom-light');
    render(<ThemePicker />);
    const coffee = radioByName('Coffee');

    coffee.checked = false;
    fireEvent.change(coffee);

    expect(radioByName('Light')).toBeChecked();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('custom-light');
  });
});
