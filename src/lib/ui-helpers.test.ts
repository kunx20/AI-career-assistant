import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTypedLength } from '../components/ui/TypewriterCaret';

test('computeTypedLength reveals full string immediately when reducedMotion is enabled', () => {
  assert.equal(computeTypedLength(24, 0, 36, true), 24);
  assert.equal(computeTypedLength(24, -100, 36, true), 24);
});

test('computeTypedLength advances monotonically with elapsed time and clamps at totalLength', () => {
  assert.equal(computeTypedLength(20, 0, 40, false), 0);
  assert.equal(computeTypedLength(20, 250, 40, false), 10);
  assert.equal(computeTypedLength(20, 500, 40, false), 20);
  assert.equal(computeTypedLength(20, 5000, 40, false), 20);
});
