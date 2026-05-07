/**
 * Settings persistence layer — client-side store with caching
 * Uses the smartDumpSettings API endpoints
 */
import { cache } from '../cache.js';
import { smartDumpSettings } from '../api.js';

const SETTINGS_CACHE_KEY = 'smart-dump-settings';

export const settingsStore = {
  async get() {
    try {
      const data = await smartDumpSettings.get();
      if (data?.settings) {
        cache.set(SETTINGS_CACHE_KEY, data.settings);
        return data.settings;
      }
      throw new Error('No settings');
    } catch (e) {
      console.error('[SettingsStore] GET failed, using defaults:', e.message);
      // Return defaults on error
      const { DEFAULT_SETTINGS } = await import('../lib/settingsSchema.js');
      return DEFAULT_SETTINGS;
    }
  },

  async set(updates) {
    try {
      const result = await smartDumpSettings.update(updates);
      if (result?.settings) {
        cache.set(SETTINGS_CACHE_KEY, result.settings);
        // Notify any listeners
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('settings-updated', { detail: result.settings })
          );
        }
        return result.settings;
      }
      throw new Error('No settings returned');
    } catch (e) {
      console.error('[SettingsStore] SET failed:', e.message);
      throw e;
    }
  },
};
