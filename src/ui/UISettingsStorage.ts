import type { TrackDebugKey } from '../track/Track';

export const CURRENT_UI_SETTINGS_VERSION = 2;

export type UISettings = {
  version: typeof CURRENT_UI_SETTINGS_VERSION;
  showCrashPointsOnTrack: boolean;
  trackDebug: Record<TrackDebugKey, boolean>;
};

const STORAGE_KEY = 'racelab.ui-settings';
const LEGACY_KEYS = ['racelab.stats-visualization.v1', 'racelab.track-debug.v1'];

export class UISettingsStorage {
  static load():UISettings {
    try {
      const raw=localStorage.getItem(STORAGE_KEY);
      if(!raw)return UISettingsStorage.migrate();
      const parsed=JSON.parse(raw) as Partial<UISettings>;
      if(parsed.version!==CURRENT_UI_SETTINGS_VERSION)return UISettingsStorage.migrate();
      const result=defaults();
      result.showCrashPointsOnTrack=parsed.showCrashPointsOnTrack===true;
      for(const key of Object.keys(result.trackDebug) as TrackDebugKey[])result.trackDebug[key]=parsed.trackDebug?.[key]===true;
      return result;
    } catch { return UISettingsStorage.migrate(); }
  }

  static save(settings:UISettings):void {
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(settings)); } catch { /* In-memory settings remain active. */ }
  }

  private static migrate():UISettings {
    const result=defaults();
    try {
      localStorage.setItem(STORAGE_KEY,JSON.stringify(result));
      for(const key of LEGACY_KEYS)localStorage.removeItem(key);
    } catch { /* Defaults still apply when localStorage is unavailable. */ }
    return result;
  }
}

function defaults():UISettings {
  return {
    version:CURRENT_UI_SETTINGS_VERSION,
    showCrashPointsOnTrack:false,
    trackDebug:{centerLine:false,checkpoints:false,nodes:false,segmentTypes:false,cornerTypes:false,apexes:false,validation:false},
  };
}
