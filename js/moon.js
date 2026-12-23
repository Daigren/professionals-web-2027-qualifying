const SYNODIC_MONTH = 29.530588853;
const NEW_MOON_JD = 2451550.1;

export function toISODate(date) {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(iso, days) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDaysISO(startISO, endISO) {
  const a = parseISODate(startISO);
  const b = parseISODate(endISO);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getMoonInfo(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const timestampMs = Date.UTC(y, m - 1, d, 0, 0, 0);
  const jd = timestampMs / 86400000 + 2440587.5;
  const age = (((jd - NEW_MOON_JD) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const illumination = ((1 - Math.cos((2 * Math.PI * age) / SYNODIC_MONTH)) / 2) * 100;
  const rounded = Math.round(illumination);
  const isNewMoon = illumination <= 10;

  let phaseName = "Новолуние";
  if (age >= 1.8 && age < 7.4) phaseName = "Растущий серп";
  else if (age >= 7.4 && age < 9.2) phaseName = "Первая четверть";
  else if (age >= 9.2 && age < 13.8) phaseName = "Растущая Луна";
  else if (age >= 13.8 && age < 16.0) phaseName = "Полнолуние";
  else if (age >= 16.0 && age < 22.1) phaseName = "Убывающая Луна";
  else if (age >= 22.1 && age < 23.9) phaseName = "Последняя четверть";
  else if (age >= 23.9 && age < 27.7) phaseName = "Убывающий серп";

  return {
    iso: isoDate,
    age,
    illumination,
    percent: rounded,
    isNewMoon,
    phaseName,
    fraction: age / SYNODIC_MONTH,
  };
}

export function findNextNewMoon(fromDate = new Date()) {
  const startISO = toISODate(fromDate);
  let best = getMoonInfo(startISO);

  for (let i = 0; i <= 32; i += 1) {
    const info = getMoonInfo(addDaysISO(startISO, i));
    if (info.illumination < best.illumination) {
      best = info;
    }
    if (i > 0 && info.illumination <= 1 && info.age < 1.5) {
      return info;
    }
  }
  return best;
}

export function createMoonSvg(illumination, age, size = 14) {
  const pct = Math.max(0, Math.min(100, illumination));
  const waxing = age <= SYNODIC_MONTH / 2;
  const r = 10;
  const cx = 12;
  const cy = 12;

  if (pct <= 10) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" class="cal-day__moon">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#111111" stroke="#06b6d4" stroke-width="1.6"/>
    </svg>`;
  }

  if (pct >= 90) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" class="cal-day__moon">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#e5e5e5" stroke="#ffffff" stroke-width="1.2"/>
    </svg>`;
  }

  const ratio = (pct / 100) * 2 - 1;
  const rx = Math.abs(ratio) * r;
  const sweepLight = waxing ? 1 : 0;
  const sweepTerm = ratio > 0 ? (waxing ? 1 : 0) : (waxing ? 0 : 1);

  const d = [
    `M ${cx} ${cy - r}`,
    `A ${r} ${r} 0 0 ${sweepLight} ${cx} ${cy + r}`,
    `A ${rx.toFixed(2)} ${r} 0 0 ${sweepTerm} ${cx} ${cy - r}`,
    "Z",
  ].join(" ");

  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" class="cal-day__moon">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#1a2233" stroke="#9aa5b8" stroke-width="1"/>
    <path d="${d}" fill="#e8d49a"/>
  </svg>`;
}
