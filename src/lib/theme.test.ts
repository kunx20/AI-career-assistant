import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveThemePreference,
  resolveEffectiveTheme,
  resolveInitialTheme,
  getNextTheme,
  getNextThemePreference,
} from './theme';

test('resolveThemePreference preserves valid preferences and defaults invalid values to system', () => {
  assert.equal(resolveThemePreference('light'), 'light');
  assert.equal(resolveThemePreference('dark'), 'dark');
  assert.equal(resolveThemePreference('system'), 'system');
  assert.equal(resolveThemePreference(null), 'system');
  assert.equal(resolveThemePreference(undefined), 'system');
  assert.equal(resolveThemePreference('sepia'), 'system');
});

test('resolveEffectiveTheme resolves system against OS preference and honors explicit overrides', () => {
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
});

test('resolveInitialTheme honors stored preference over OS preference', () => {
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme('system', true), 'dark');
  assert.equal(resolveInitialTheme('system', false), 'light');
});

test('resolveInitialTheme falls back to OS preference when storage is empty or invalid', () => {
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('invalid', true), 'dark');
  assert.equal(resolveInitialTheme(undefined, false), 'light');
});

test('getNextTheme flips cleanly between light and dark', () => {
  assert.equal(getNextTheme('light'), 'dark');
  assert.equal(getNextTheme('dark'), 'light');
});

test('getNextThemePreference cycles light -> dark -> system -> light', () => {
  assert.equal(getNextThemePreference('light'), 'dark');
  assert.equal(getNextThemePreference('dark'), 'system');
  assert.equal(getNextThemePreference('system'), 'light');
});
