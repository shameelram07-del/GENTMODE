// Sample weather for the mockup: [low, high, chance of rain from 3pm].
const DAYS = [[11, 18, 70], [8, 14, 10], [13, 22, 0], [15, 25, 5], [9, 13, 85], [12, 19, 20], [14, 21, 0]];
export function sampleWeather(n, from, to) {
  const [lo, hi, rain] = DAYS[n % 7], hours = [];
  for (let h = Math.floor(from); h < Math.ceil(to); h++) {
    hours.push({ h, t: Math.round(lo + (hi - lo) * Math.max(0, Math.sin(((h - 5) / 18) * Math.PI))), r: h >= 15 || n === 4 ? rain : Math.round(rain / 5), uv: h > 9 && h < 16 ? 5 : 0 });
  }
  const t = hours.map((x) => x.t), min = Math.min(...t), max = Math.max(...t), rainChance = Math.max(...hours.map((x) => x.r));
  return { min, max, feels: Math.round((min + t.reduce((a, b) => a + b, 0) / t.length) / 2), rainChance, rainMm: rainChance > 45 ? 1 : 0, wind: 14, uv: Math.max(...hours.map((x) => x.uv)), wetFrom: hours.find((x) => x.r >= 45)?.h ?? null, known: true };
}
