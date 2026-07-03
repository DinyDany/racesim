export type UIRefreshConfig = {
  familyPanelRefreshMs: number;
  selectedFamilyPanelRefreshMs: number;
  statisticsPanelRefreshMs: number;
};

export const DEFAULT_UI_REFRESH_CONFIG: UIRefreshConfig = {
  familyPanelRefreshMs: 250,
  selectedFamilyPanelRefreshMs: 250,
  statisticsPanelRefreshMs: 500,
};
