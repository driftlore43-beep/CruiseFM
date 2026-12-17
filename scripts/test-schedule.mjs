// Test the SHIPPED schedule module. Transpiles the real file and stubs only
// its one import (constants/stations pulls in bundled images, which node can't
// load), so this exercises the code that actually runs.
import fs from 'node:fs';
import ts from '/home/user/CruiseFM/node_modules/typescript/lib/typescript.js';

const SRC = '/home/user/CruiseFM/src/constants/schedule.ts';
const IDS = ['night-run', 'rain-drive', 'coastal', 'mountain-pass', 'after-midnight',
  'sunset', 'cars-coffee', 'tunnel', 'downtown', 'daylight', 'midwinter'];

const js = ts.transpileModule(fs.readFileSync(SRC, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText.replace(
  /require\("@\/constants\/stations"\)/g,
  `({ STATIONS: ${JSON.stringify(IDS.map((id) => ({ id })))} })`,
);

const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, () => { throw new Error('no'); });
const S = mod.exports;

let fails = 0;
const check = (name, ok, extra = '') => {
  if (!ok) { fails++; console.log('  FAIL', name, extra); }
};

// 1. COVERAGE: every hour of every day must have at least one scheduled
//    station on air — not counting rain-drive, which is 'always' and would
//    mask a dead hour.
//    A SEASONAL station is excluded too, and that is the whole point of
//    excluding it rather than a tidy-up: for most of the year it is not there
//    at all, so an hour it was the only cover for would be a dead hour from
//    January to November. Probed in December as well as August, or the
//    exclusion would never actually be exercised.
const PERENNIAL = (id) => id !== 'rain-drive' && !S.isSeasonal(id);
for (const [label, base] of [['Aug', new Date(2026, 7, 9)], ['Dec', new Date(2026, 11, 6)]]) {
  let dead = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const now = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d, h, 30);
      if (S.onAirNow(now).filter(PERENNIAL).length === 0) dead.push(`${d}/${h}`);
    }
  }
  check(`no dead hours (${label})`, dead.length === 0, dead.join(' '));
  console.log(`  hours with nothing scheduled (${label}):`, dead.length);
}

// 2. A headline station at every hour, and it must actually be on air.
for (const [label, base] of [['Aug', new Date(2026, 7, 9)], ['Dec', new Date(2026, 11, 6)]]) {
  let badPrimary = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const now = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d, h, 30);
      const p = S.primaryOnAir(now);
      if (!S.isOnAir(p, now) || p === 'rain-drive') badPrimary.push(`${d}/${h}=${p}`);
    }
  }
  check(`primary is always genuinely on air (${label})`, badPrimary.length === 0,
    badPrimary.slice(0, 6).join(' '));
}

// 3. Wrap-around windows: Night Run (20:00–01:00) at 23:00 and 00:30.
check('night-run on at 23:00', S.isOnAir('night-run', new Date(2026, 7, 12, 23, 0)));
check('night-run on at 00:30', S.isOnAir('night-run', new Date(2026, 7, 12, 0, 30)));
check('night-run off at 02:00', !S.isOnAir('night-run', new Date(2026, 7, 12, 2, 0)));
check('night-run off at 14:00', !S.isOnAir('night-run', new Date(2026, 7, 12, 14, 0)));

// 4. Day-limited: Cars & Coffee on a Saturday morning but not a Wednesday.
check('cars-coffee on Sat 08:00', S.isOnAir('cars-coffee', new Date(2026, 7, 15, 8, 0)));
check('cars-coffee off Wed 08:00', !S.isOnAir('cars-coffee', new Date(2026, 7, 12, 8, 0)));
check('cars-coffee headlines Sat 08:00', S.primaryOnAir(new Date(2026, 7, 15, 8, 0)) === 'cars-coffee',
  S.primaryOnAir(new Date(2026, 7, 15, 8, 0)));

// 5. 'always' is on but never headlines.
check('rain-drive always on', S.isOnAir('rain-drive', new Date(2026, 7, 12, 3, 0)));
check('rain-drive schedule line', S.scheduleLine('rain-drive') === 'On air around the clock');

// 6. Back-on labels read like a person talking.
const wedAfternoon = new Date(2026, 7, 12, 14, 0);
check('night-run back at 8pm', S.backOnLabel('night-run', wedAfternoon) === 'Back at 8pm',
  S.backOnLabel('night-run', wedAfternoon));
check('cars-coffee back Saturday', S.backOnLabel('cars-coffee', wedAfternoon) === 'Back Saturday',
  S.backOnLabel('cars-coffee', wedAfternoon));
check('on-air station has no back label', S.backOnLabel('daylight', wedAfternoon) === null);
// PART-WAY THROUGH A MINUTE. The label used to be worked out as now + a
// ROUNDED gap in minutes, so 04:38:57 to a 5pm start rounded down to 741 and
// landed back on 16:59:57 — "Back at 4pm" for a station that comes on at
// five. Any call with seconds on the clock could hit it, which is every real
// one. The hour must come from the schedule, not from the arithmetic.
for (const sec of [0, 1, 29, 30, 57, 59]) {
  const t = new Date(2026, 7, 12, 4, 38, sec);
  check(`sunset back at 5pm at 04:38:${String(sec).padStart(2, '0')}`,
    S.backOnLabel('sunset', t) === 'Back at 5pm', S.backOnLabel('sunset', t));
}
check('clock: midnight', S.clockLabel(0) === 'midnight');
check('clock: noon', S.clockLabel(12) === 'noon');
check('clock: 5am', S.clockLabel(5) === '5am');
check('clock: 11pm', S.clockLabel(23) === '11pm');

