export type HudPanelState = {
  x: number;
  y: number;
  collapsed: boolean;
};

export type HudLayout = Record<string, HudPanelState>;
export type HudPanelVisibility = Record<string, boolean>;

const STORAGE_KEY = 'racelab.hud-layout.v1';
const VISIBILITY_STORAGE_KEY = 'racelab.hud-panel-visibility.v1';
const LEGACY_FAMILY_PANEL_IDS = [
  'q-learning', 'neural', 'dqn', 'decision-tree', 'genetic',
  'qLearningFamilyPanel', 'neuralNetworkFamilyPanel', 'dqnFamilyPanel',
  'decisionTreeFamilyPanel', 'geneticFamilyPanel',
];

export class HudLayoutStorage {
  static load(): HudLayout {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {};
      return withoutLegacyFamilyPanels(parsed as HudLayout);
    } catch {
      return {};
    }
  }

  static save(layout: HudLayout): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // The HUD still works when the browser blocks localStorage access.
    }
  }

  static clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(VISIBILITY_STORAGE_KEY);
    } catch {
      // No further action is required; the in-memory layout can still be reset.
    }
  }

  static loadVisibility(): HudPanelVisibility {
    try {
      const raw=localStorage.getItem(VISIBILITY_STORAGE_KEY);if(!raw)return{};const parsed:unknown=JSON.parse(raw);return parsed&&typeof parsed==='object'?withoutLegacyFamilyPanels(parsed as HudPanelVisibility):{};
    } catch { return {}; }
  }

  static saveVisibility(visibility:HudPanelVisibility):void {
    try { localStorage.setItem(VISIBILITY_STORAGE_KEY,JSON.stringify(visibility)); } catch { /* Visibility remains available for the current session. */ }
  }
}

function withoutLegacyFamilyPanels<T>(source:Record<string,T>):Record<string,T>{
  const sanitized={...source};
  for(const id of LEGACY_FAMILY_PANEL_IDS)delete sanitized[id];
  return sanitized;
}
