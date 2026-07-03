export type TrackStyle='random'|'highSpeed'|'technical'|'balanced'|'street'|'training'|'endurance';
export type TrackLengthPreference='random'|'short'|'medium'|'long';
export type TrackComplexity='simple'|'medium'|'complex';

export type TrackGenerationSettings={
  style:TrackStyle;
  length:TrackLengthPreference;
  complexity:TrackComplexity;
  allowChicanes:boolean;
  allowHairpins:boolean;
  allowEsses:boolean;
  avoidSimilar:boolean;
};

export const DEFAULT_TRACK_GENERATION_SETTINGS:TrackGenerationSettings={
  style:'random',length:'random',complexity:'medium',allowChicanes:true,allowHairpins:true,allowEsses:true,avoidSimilar:true,
};

export function normalizeTrackSettings(settings:Partial<TrackGenerationSettings>={}):TrackGenerationSettings{
  return{...DEFAULT_TRACK_GENERATION_SETTINGS,...settings};
}

export function settingsKey(settings:TrackGenerationSettings):string{
  return`${settings.style}|${settings.length}|${settings.complexity}|${Number(settings.allowChicanes)}${Number(settings.allowHairpins)}${Number(settings.allowEsses)}|${Number(settings.avoidSimilar)}`;
}
