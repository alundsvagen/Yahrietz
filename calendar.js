// Hebrew calendar — month view with Hebrew dates, holidays and weekly Torah portions.
import { HDate, HebrewCalendar, flags } from './hebcal.js';

const $ = (id) => document.getElementById(id);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const SKIP = flags.HEBREW_DATE | flags.DAF_YOMI | flags.OMER_COUNT | flags.MOLAD | flags.MISHNA_YOMI |
  flags.YERUSHALMI_YOMI | flags.NACH_YOMI | flags.DAILY_LEARNING | flags.KIDDUSH_LEVANA |
  flags.YOM_KIPPUR_KATAN | flags.SHABBAT_MEVARCHIM;

const today = new Date(); today.setHours(0, 0, 0, 0);
let view = { y: today.getFullYear(), m: today.getMonth() };
let il = false;
try { il = localStorage.getItem('yz-il') === '1'; } catch (e) { /* storage unavailable */ }

function readHash() {
  const m = /^#(\d{4})-(\d{1,2})$/.exec(location.hash);
  if (m && +m[2] >= 1 && +m[2] <= 12) view = { y: +m[1], m: +m[2] - 1 };
}

function eventsBetween(start, end, sedrot) {
  return HebrewCalendar.calendar({ start, end, il, sedrot, noMinorFast: false, noModern: false })
    .filter((ev) => !(ev.getFlags() & SKIP));
}

function render() {
  const first = new Date(view.y, view.m, 1);
  const last = new Date(view.y, view.m + 1, 0);
  const byDay = {};
  for (const ev of eventsBetween(first, last, true)) {
    const k = key(ev.getDate().greg());
    (byDay[k] = byDay[k] || []).push(ev);
  }

  const h1 = new HDate(first), h2 = new HDate(last);
  const hm1 = `${h1.getMonthName()}${h1.getFullYear() !== h2.getFullYear() ? ' ' + h1.getFullYear() : ''}`;
  const heLabel = h1.getMonth() === h2.getMonth() ? `${h1.getMonthName()} ${h1.getFullYear()}` : `${hm1} – ${h2.getMonthName()} ${h2.getFullYear()}`;
  $('cal-title').innerHTML = `<h2 style="margin:0">${MONTHS[view.m]} ${view.y}</h2><span class="he-month">${heLabel}</span>`;

  const cells = [];
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d) => cells.push(`<div class="dow">${d}</div>`));
  for (let i = 0; i < first.getDay(); i++) cells.push('<div class="day empty"></div>');
  for (let d = 1; d <= last.getDate(); d++) {
    const g = new Date(view.y, view.m, d);
    const hd = new HDate(g);
    const evs = (byDay[key(g)] || []).map((ev) => {
      const f = ev.getFlags();
      const cls = f & flags.PARSHA_HASHAVUA ? 'parsha' : (f & (flags.CHAG | flags.MAJOR_FAST) ? 'major' : '');
      return `<div class="ev ${cls}">${ev.render('en')}</div>`;
    }).join('');
    const classes = ['day', g.getTime() === today.getTime() ? 'today' : '', g.getDay() === 6 ? 'shabbat' : ''].join(' ');
    cells.push(`<div class="${classes}"><div class="num"><span class="g">${d}</span><span class="h">${hd.getDate()} ${hd.getMonthName()}</span></div>${evs}</div>`);
  }
  $('cal').innerHTML = cells.join('');
  history.replaceState(null, '', `#${view.y}-${view.m + 1}`);
}

function renderUpcoming() {
  const end = new Date(today); end.setDate(end.getDate() + 90);
  const keep = flags.CHAG | flags.MAJOR_FAST | flags.MINOR_FAST | flags.MINOR_HOLIDAY | flags.MODERN_HOLIDAY | flags.ROSH_CHODESH | flags.SPECIAL_SHABBAT | flags.CHANUKAH_CANDLES;
  const seen = new Set();
  const rows = eventsBetween(today, end, false)
    .filter((ev) => ev.getFlags() & keep)
    .filter((ev) => { const k = ev.render('en') + key(ev.getDate().greg()); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 14)
    .map((ev) => {
      const g = ev.getDate().greg();
      return `<tr><td>${g.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${ev.render('en')}</td><td class="muted">${ev.getDate().toString()}</td></tr>`;
    });
  $('upcoming').innerHTML = rows.join('') || '<tr><td colspan="3">No holidays in the next 90 days.</td></tr>';
}

function renderToday() {
  const hd = new HDate(today);
  $('today-he').textContent = hd.renderGematriya(true);
  $('today-en').textContent = `${today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${hd.toString()}`;
}

function convert() {
  const v = $('convert-date').value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) { $('convert-out').textContent = ''; return; }
  const g = new Date(+m[1], +m[2] - 1, +m[3]); g.setFullYear(+m[1]);
  let hd = new HDate(g);
  if ($('convert-sunset').checked) hd = hd.next();
  $('convert-out').innerHTML = `${hd.toString()} &nbsp;·&nbsp; <span class="he">${hd.renderGematriya(true)}</span>`;
}

$('prev').addEventListener('click', () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } render(); });
$('next').addEventListener('click', () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } render(); });
$('today-btn').addEventListener('click', () => { view = { y: today.getFullYear(), m: today.getMonth() }; render(); });
$('il').checked = il;
$('il').addEventListener('change', (e) => {
  il = e.target.checked;
  try { localStorage.setItem('yz-il', il ? '1' : '0'); } catch (err) { /* ignore */ }
  render(); renderUpcoming();
});
$('convert-date').addEventListener('input', convert);
$('convert-sunset').addEventListener('change', convert);
window.addEventListener('hashchange', () => { readHash(); render(); });

readHash();
renderToday();
render();
renderUpcoming();
