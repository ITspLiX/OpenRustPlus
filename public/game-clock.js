export const GAME_CLOCK_STALE_MS = 90_000;

export function gameClockState(time, sampledAt, now = Date.now()) {
  if (!time || !Number.isFinite(Number(time.time)) || !Number.isFinite(Number(sampledAt)) || sampledAt <= 0) return null;
  const age = Math.max(0, now - sampledAt);
  const dayLength = Number(time.dayLengthMinutes);
  const advance = age <= GAME_CLOCK_STALE_MS && Number.isFinite(dayLength) && dayLength > 0
    ? age * 24 / (dayLength * 60_000)
    : 0;
  const hours = ((Number(time.time) + advance) % 24 + 24) % 24;
  const totalSeconds = Math.floor(hours * 3600);
  const hour = Math.floor(totalSeconds / 3600);
  const minute = Math.floor(totalSeconds / 60) % 60;
  const second = totalSeconds % 60;
  const sunrise = Number(time.sunrise), sunset = Number(time.sunset);
  const countdown = (target) => Number.isFinite(target) && Number.isFinite(dayLength) && dayLength > 0
    ? Math.round((((target - hours + 24) % 24) * dayLength * 60) / 24)
    : null;
  const isDay = Number.isFinite(sunrise) && Number.isFinite(sunset)
    ? sunrise <= sunset ? hours >= sunrise && hours < sunset : hours >= sunrise || hours < sunset
    : null;
  return {
    hour, minute, second, hours, isDay, stale: age > GAME_CLOCK_STALE_MS,
    untilSunriseSeconds: countdown(sunrise), untilSunsetSeconds: countdown(sunset),
    hm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    ss: String(second).padStart(2, '0'),
  };
}
