// GitLab's time tracker counts an eight-hour day, five days per week and
// four weeks per month. Always send explicit units, including for bare hours.
const units: Record<string, number> = {
  mo: 576000,
  month: 576000,
  w: 144000,
  week: 144000,
  d: 28800,
  day: 28800,
  h: 3600,
  hour: 3600,
  m: 60,
  minute: 60,
  s: 1,
  second: 1,
};

export function parseDuration(input: string) {
  const value = input.toLowerCase().trim();
  if (!value || value.length > 128) return;
  const sign = value.startsWith('-') ? -1 : 1;
  let rest = sign === -1 ? value.slice(1).trim() : value;
  if (/^\d+(?:[.,]\d+)?$/.test(rest)) rest += 'h';
  let total = 0;
  while (rest) {
    const match =
      /^(\d+(?:[.,]\d+)?)\s*(months?|weeks?|days?|hours?|minutes?|seconds?|mo|[wdhms])/i.exec(
        rest,
      );
    if (!match) return;
    const unit = match[2].length > 2 ? match[2].replace(/s$/, '') : match[2];
    const seconds = Number(match[1].replace(',', '.')) * units[unit];
    if (Math.abs(seconds - Math.round(seconds)) > 1e-6) return;
    total += Math.round(seconds);
    rest = rest.slice(match[0].length).trimStart();
  }
  if (total > 0 && total <= 2147483647) return sign * total;
}

export function formatDuration(seconds: number) {
  const n = Math.abs(seconds);
  const parts = [
    `${Math.floor(n / 3600)}h`,
    `${Math.floor((n % 3600) / 60)}m`,
    `${n % 60}s`,
  ].filter((part) => !part.startsWith('0'));
  return (seconds < 0 ? '-' : '') + (parts.join(' ') || '0m');
}

export function validSpentTotal(total: number) {
  // Timelog::MAX_TOTAL_TIME_SPENT in GitLab 19.7.
  return Number.isSafeInteger(total) && total >= 0 && total <= 126230400;
}
