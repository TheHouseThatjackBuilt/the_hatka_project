import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PERFORMANCE_OPTIONS,
  PERFORMANCE_PROFILES,
  renderDpr,
  isPerformanceProfile,
} from '../src/viewer/performance.ts';
import {
  AUTO_LAUNCH_STORAGE_KEY,
  DEFAULT_LAUNCH_PREFERENCES,
  GRAPHICS_PROFILE_STORAGE_KEY,
  readLaunchPreferences,
  writeAutoLaunch,
  writeGraphicsProfile,
} from '../src/viewer/launch-options.ts';

test('performance profiles cap resolution without oversampling low-DPR displays', () => {
  assert.equal(renderDpr('performance', 3), 1);
  assert.equal(renderDpr('balanced', 3), 1.5);
  assert.equal(renderDpr('quality', 3), 2);
  for (const profile of ['performance', 'balanced', 'quality'] as const) {
    assert.equal(renderDpr(profile, 0.8), 0.8);
    for (const invalid of [NaN, Infinity, 0, -1]) assert.equal(renderDpr(profile, invalid), 1);
  }
});

test('only supported graphics profiles can enter viewer options', () => {
  for (const value of ['performance', 'balanced', 'quality'])
    assert.ok(isPerformanceProfile(value));
  for (const value of ['', 'auto', 'vr', 'toString'])
    assert.equal(isPerformanceProfile(value), false);
});

test('performance options and profiles define expected presets and capabilities', () => {
  assert.deepEqual(PERFORMANCE_OPTIONS, [
    { value: 'performance', label: 'Лёгкий' },
    { value: 'balanced', label: 'Стандарт' },
    { value: 'quality', label: 'Максимум' },
  ]);

  const expected = {
    performance: {
      maxDpr: 1,
      shadowMapSize: 0,
      environmentIntensity: 0,
      contactShadows: false,
      localLights: false,
    },
    balanced: {
      maxDpr: 1.5,
      shadowMapSize: 1024,
      environmentIntensity: 0,
      contactShadows: false,
      localLights: false,
    },
    quality: {
      maxDpr: 2,
      shadowMapSize: 2048,
      environmentIntensity: 0.25,
      contactShadows: true,
      localLights: true,
    },
  } as const;

  for (const key of ['performance', 'balanced', 'quality'] as const) {
    const profile = PERFORMANCE_PROFILES[key];
    assert.equal(profile.maxDpr, expected[key].maxDpr);
    assert.equal(profile.shadowMapSize, expected[key].shadowMapSize);
    assert.equal(profile.environmentIntensity, expected[key].environmentIntensity);
    assert.equal(profile.contactShadows, expected[key].contactShadows);
    assert.equal(profile.localLights, expected[key].localLights);
    assert.equal(typeof profile.description, 'string');
    assert.ok(profile.description.trim().length > 0);
  }
});

test('launch preferences handle valid, missing, invalid, and blocked storage', () => {
  assert.deepEqual(readLaunchPreferences(undefined), DEFAULT_LAUNCH_PREFERENCES);

  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };

  assert.deepEqual(readLaunchPreferences(storage), DEFAULT_LAUNCH_PREFERENCES);

  writeGraphicsProfile('quality', storage);
  writeAutoLaunch(true, storage);
  assert.equal(data.get(GRAPHICS_PROFILE_STORAGE_KEY), 'quality');
  assert.equal(data.get(AUTO_LAUNCH_STORAGE_KEY), 'true');
  assert.deepEqual(readLaunchPreferences(storage), {
    performanceProfile: 'quality',
    autoLaunch: true,
  });

  writeGraphicsProfile('performance', storage);
  writeAutoLaunch(false, storage);
  assert.equal(data.get(GRAPHICS_PROFILE_STORAGE_KEY), 'performance');
  assert.equal(data.get(AUTO_LAUNCH_STORAGE_KEY), 'false');
  assert.deepEqual(readLaunchPreferences(storage), {
    performanceProfile: 'performance',
    autoLaunch: false,
  });

  for (const invalidProfile of ['', 'ultra', 'toString']) {
    data.set(GRAPHICS_PROFILE_STORAGE_KEY, invalidProfile);
    data.set(AUTO_LAUNCH_STORAGE_KEY, 'yes');
    assert.deepEqual(readLaunchPreferences(storage), {
      performanceProfile: DEFAULT_LAUNCH_PREFERENCES.performanceProfile,
      autoLaunch: false,
    });
  }

  const blockedStorage = {
    getItem: () => {
      throw new Error('storage blocked');
    },
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
  assert.deepEqual(readLaunchPreferences(blockedStorage), DEFAULT_LAUNCH_PREFERENCES);
  assert.doesNotThrow(() => writeGraphicsProfile('quality', blockedStorage));
  assert.doesNotThrow(() => writeAutoLaunch(true, blockedStorage));
  assert.doesNotThrow(() => writeGraphicsProfile('quality', undefined));
  assert.doesNotThrow(() => writeAutoLaunch(true, undefined));

  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Access is denied', 'SecurityError');
    },
  });
  try {
    assert.deepEqual(readLaunchPreferences(), DEFAULT_LAUNCH_PREFERENCES);
    assert.doesNotThrow(() => writeGraphicsProfile('quality'));
    assert.doesNotThrow(() => writeAutoLaunch(true));
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  }
});
