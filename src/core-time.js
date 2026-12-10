// 赛季日期工具：只做日期换算与生肖归属判断，不含存档结构。
const { firstYear, dates } = require('./new-years');
const ZODIAC = require('./core-data').ZODIAC;
const lastYear=firstYear+dates.length-1;
const DAY = 86400000;
const BEIJING = 8 * 3600000;
const SEASON_DAYS = 15;
const DEMO = { id: 'demo-v1', start: '2000-01-01' };
function dateMs(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const ms = Date.parse(date + 'T00:00:00.000Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms : NaN;
}
function bjDay(ms) { return new Date(ms + BEIJING).toISOString().slice(0, 10); }
function dayPlus(date, n) { return new Date(dateMs(date) + n * DAY).toISOString().slice(0, 10); }
function seasonDay(date, start) { return (dateMs(date) - dateMs(start)) / DAY; }
function validDay(i) { return Number.isInteger(i) && i >= 0 && i < SEASON_DAYS; }
function zodiacByBirth(birth) {
  if (!Number.isFinite(dateMs(birth))) return null;
  const year = Number(birth.slice(0, 4));
  const cutoff = dates[year - firstYear];
  if (!cutoff) return null;
  const mmdd = Number(birth.slice(5, 7)) * 100 + Number(birth.slice(8, 10));
  return ZODIAC[((year - Number(mmdd < cutoff) - 4) % 12 + 12) % 12];
}
// A month only needs clarification if there are possible past dates on both sides of Lunar New Year.
function birthMonth(year, month, today, side) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month<1 || month>12) return { status: 'pending' };
  const ym=`${year}-${String(month).padStart(2,'0')}`;
  if (ym>today.slice(0,7)) return { status: 'future' };
  if (year<firstYear || year>lastYear) return { status: 'unsupported' };
  const cutoff=dates[year-firstYear], cutoffMonth=Math.floor(cutoff/100);
  const first=ym+'-01', boundary=ym+'-'+String(cutoff%100).padStart(2,'0');
  if (month!==cutoffMonth || cutoff%100===1) return { status:'ok', animal:zodiacByBirth(first) };
  if (boundary>today) return side==='after'?{ status:'future' }:{ status:'ok', animal:zodiacByBirth(first) };
  if (side!=='before' && side!=='after') return { status:'boundary', day:cutoff%100 };
  return { status:'ok', animal:zodiacByBirth(side==='before'?first:boundary) };
}
function qi(steps) { return Math.floor(Math.min(3000, steps) / 30); }
function stage(total) { return total >= 300 ? 2 : total >= 100 ? 1 : 0; }

module.exports = { firstYear, lastYear, DAY, BEIJING, SEASON_DAYS, DEMO, dateMs, bjDay, dayPlus, seasonDay, validDay, zodiacByBirth, birthMonth, qi, stage };
