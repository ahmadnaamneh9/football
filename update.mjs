// يسحب المباريات من API-Football ويحفظها في data.json
import fs from 'fs';
const KEY = process.env.API_KEY;
const hb = new Date().getUTCHours(), b = hb - hb % 2;
const MODE = process.argv[2] || (b === 4 ? 'daily' : b === 2 || b === 14 ? 'full' : 'quick');
const LIVE = ['1H','HT','2H','ET','BT','P','LIVE','INT'], DONE = ['FT','AET','PEN','AWD','WO'];
// أسماء عربية: [نص بالإنجليزي، الاسم بالعربي]
const AR = [['Real Madrid','ريال مدريد'],['Barcelona','برشلونة'],['Atletico Madrid','أتلتيكو مدريد'],['Manchester City','مانشستر سيتي'],['Manchester United','مانشستر يونايتد'],['Liverpool','ليفربول'],['Arsenal','أرسنال'],['Chelsea','تشيلسي'],['Tottenham','توتنهام'],['Inter','إنتر'],['AC Milan','ميلان'],['Juventus','يوفنتوس'],['Napoli','نابولي'],['Roma','روما'],['Bayern','بايرن ميونخ'],['Paris Saint Germain','باريس سان جيرمان'],['Hilal','الهلال'],['Nassr','النصر'],['Ittihad','الاتحاد'],['Al-Ahli','الأهلي'],['Iraq','العراق'],['Saudi Arabia','السعودية'],['Qatar','قطر']];
const JO = [['Hussein','الحسين إربد'],['Faisaly','الفيصلي'],['Wehdat|Wihdat','الوحدات'],['Ramtha','الرمثا'],['Al[- ]Salt','السلط'],['Shabab Al[- ]Ordon','شباب الأردن']];
const BAD = /(\sW$|\bU\d{2}\b|\bII$|Castilla|Atl[eè]tic$|Women|Femenin|Juvenil|\sB$)/;
const ar = (n, jo) => {
  if (n === 'Jordan') return 'الأردن';
  if (/^(Al[- ]?)?Hussein( SC| Irbid)?$/.test(n)) return 'الحسين إربد';
  if (jo) { const j = JO.find(([e]) => new RegExp(e).test(n)); if (j) return j[1]; }
  return (AR.find(([e]) => new RegExp('\\b' + e + '\\b').test(n)) || [0, n])[1];
};
const FAV = ['الحسين إربد', 'ريال مدريد', 'الأردن'];
const DERBY = [['ريال مدريد','برشلونة'],['الفيصلي','الوحدات'],['الهلال','النصر'],['الاتحاد','الأهلي'],['إنتر','ميلان'],['مانشستر يونايتد','مانشستر سيتي'],['أرسنال','توتنهام'],['ليفربول','مانشستر يونايتد']];
let calls = 0;
async function api(p) {
  calls++;
  const r = await fetch('https://v3.football.api-sports.io/' + p, { headers: { 'x-apisports-key': KEY } });
  const j = await r.json();
  if (j.errors && Object.keys(j.errors).length) console.log('API error', p, JSON.stringify(j.errors));
  return j.response || [];
}
function key(l, h, a) {
  const n = l.name, c = l.country;
  if (c === 'England' && n === 'Premier League') return 'pl';
  if (c === 'Spain' && n === 'La Liga') return 'll';
  if (c === 'Italy' && n === 'Serie A') return 'sa';
  if (n === 'UEFA Champions League') return 'cl';
  if (n === 'UEFA Europa League') return 'uel';
  if (c === 'Saudi-Arabia' && n === 'Pro League') return 'spl';
  if (/Asian Cup/.test(n) && !/Qualif|U2|U1/.test(n)) return 'ac';
  if (c === 'Jordan') return /Cup/i.test(n) ? 'jcup' : 'jpl';
  if (h === 'الأردن' || a === 'الأردن') return 'nt';
  if (FAV.includes(h) || FAV.includes(a)) return 'x' + l.id;
  return null;
}
const amman = o => new Date(Date.now() + 3 * 36e5 + o * 864e5).toISOString().slice(0, 10);
let D = { fixtures: [], comps: {}, standings: {}, scorers: {} };
try { D = Object.assign(D, JSON.parse(fs.readFileSync('data.json', 'utf8'))); } catch (e) {}
const offs = MODE === 'quick' ? [0, 1] : [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7];
const dates = offs.map(amman), fresh = [];
for (const d of dates) {
  for (const x of await api(`fixtures?date=${d}&timezone=Asia/Amman`)) {
    if (BAD.test(x.teams.home.name) || BAD.test(x.teams.away.name)) continue;
    const jo = x.league.country === 'Jordan', h = ar(x.teams.home.name, jo), a = ar(x.teams.away.name, jo), k = key(x.league, h, a);
    if (!k) continue;
    if (k[0] === 'x') D.comps[k] = ['🏆', x.league.name];
    const st = x.fixture.status.short, rd = x.league.round || '';
    fresh.push({ id: x.fixture.id, date: x.fixture.date.slice(0, 10), t: x.fixture.date.slice(11, 16), c: k, lid: x.league.id, season: x.league.season, h, a,
      sh: x.goals.home, sa: x.goals.away, min: LIVE.includes(st) ? String(x.fixture.status.elapsed ?? '') : '', done: DONE.includes(st),
      rd, ven: (x.fixture.venue && x.fixture.venue.name) || '', ref: x.fixture.referee || '',
      big: /Final|Semi|Quarter|Round of 16/.test(rd) || DERBY.some(p => p.includes(h) && p.includes(a)) });
  }
}
const oldest = amman(-7);
D.fixtures = D.fixtures.filter(f => !dates.includes(f.date) && f.date >= oldest).concat(fresh).sort((x, y) => (x.date + x.t).localeCompare(y.date + y.t));
if (MODE === 'daily') {
  const seen = {};
  for (const f of D.fixtures) if (['pl','ll','sa','spl','jpl','ac'].includes(f.c)) seen[f.c] = [f.lid, f.season];
  for (const [c, [lid, s]] of Object.entries(seen)) {
    const r = await api(`standings?league=${lid}&season=${s}`);
    const groups = (r[0] && r[0].league.standings) || [];
    const g = groups.find(g => g.some(t => ar(t.team.name) === 'الأردن')) || groups[0];
    if (g) D.standings[c] = g.map(t => [ar(t.team.name, c === 'jpl'), t.all.played, t.points]);
    if (['pl','ll','sa','spl'].includes(c)) {
      const sc = await api(`players/topscorers?league=${lid}&season=${s}`);
      if (sc.length) D.scorers[c] = sc.slice(0, 5).map(p => [p.player.name, ar(p.statistics[0].team.name), p.statistics[0].goals.total]);
    }
  }
}
D.updated = new Date().toISOString();
fs.writeFileSync('data.json', JSON.stringify(D));
console.log(`mode=${MODE} calls=${calls} fixtures=${D.fixtures.length}`);
