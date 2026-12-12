// Open-Meteo helpers. Units are fixed to °F, mph, and inches for this app.

// WMO weather codes to a label and icon.
export function weatherLabel(code) {
  if (code === 0) return { icon: "☀️", text: "Clear" };
  if (code === 1) return { icon: "🌤️", text: "Mostly clear" };
  if (code === 2) return { icon: "⛅", text: "Partly cloudy" };
  if (code === 3) return { icon: "☁️", text: "Overcast" };
  if (code === 45 || code === 48) return { icon: "🌫️", text: "Fog" };
  if (code >= 51 && code <= 67) return { icon: "🌧️", text: "Rain" };
  if (code >= 71 && code <= 77) return { icon: "❄️", text: "Snow" };
  if (code >= 80 && code <= 82) return { icon: "🌦️", text: "Showers" };
  if (code === 85 || code === 86) return { icon: "🌨️", text: "Snow showers" };
  if (code >= 95 && code <= 99) return { icon: "⛈️", text: "Thunderstorm" };
  return { icon: "•", text: "Unknown" };
}

export function forecastUrl({ latitude, longitude, timeZone, startDate, endDate }) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weather_code",
    hourly: "temperature_2m,precipitation,wind_speed_10m",
    timezone: timeZone,
    start_date: startDate,
    end_date: endDate,
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
  });
  return "https://api.open-meteo.com/v1/forecast?" + params;
}

// Hourly rows for one YYYY-MM-DD day. Open-Meteo returns times like "2027-02-10T13:00".
export function hourlyForDay(hourly, day) {
  if (!hourly || !hourly.time || !day) return [];
  return hourly.time
    .map((t, i) => ({
      time: t,
      hour: t.slice(11, 16),
      temp: hourly.temperature_2m[i],
      precip: hourly.precipitation[i],
      wind: hourly.wind_speed_10m[i],
    }))
    .filter((row) => row.time.startsWith(day));
}

// Readable range for each hourly chart, so the lines have a scale a reader can check.
export function hourlySummary(rows) {
  if (!rows.length) return null;
  const temps = rows.map((r) => r.temp);
  const winds = rows.map((r) => r.wind);
  const total = rows.reduce((sum, r) => sum + (r.precip || 0), 0);
  return {
    temp: `${Math.round(Math.min(...temps))}° to ${Math.round(Math.max(...temps))}°F`,
    wind: `${Math.round(Math.min(...winds))} to ${Math.round(Math.max(...winds))} mph`,
    precip: total > 0 ? `${total.toFixed(2)} in total` : "No precipitation",
  };
}

// Three labels for each chart's side axis, top to bottom. Lines run from min to max; precipitation runs from 0.
export function chartAxes(rows) {
  if (!rows.length) return null;
  const span = (key) => {
    const values = rows.map((r) => r[key]);
    return [Math.min(...values), Math.max(...values)];
  };
  const [tLo, tHi] = span("temp");
  const [wLo, wHi] = span("wind");
  const [, pHi] = span("precip");
  const fromTo = (lo, hi, fmt) => [hi, (lo + hi) / 2, lo].map(fmt);
  return {
    temp: fromTo(tLo, tHi, (v) => Math.round(v) + "°"),
    wind: fromTo(wLo, wHi, (v) => String(Math.round(v))),
    // With no rain all day, one "0" at the baseline says it; repeated "0.00" labels add nothing.
    precip: pHi === 0 ? ["", "", "0"] : [pHi, pHi / 2, 0].map((v) => v.toFixed(2)),
  };
}

// Axis labels every 6 hours, placed by row index so they line up with the points. The last hour is unlabelled.
export function hourTicks(rows) {
  const last = rows.length - 1;
  if (last < 1) return [];
  return rows
    .map((r, i) => ({ hour: r.hour, left: (i / last) * 100 }))
    .filter((t, i) => Number(t.hour.slice(0, 2)) % 6 === 0 && i !== last);
}

// SVG polyline points for a series, in a w × h box. Flat series sit mid-height.
export function linePoints(values, w, h, pad = 4) {
  if (!values.length) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  const yOf = (v) => (max === min ? h / 2 : h - pad - ((v - min) / span) * (h - 2 * pad));
  return values
    .map((v, i) => `${(i * step).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(" ");
}

// Bar rectangles for a series, scaled to the largest value. Zero-height bars are kept.
export function barRects(values, w, h) {
  if (!values.length) return [];
  const max = Math.max(...values, 0.01);
  const bw = w / values.length;
  return values.map((v, i) => {
    const bh = (v / max) * h;
    return { x: (i * bw + 1).toFixed(1), y: (h - bh).toFixed(1), w: (bw - 2).toFixed(1), h: bh.toFixed(1) };
  });
}
