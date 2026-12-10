import { BASE_PLAN_LIMITS } from './base-plan.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round = (value) => Math.round(value * 100) / 100;

export function normalizeBaseAvatar(input) {
  const x = Number(input?.x), y = Number(input?.y), level = Number(input?.level), facing = Number(input?.facing ?? 0);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isInteger(level) || !Number.isFinite(facing)) return null;
  return {
    x: round(clamp(x, -BASE_PLAN_LIMITS.coordinate, BASE_PLAN_LIMITS.coordinate)),
    y: round(clamp(y, -BASE_PLAN_LIMITS.coordinate, BASE_PLAN_LIMITS.coordinate)),
    level: clamp(level, -2, BASE_PLAN_LIMITS.level),
    facing: ((Math.round(facing) % 360) + 360) % 360,
  };
}
