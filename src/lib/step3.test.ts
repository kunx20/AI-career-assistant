import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFirebaseAuthCode, formatFriendlyAuthError } from './auth-errors';
import { computeHeadroomVisibility } from './headroom';

test('formatFriendlyAuthError maps Firebase error codes to polite Indian English without raw codes', () => {
  const blocked = formatFriendlyAuthError({ code: 'auth/popup-blocked', message: 'Firebase: Error (auth/popup-blocked).' });
  assert.match(blocked, /blocked the Google sign-in window/i);
  assert.doesNotMatch(blocked, /auth\/popup-blocked/);

  const closed = formatFriendlyAuthError(new Error('Firebase: Error (auth/popup-closed-by-user).'));
  assert.match(closed, /closed before sign-in finished/i);
  assert.doesNotMatch(closed, /Firebase:/);

  const network = formatFriendlyAuthError({ code: 'auth/network-request-failed' });
  assert.match(network, /internet connection/i);

  const unknown = formatFriendlyAuthError(new Error('Something cryptic happened'));
  assert.match(unknown, /Unable to complete Google sign-in/i);
  assert.doesNotMatch(unknown, /cryptic/);
});

test('extractFirebaseAuthCode reads code property or message pattern', () => {
  assert.equal(extractFirebaseAuthCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/network-request-failed).')),
    'auth/network-request-failed'
  );
  assert.equal(extractFirebaseAuthCode(null), null);
});

test('computeHeadroomVisibility stays visible near top, ignores jitter, hides on scroll down, shows on scroll up', () => {
  assert.deepEqual(computeHeadroomVisibility(0, 60, true), { visible: true, nextLastScrollY: 60 });
  assert.deepEqual(computeHeadroomVisibility(100, 106, true), { visible: true, nextLastScrollY: 100 });
  assert.deepEqual(computeHeadroomVisibility(100, 120, true), { visible: false, nextLastScrollY: 120 });
  assert.deepEqual(computeHeadroomVisibility(160, 145, false), { visible: true, nextLastScrollY: 145 });
  assert.deepEqual(computeHeadroomVisibility(200, 40, false), { visible: true, nextLastScrollY: 40 });
});
