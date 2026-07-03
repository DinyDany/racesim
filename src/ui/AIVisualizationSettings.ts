export type AIVisualizationMode = 'showAll' | 'showBestOnly' | 'showTop10' |
  'showTop25' | 'showActiveOnly' | 'hideAI' | 'showSelectedFamilyOnly';

export const DEFAULT_AI_VISUALIZATION_MODE: AIVisualizationMode = 'showTop10';

export function filterVisibleAgents<T extends { active: boolean; score: number }>(
  agents: T[], mode: AIVisualizationMode, familySelected: boolean,
): T[] {
  if (mode === 'hideAI' || (mode === 'showSelectedFamilyOnly' && !familySelected)) return [];
  const active = agents.filter(agent => agent.active);
  if (mode === 'showAll' || mode === 'showActiveOnly' || mode === 'showSelectedFamilyOnly') return active;
  const ranked = [...active].sort((a,b)=>b.score-a.score);
  if (mode === 'showBestOnly') return ranked.slice(0,1);
  return ranked.slice(0, mode === 'showTop25' ? 25 : 10);
}
