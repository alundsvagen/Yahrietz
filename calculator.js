// Yahrzeit calculator — runs fully in the browser using the bundled @hebcal/core library.
import { HDate, HebrewCalendar, Location, Zmanim } from './hebcal.js';

const $ = (id) => document.getElementById(id);
const dateInput = $('death-date');
const sunsetBox = $('after-sunset');
const cityInput = $('city');

let place = null;       // { name, lat, lon, tz }
let current = null;     // { deathHd, deathGreg, list: [{hyear, date}] }

const fmtLong = (d) => d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const fmtShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfToday = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };

function parseInputDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  d.setFullYear(+m[1]); // keep years < 100 correct
  return d;
}

function computeYahrzeits(deathHd, count) {
  const today = startOfToday();
  const list = [];
  let hy = Math.max(new HDate(today).getFullYear() - 1, deathHd.getFullYear() + 1);
  while (list.length < count && hy < deathHd.getFullYear() + 400) {
    const y = HebrewCalendar.getYahrzeit(hy, deathHd);
    if (y) {
      const g = y.greg();
      if (g >= today) list.push({ hyear: hy, hd: y, date: g });
    }
    hy++;
  }
  return list;
}

function update() {
  const greg = parseInputDate(dateInput.value);
  const results = $('results');
  if (!greg) { results.hidden = true; return; }

  let hd = new HDate(greg);
  if (sunsetBox.checked) hd = hd.next();

  const list = computeYahrzeits(hd, 10);
  current = { deathHd: hd, deathGreg: greg, list };
  results.hidden = false;

  $('hebrew-date').innerHTML = `<span class="he">${hd.renderGematriya(true)}</span>`;
  $('hebrew-english').textContent = `${ordinal(hd.getDate())} of ${hd.getMonthName()}, ${hd.getFullYear()}`;

  if (!list.length) {
    $('next-yahrzeit').textContent = '—';
    $('next-eve').textContent = '';
    $('years-body').innerHTML = '';
    return;
  }
  const next = list[0];
  const eve = addDays(next.date, -1);
  $('next-yahrzeit').textContent = fmtLong(next.date);
  $('next-eve').innerHTML = `Begins at sundown on <strong>${fmtLong(eve)}</strong> and ends at nightfall on ${fmtShort(next.date)}. Hebrew date: ${next.hd.toString()}.`;

  $('years-body').innerHTML = list.map((y, i) => `
    <tr class="${i === 0 ? 'next' : ''}">
      <td>${y.hyear}</td>
      <td>${fmtShort(addDays(y.date, -1))}</td>
      <td>${fmtShort(y.date)}</td>
    </tr>`).join('');

  // Keep a shareable link in the address bar
  const params = new URLSearchParams({ date: dateInput.value });
  if (sunsetBox.checked) params.set('sunset', '1');
  history.replaceState(null, '', `${location.pathname}?${params}`);

  updateCandle();
}

function fmtTime(d, tz) {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
}

function updateCandle() {
  const out = $('candle-out');
  if (!current || !current.list.length) { out.hidden = true; return; }
  if (!place) { out.hidden = true; return; }
  const eve = addDays(current.list[0].date, -1);
  const loc = new Location(place.lat, place.lon, false, place.tz, place.name);
  const z = new Zmanim(loc, eve, false);
  const sunset = z.sunset();
  if (!sunset || isNaN(sunset)) {
    $('sunset-time').textContent = 'No sunset on this date at this location';
    $('candle-time').textContent = '—';
    out.hidden = false;
    return;
  }
  const candle = new Date(sunset.getTime() - 18 * 60 * 1000);
  $('place-name').textContent = place.name;
  $('candle-date').textContent = fmtLong(eve);
  $('sunset-time').textContent = fmtTime(sunset, place.tz);
  $('candle-time').textContent = fmtTime(candle, place.tz);

  const dow = eve.getDay();
  let note = 'Light the candle shortly before sunset; it should burn for about 24 hours.';
  if (dow === 5) {
    note = 'The yahrzeit begins on Friday evening: light the yahrzeit candle before the Shabbat candles, by the candle-lighting time above.';
  } else if (dow === 6) {
    const tzeit = z.tzeit(8.5);
    note = `The yahrzeit begins on Saturday night: wait until Shabbat ends (about ${fmtTime(tzeit, place.tz)}) and light the candle after Havdalah, or from an existing flame.`;
  }
  $('candle-note').textContent = note;
  out.hidden = false;
}

async function findCity() {
  const q = cityInput.value.trim();
  const status = $('city-status');
  if (!q) return;
  status.textContent = 'Searching…';
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    const data = await res.json();
    const r = data.results && data.results[0];
    if (!r) { status.textContent = 'City not found. Try another spelling, or use your location.'; return; }
    place = { name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude, tz: r.timezone };
    status.textContent = '';
    updateCandle();
  } catch (e) {
    status.textContent = 'Could not look up that city right now. Try “Use my location”.';
  }
}

function useMyLocation() {
  const status = $('city-status');
  if (!navigator.geolocation) { status.textContent = 'Location is not available in this browser.'; return; }
  status.textContent = 'Getting your location…';
  navigator.geolocation.getCurrentPosition((pos) => {
    place = {
      name: 'your location',
      lat: pos.coords.latitude, lon: pos.coords.longitude,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    cityInput.value = '';
    status.textContent = '';
    updateCandle();
  }, () => { status.textContent = 'Location permission was declined. Type a city instead.'; });
}

function downloadIcs() {
  if (!current || !current.list.length) return;
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const name = ($('name').value || '').trim();
  const title = name ? `Yahrzeit of ${name}` : 'Yahrzeit';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yahrzeit//Calculator//EN', 'CALSCALE:GREGORIAN'];
  current.list.forEach((y) => {
    const eve = addDays(y.date, -1);
    lines.push('BEGIN:VEVENT',
      `UID:yahrzeit-${ymd(current.deathGreg)}-${y.hyear}@alundsvagen.github.io`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(eve)}`,
      `DTEND;VALUE=DATE:${ymd(y.date)}`,
      `SUMMARY:${title.replace(/[,;]/g, ' ')} (begins at sundown)`,
      `DESCRIPTION:${y.hd.toString()}. Light a yahrzeit candle before sunset.`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', `DESCRIPTION:${title.replace(/[,;]/g, ' ')} begins tonight`, 'END:VALARM',
      'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'yahrzeit.ics';
  document.body.appendChild(a); a.click(); a.remove();
}

dateInput.addEventListener('change', update);
dateInput.addEventListener('input', update);
sunsetBox.addEventListener('change', update);
$('city-btn').addEventListener('click', findCity);
cityInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findCity(); } });
$('geo-btn').addEventListener('click', useMyLocation);
$('ics-btn').addEventListener('click', downloadIcs);
document.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

// Restore from a shared link
const qs = new URLSearchParams(location.search);
if (qs.get('date')) { dateInput.value = qs.get('date'); sunsetBox.checked = qs.get('sunset') === '1'; update(); }
