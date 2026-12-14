import { isPerformanceProfile, type PerformanceProfile } from './performance.ts';

export const GRAPHICS_PROFILE_STORAGE_KEY = 'hatka:graphics-profile:v1';
export const AUTO_LAUNCH_STORAGE_KEY = 'hatka:auto-launch:v1';

export interface LaunchPreferences {
  performanceProfile: PerformanceProfile;
  autoLaunch: boolean;
}

export const DEFAULT_LAUNCH_PREFERENCES: LaunchPreferences = {
  performanceProfile: 'balanced',
  autoLaunch: false,
};

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Reads persisted graphics profile and auto-launch preferences from storage,
 * falling back cleanly when storage is unavailable or contains invalid values.
 */
export function readLaunchPreferences(
  storage: Pick<Storage, 'getItem'> | undefined = defaultStorage(),
): LaunchPreferences {
  if (!storage) return { ...DEFAULT_LAUNCH_PREFERENCES };
  try {
    const rawProfile = storage.getItem(GRAPHICS_PROFILE_STORAGE_KEY);
    const rawAutoLaunch = storage.getItem(AUTO_LAUNCH_STORAGE_KEY);
    return {
      performanceProfile:
        rawProfile && isPerformanceProfile(rawProfile)
          ? rawProfile
          : DEFAULT_LAUNCH_PREFERENCES.performanceProfile,
      autoLaunch: rawAutoLaunch === 'true',
    };
  } catch {
    return { ...DEFAULT_LAUNCH_PREFERENCES };
  }
}

/**
 * Persists the selected graphics preset in storage.
 */
export function writeGraphicsProfile(
  performanceProfile: PerformanceProfile,
  storage: Pick<Storage, 'setItem'> | undefined = defaultStorage(),
) {
  if (!storage) return;
  try {
    storage.setItem(GRAPHICS_PROFILE_STORAGE_KEY, performanceProfile);
  } catch {
    // Ignore storage write failures (private mode / quota).
  }
}

/**
 * Persists the auto-launch flag in storage.
 */
export function writeAutoLaunch(
  autoLaunch: boolean,
  storage: Pick<Storage, 'setItem'> | undefined = defaultStorage(),
) {
  if (!storage) return;
  try {
    storage.setItem(AUTO_LAUNCH_STORAGE_KEY, autoLaunch ? 'true' : 'false');
  } catch {
    // Ignore storage write failures (private mode / quota).
  }
}
