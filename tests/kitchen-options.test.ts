import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KITCHEN_COUNTER_HEIGHT,
  KITCHEN_HEIGHT_STORAGE_KEY,
  readKitchenHeight,
  writeKitchenHeight,
} from '../src/viewer/kitchen-options.ts';

function storage(initial?: string) {
  let value = initial;
  return {
    getItem: () => value ?? null,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    value: () => value,
  };
}

test('reads supported kitchen height presets', () => {
  assert.equal(readKitchenHeight(storage('0.9')), 0.9);
  assert.equal(readKitchenHeight(storage('0.95')), 0.95);
  assert.equal(readKitchenHeight(storage('1')), 1);
});

test('falls back for malformed, unsupported, and blocked storage', () => {
  assert.equal(readKitchenHeight(storage('bad')), DEFAULT_KITCHEN_COUNTER_HEIGHT);
  assert.equal(readKitchenHeight(storage('0.8')), DEFAULT_KITCHEN_COUNTER_HEIGHT);
  assert.equal(
    readKitchenHeight({
      getItem: () => {
        throw new Error('blocked');
      },
    }),
    DEFAULT_KITCHEN_COUNTER_HEIGHT,
  );
});

test('writes valid height using kitchen storage key and rejects invalid values', () => {
  const writes: Array<[string, string]> = [];
  const target = { setItem: (key: string, value: string) => writes.push([key, value]) };
  writeKitchenHeight(target, 1);
  writeKitchenHeight(target, 0.8 as never);
  assert.deepEqual(writes, [[KITCHEN_HEIGHT_STORAGE_KEY, '1']]);
  assert.doesNotThrow(() =>
    writeKitchenHeight(
      {
        setItem: () => {
          throw new Error('blocked');
        },
      },
      0.9,
    ),
  );
});
