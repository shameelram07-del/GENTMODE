// Forecast from Open-Meteo (no key needed). The browser calls it directly.
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
  return res.json();
}

export async function findPlace(name) {
  const data = await getJson(`${GEOCODE}?${new URLSearchParams({ name, count: 5, language: 'en' })}`);
  return (data.results ?? []).map((r) => ({
    name: r.name, region: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude,
  }));
}

export async function fetchForecast({ lat, lon }) {
  const q = new URLSearchParams({
    // Two decimals is about 1 km: enough for weather without sending an exact address.
    latitude: lat.toFixed(2), longitude: lon.toFixed(2),
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,uv_index',
    timezone: 'auto', forecast_days: 8,
  });
  return parseForecast(await getJson(`${FORECAST}?${q}`));
}

/** -> { 'YYYY-MM-DDTHH': { temp, feels, rainChance, rainMm, wind, uv } } */
export function parseForecast(data) {
  const h = data.hourly, hours = {};
  h.time.forEach((t, i) => {
    if (h.apparent_temperature[i] == null) return;
    hours[t.slice(0, 13)] = {
      temp: h.temperature_2m[i], feels: h.apparent_temperature[i],
      rainChance: h.precipitation_probability?.[i] ?? 0, rainMm: h.precipitation?.[i] ?? 0,
      wind: h.wind_speed_10m?.[i] ?? 0, uv: h.uv_index?.[i] ?? 0,
    };
  });
  return hours;
}

export const NO_FORECAST = { feels: 17, min: 17, max: 17, rainChance: 0, rainMm: 0, wind: 0, uv: 0, known: false };

/** Conditions across one part of a day; `feels` leans to the cold end so you aren't caught out. */
export function windowWeather(hours, date, from, to) {
  const list = [];
  for (let h = Math.floor(from); h < Math.max(Math.ceil(to), Math.floor(from) + 1); h++) {
    const x = hours?.[`${date}T${String(h).padStart(2, '0')}`];
    if (x) list.push(x);
  }
  if (!list.length) return { ...NO_FORECAST };
  const get = (k) => list.map((x) => x[k]);
  const min = Math.min(...get('feels')), mean = get('feels').reduce((a, b) => a + b, 0) / list.length;
  return {
    feels: Math.round((min + mean) / 2), min: Math.round(min), max: Math.round(Math.max(...get('feels'))),
    rainChance: Math.max(...get('rainChance')), rainMm: Math.max(...get('rainMm')),
    wind: Math.round(Math.max(...get('wind'))), uv: Math.max(...get('uv')), known: true,
  };
}
