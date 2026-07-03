/** Shared reward configuration for every learning AI family. */
export type AIRewardConfig = {
  progressMultiplier: number;
  speedMultiplier: number;
  aliveBonus: number;
  offTrackPenalty: number;
  stuckPenalty: number;
  wrongDirectionPenalty: number;
  slowPenalty: number;
  lapCompletionBonus: number;
};

export type AIRewardContext = {
  progressDelta: number;
  speed: number;
  onTrack: boolean;
  stuck: boolean;
  wrongDirection: boolean;
  completedLap: boolean;
};

export const DEFAULT_REWARD_CONFIG: AIRewardConfig = {
  progressMultiplier: 5000,
  speedMultiplier: 0.02,
  aliveBonus: 0.05,
  offTrackPenalty: 100,
  stuckPenalty: 10,
  wrongDirectionPenalty: 5,
  slowPenalty: 0.12,
  lapCompletionBonus: 500,
};

export function calculateReward(
  context: AIRewardContext,
  config: AIRewardConfig = DEFAULT_REWARD_CONFIG,
): number {
  let reward = context.progressDelta * config.progressMultiplier;
  reward += Math.max(0, context.speed) * config.speedMultiplier;

  if (context.onTrack) reward += config.aliveBonus;
  if (Math.abs(context.speed) < 15) reward -= config.slowPenalty;
  if (!context.onTrack) reward -= config.offTrackPenalty;
  if (context.stuck) reward -= config.stuckPenalty;
  if (context.wrongDirection) reward -= config.wrongDirectionPenalty;
  if (context.completedLap) reward += config.lapCompletionBonus;

  return reward;
}