// 7. Up next is always ahead, never something already on.
for (let h = 0; h < 24; h++) {
  const now = new Date(2026, 7, 12, h, 20);
  const n = S.upNext(now);
  if (n && (S.isOnAir(n.id, now) || n.minutes <= 0)) {
    check(`upNext sane at ${h}:20`, false, JSON.stringify(n));
  }
}
check('upNext exists at 14:00', !!S.upNext(new Date(2026, 7, 12, 14, 0)));

// 8. SEASONS. A seasonal station exists for part of the YEAR, and its range
//    wraps the new year, which is the case most likely to be got wrong.
const D = (m, d, h = 18) => new Date(2027, m - 1, d, h, 0);
check('midwinter is seasonal', S.isSeasonal('midwinter'));
check('an ordinary station is not', !S.isSeasonal('night-run'));
check('and the stub actually carries it', IDS.includes('midwinter'));

// Both ends of the season, inclusive, and the day either side of each.
check('off on 30 Nov',       !S.isInSeason('midwinter', D(11, 30)));
check('ON on 1 Dec',          S.isInSeason('midwinter', D(12, 1)));
check('ON on Christmas Day',  S.isInSeason('midwinter', D(12, 25)));
check('ON across new year',   S.isInSeason('midwinter', D(1, 1)));
check('ON on 11 Jan',         S.isInSeason('midwinter', D(1, 11)));
check('off on 12 Jan',       !S.isInSeason('midwinter', D(1, 12)));
check('off in midsummer',    !S.isInSeason('midwinter', D(7, 1)));
check('a station with no season is always in it', S.isInSeason('night-run', D(7, 1)));

// In season it behaves like any other station; out of season it is simply
// not there — not dimmed, not merely off air, absent.
check('on air in its window in season',    S.isOnAir('midwinter', D(12, 20, 19)));
check('off air outside its window',       !S.isOnAir('midwinter', D(12, 20, 9)));
check('off air in its window, off season',!S.isOnAir('midwinter', D(7, 20, 19)));
check('listed in season',      S.inSeasonStations(D(12, 20)).some((x) => x.id === 'midwinter'));
check('NOT listed out of season', !S.inSeasonStations(D(7, 20)).some((x) => x.id === 'midwinter'));
check('every other station still listed in July',
  S.inSeasonStations(D(7, 20)).length === IDS.length - 1);

// The two ways it could leak into July: headlining, or being counted down to.
let leaked = [];
for (let m = 1; m <= 12; m++) {
  for (let h = 0; h < 24; h++) {
    const now = new Date(2027, m - 1, 20, h, 30);
    if (S.isInSeason('midwinter', now)) continue;
    if (S.primaryOnAir(now) === 'midwinter') leaked.push(`primary ${m}/${h}`);
    const n = S.upNext(now);
    if (n && n.id === 'midwinter') leaked.push(`upNext ${m}/${h}`);
  }
}
check('never headlines or counts down out of season', leaked.length === 0, leaked.slice(0, 5).join(' '));
// ...and it must genuinely headline SOMETIME, or every check above passes vacuously.
let headlined = false;
for (let h = 0; h < 24 && !headlined; h++) {
  if (S.primaryOnAir(new Date(2026, 11, 20, h, 30)) === 'midwinter') headlined = true;
}
check('but it DOES headline inside its season', headlined);

// --- isMidwinter: the app dressing for the season, not the dial.
// The one caller today is the sprig of holly on the opening logo.
console.log('\n  isMidwinter (the opening logo\'s sprig):');
check('off on 30 Nov',      !S.isMidwinter(D(11, 30)));
check('ON on 1 Dec',         S.isMidwinter(D(12, 1)));
check('ON on 11 Jan',        S.isMidwinter(D(1, 11)));
check('off on 12 Jan',      !S.isMidwinter(D(1, 12)));
check('off in midsummer',   !S.isMidwinter(D(7, 1)));
// THE PROPERTY THAT MATTERS is that there is only ever ONE date range: the
// decoration and the station must agree on every day of the year, or the app
// is wearing holly for a station that is not on the dial (or the reverse).
let disagreed = [];
for (let m = 1; m <= 12; m++) {
  for (let d = 1; d <= 28; d++) {
    const now = D(m, d);
    if (S.isMidwinter(now) !== S.isInSeason('midwinter', now)) disagreed.push(`${m}/${d}`);
  }
}
check('agrees with the station on every day of the year', disagreed.length === 0,
  disagreed.slice(0, 5).join(' '));
// AND IT FAILS CLOSED. isInSeason answers TRUE for any station that has no
// season, so a bare isInSeason('midwinter', ...) would leave the holly up
// every day of the year if the entry were ever removed. Proven by deleting the
// SEASONS entry and re-running: isMidwinter must go false, not permanent.
check('asks whether the season exists at all', /isSeasonal\(MIDWINTER\)/.test(
  fs.readFileSync(SRC, 'utf8')));

// A readable day, for eyeballing the rotation.
console.log('\n  Wednesday:');
for (let h = 0; h < 24; h += 2) {
  const now = new Date(2026, 7, 12, h, 0);
  console.log(`   ${String(h).padStart(2, '0')}:00  ${S.primaryOnAir(now).padEnd(15)} on air: ${S.onAirNow(now).join(', ')}`);
}
console.log('\n  Saturday 08:00 →', S.primaryOnAir(new Date(2026, 7, 15, 8, 0)));

console.log(fails === 0 ? '\n  ALL PASS' : `\n  ${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
