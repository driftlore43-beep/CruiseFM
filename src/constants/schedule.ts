import { STATIONS } from '@/constants/stations';

/**
 * The schedule — what's on air, and when.
 *
 * WHY THIS EXISTS. The app is themed as radio and behaved like a static menu:
 * ten stations, always the same ten, in the same order, identical every time
 * you opened it. Real radio's whole appeal is that it is DIFFERENT when you
 * tune in — that is what makes "what's on tonight?" a question worth asking,
 * and it is the cheapest reason to come back that this app can have, because
 * it needs no new content. Only the arrangement changes.
 *
 * THE ONE RULE THAT MATTERS: off air is a PRESENTATION state, never a lock.
 * Every station stays playable at every hour. On a real receiver the frequency
 * is still there when nobody is broadcasting on it — it is simply quiet — and
 * a listener who loves Night Run at two in the afternoon must never be told
 * no. What the schedule changes is what the app SUGGESTS and how the dial
 * LOOKS, nothing else.
 *
 * Replaces the five-way hour switch that used to live in lastCruise.ts, which
 * only ever chose one station and told the rest of the app nothing.
 */

/** Half-open [start, end) in hours. `end` may be smaller than `start`, which
 *  means the window wraps past midnight. */
export type Window = {
  start: number;
  end: number;
  /** 0 = Sunday … 6 = Saturday. Omitted means every day. */
  days?: number[];
};

const WEEKEND = [0, 6];

/**
 * A SEASON — the part of the YEAR a station exists at all, as opposed to the
 * part of the DAY it broadcasts.
 *
 * WHY THIS IS SEPARATE FROM A WINDOW. A window answers "is it on right now?"
 * and is about hours. A season answers "does this station exist this month?"
 * and is about dates. Folding one into the other would mean every hour check
 * carrying a calendar it does not need, and it would make the coverage rule
 * unanswerable — a seasonal station must never be the thing keeping an hour
 * of the dial alive, because for most of the year it is not there.
 *
 * `from` and `to` are [month, day], both INCLUSIVE, and the range may wrap the
 * new year: {from: [12, 1], to: [1, 11]} is the first of December through the
 * eleventh of January. There is no year in it, deliberately — a season
 * recurs, so Midwinter comes back on its own next December with nothing to
 * remember and nothing to ship.
 *
 * OUT OF SEASON A STATION IS GONE, NOT DIMMED, and that is the one place this
 * departs from the rule above. Off air is a presentation state because the
 * frequency is still there and quiet; out of season there is nothing on that
 * frequency at all, so it comes off the dial entirely. It stays in STATIONS
 * all year, so every lookup by id keeps working: a drive saved in December
 * still resumes in March and a playlist linked to it is never orphaned.
 */
export type Season = { from: [number, number]; to: [number, number] };

const SEASONS: Record<string, Season> = {
  midwinter: { from: [12, 1], to: [1, 11] },
};

/** Month and day as one comparable number, so a date range is two integers. */
const md = (month: number, day: number) => month * 100 + day;

/** Does this station come and go with the calendar? */
export function isSeasonal(stationId: string): boolean {
  return stationId in SEASONS;
}

/** Is this station in its season? True for every station that has none. */
export function isInSeason(stationId: string, now: Date = new Date()): boolean {
  const season = SEASONS[stationId];
  if (!season) return true;
  const today = md(now.getMonth() + 1, now.getDate());
  const from = md(season.from[0], season.from[1]);
  const to = md(season.to[0], season.to[1]);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/**
 * The stations to LIST right now — the dial, the mood picker, the tuner.
 * Anything that looks a station up BY ID should use STATIONS directly, so a
 * station saved in one season still resolves in another.
 */
export function inSeasonStations(now: Date = new Date()) {
  return STATIONS.filter((s) => isInSeason(s.id, now));
}

const MIDWINTER = 'midwinter';

/**
 * Is it the midwinter stretch — 1 December to 11 January?
 *
 * For anything that dresses the APP for the season rather than the dial: the
 * sprig of holly on the opening logo is the one caller today. It reads
 * the same SEASONS entry Midwinter AM does, so the decoration and the station
 * can never disagree about the dates; a second copy of "1 Dec to 11 Jan" is
 * exactly how two things drift apart.
 *
 * IT FAILS CLOSED ON PURPOSE. `isInSeason` answers TRUE for any station that
 * has no season at all, which is right for the dial and would be a trap here:
 * if the entry were ever removed, a bare isInSeason call would leave the
 * holly up every day of the year. Asking isSeasonal first means the
 * decoration disappears with its season rather than outliving it.
 */
export function isMidwinter(now: Date = new Date()): boolean {
  return isSeasonal(MIDWINTER) && isInSeason(MIDWINTER, now);
}

/**
 * `'always'` is a station that broadcasts around the clock. Rain Drive is the
 * one — its schedule is really the WEATHER, and until that ships (it needs a
 * rough location, so it is deliberately later and opt-in) the honest thing is
 * to have it permanently available rather than to invent a time of day for it.
 * It never becomes the headline pick, because it has no window to be in the
 * middle of.
 */
const SCHEDULE: Record<string, Window[] | 'always'> = {
  // Morning, in order of how early they start.
  'mountain-pass': [{ start: 5, end: 10 }],
  // The weekend one, and the reason day-of-week is in here at all: "cold
  // mornings, warm cups, engines idling" is a Saturday, not a Tuesday.
  'cars-coffee': [{ start: 6, end: 11, days: WEEKEND }],
  daylight: [{ start: 10, end: 16 }],
  coastal: [{ start: 15, end: 19 }],
  // GOLDEN HOUR IS AN HOUR (owner, 13.08: "I would suggest that sunset am to
  // run from 5-6pm"). It ran 4-8pm, which is most of an evening and is why the
  // hero was still calling it golden hour at half past seven.
  sunset: [{ start: 17, end: 18 }],
  downtown: [{ start: 19, end: 23 }],
  'night-run': [{ start: 20, end: 1 }],
  tunnel: [{ start: 21, end: 2 }],
  // Runs to 5am so the dial is never dark: nothing else starts until Mountain
  // Pass at 5. If these hours are ever changed, re-run the coverage test.
  'after-midnight': [{ start: 23, end: 5 }],
  // Dark-o'clock through the evening drive home, which is when the lights are
  // on. Six hours is wide enough to be found and narrow enough that it only
  // takes the headline around 7pm rather than owning the whole evening. Its
  // SEASON — 1 December to 11 January — is separate, in SEASONS above.
  midwinter: [{ start: 16, end: 22 }],
  'rain-drive': 'always',
};

function inWindow(w: Window, hour: number, day: number): boolean {
  if (w.days && !w.days.includes(day)) return false;
  return w.start <= w.end
    ? hour >= w.start && hour < w.end
    // Wraps midnight: the window is the two ends of the day joined up.
    : hour >= w.start || hour < w.end;
}

/** Is this station broadcasting right now? Custom stations always are — they
 *  are the driver's own, and nobody schedules their own station. */
export function isOnAir(stationId: string, now: Date = new Date()): boolean {
  // Out of its season a station is not broadcasting at all, whatever the hour.
  if (!isInSeason(stationId, now)) return false;
  const windows = SCHEDULE[stationId];
  if (!windows) return true;
  if (windows === 'always') return true;
  return windows.some((w) => inWindow(w, now.getHours(), now.getDay()));
}

/**
 * Does this station keep hours at all? False for the round-the-clock ones and
 * for the driver's own creations — nobody schedules their own station.
 *
 * The distinction matters to the dial: an unscheduled station is neither lit
 * nor dimmed, because "on air now" is not a claim that applies to it. Lighting
 * a lamp that never goes out would only make the lamps that do mean less.
 */
export function isScheduled(stationId: string): boolean {
  const windows = SCHEDULE[stationId];
  return !!windows && windows !== 'always';
}

/** Every SCHEDULED station on air right now, in dial order — the set that
 *  earns a broadcast lamp. */
export function onAirNow(now: Date = new Date()): string[] {
  return STATIONS.filter((s) => isScheduled(s.id) && isOnAir(s.id, now)).map((s) => s.id);
}

/**
 * How far through its window a station is, 0 at the start and 1 at the end.
 * Used to pick the headline station: the one nearest the MIDDLE of its own
 * window is the one this hour most belongs to, which rotates the pick through
 * the day for free and needs no priority list to maintain.
 */
function windowSpan(w: Window): number {
  return w.start <= w.end ? w.end - w.start : 24 - w.start + w.end;
}

/**
 * MINUTE-ACCURATE, and that is not fussiness. On whole hours a ONE-HOUR window
 * is always at position 0 — you are never "half way through" it — so it scores
 * its worst possible distance from the middle for the entire time it is on, and
 * can never headline. Golden hour would have been on air and never announced.
 */
function windowProgress(w: Window, at: number): number {
  const span = windowSpan(w);
  const into = w.start <= w.end ? at - w.start : (at - w.start + 24) % 24;
  return span === 0 ? 0 : into / span;
}

/** The station this hour belongs to — the app's single recommendation. */
export function primaryOnAir(now: Date = new Date()): string {
  const hour = now.getHours();
  const at = hour + now.getMinutes() / 60;
  const day = now.getDay();
  let bestId = (inSeasonStations(now)[0] ?? STATIONS[0]).id;
  let bestScore = Infinity;
  for (const s of STATIONS) {
    // This walks the windows directly rather than going through isOnAir, so
    // it needs its own season check — without it a seasonal station would
    // headline in March.
    if (!isInSeason(s.id, now)) continue;
    const windows = SCHEDULE[s.id];
    // 'always' stations never headline — see the note on SCHEDULE.
    if (!windows || windows === 'always') continue;
    for (const w of windows) {
      if (!inWindow(w, hour, day)) continue;
      // Distance from the middle of the window, less two bonuses for being
      // the more SPECIFIC occasion. A day-limited window beats an everyday one
      // (Saturday at 8am is Cars & Coffee, not Mountain Pass), and a short
      // window beats a long one that happens to overlap it — a station on air
      // for one hour a day owns that hour more than one on air for six.
      // Without the second bonus a narrow window is drowned by whatever wide
      // one it sits inside, which is exactly what happened to golden hour.
      const shortBonus = Math.max(0, (4 - windowSpan(w)) * 0.2);
      const score = Math.abs(windowProgress(w, at) - 0.5) - (w.days ? 0.25 : 0) - shortBonus;
      if (score < bestScore) { bestScore = score; bestId = s.id; }
    }
  }
  return bestId;
}

/** Minutes until this station is next on air; 0 if it already is. */
export function minutesUntilOnAir(stationId: string, now: Date = new Date()): number {
  // Out of season, 0 means "nothing to announce" — the honest answer, since
  // the next time it is on could be months away, and upNext skips it anyway.
  if (!isInSeason(stationId, now)) return 0;
  if (isOnAir(stationId, now)) return 0;
  const windows = SCHEDULE[stationId];
  if (!windows || windows === 'always') return 0;
  // Walk forward an hour at a time. A week is the longest any window can be
  // away (Cars & Coffee on a Monday), and 168 cheap checks beats a calendar.
  const probe = new Date(now.getTime());
  probe.setMinutes(0, 0, 0);
  for (let i = 1; i <= 24 * 7; i++) {
    probe.setHours(probe.getHours() + 1);
    if (windows.some((w) => inWindow(w, probe.getHours(), probe.getDay()))) {
      return Math.round((probe.getTime() - now.getTime()) / 60000);
    }
  }
  return 0;
}

/** The next station to come on air that isn't already, as an id + when. */
export function upNext(now: Date = new Date()): { id: string; minutes: number; hour: number } | null {
  let best: { id: string; minutes: number; hour: number } | null = null;
  for (const s of STATIONS) {
    if (!isInSeason(s.id, now)) continue;
    if (isOnAir(s.id, now)) continue;
    const minutes = minutesUntilOnAir(s.id, now);
    if (minutes <= 0) continue;
    if (!best || minutes < best.minutes) {
      // THE HOUR IS RETURNED, not left to be worked out from `minutes`.
      // Callers used to print `now + minutes` and read the hour off that,
      // which is only true at the instant it is computed — and this line is
      // rendered on focus, so a page left open drifts and starts announcing a
      // time that has already passed. A start hour cannot go stale: it is a
      // fact about the schedule, not about now.
      best = { id: s.id, minutes, hour: nextOnAirHour(s.id, now) };
    }
  }
  return best;
}

/** The hour this station is next on air — the same walk as
 *  `minutesUntilOnAir`, reporting the hour it lands on instead of the gap. */
function nextOnAirHour(stationId: string, now: Date): number {
  if (!isInSeason(stationId, now)) return now.getHours();
  const windows = SCHEDULE[stationId];
  if (!windows || windows === 'always') return now.getHours();
  const probe = new Date(now.getTime());
  probe.setMinutes(0, 0, 0);
  for (let i = 1; i <= 24 * 7; i++) {
    probe.setHours(probe.getHours() + 1);
    if (windows.some((w) => inWindow(w, probe.getHours(), probe.getDay()))) return probe.getHours();
  }
  return now.getHours();
}

/** "8pm", "5am", "midnight", "noon" — the way somebody would say it. */
export function clockLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return 'midnight';
  if (h === 12) return 'noon';
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

/**
 * When a station is next on, in words: "Back at 8pm", "Back Saturday".
 * Returns null while it is on air, so a caller can render nothing.
 */
export function backOnLabel(stationId: string, now: Date = new Date()): string | null {
  if (isOnAir(stationId, now)) return null;
  const minutes = minutesUntilOnAir(stationId, now);
  if (minutes <= 0) return null;
  const then = new Date(now.getTime() + minutes * 60000);
  // Past tomorrow, the day is the useful part — "back at 6am" three days out
  // tells you nothing about which morning.
  const days = Math.floor((then.getTime() - now.getTime()) / 86400000);
  if (days >= 1) {
    const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][then.getDay()];
    return `Back ${dayName}`;
  }
  // THE HOUR COMES FROM THE SCHEDULE, NOT FROM now + minutes — the same trap
  // `upNext` records, in a smaller disguise. `minutesUntilOnAir` rounds to
  // whole minutes, so at 04:38:57 the gap to a 5pm start rounds DOWN to 741
  // and adding it back lands on 16:59:57, i.e. the label read "Back at 4pm"
  // for a station that comes on at five. Any call made part-way through a
  // minute could hit it. A start hour is a fact about the schedule and cannot
  // be off by one.
  return `Back at ${clockLabel(nextOnAirHour(stationId, now))}`;
}

/**
 * Should starting this station ask first?
 *
 * Owner, 19.08: "it says back at 'certain time' but you're still allowed to
 * play the station. I suggest to keep them locked." She is right that the
 * page was contradicting itself — a label that says a station is shut, over a
 * button that opens it anyway, is a promise the app does not keep.
 *
 * The answer she picked is an ASK rather than a lock, and the distinction is
 * the whole point: the windows deliberately overlap only three or four at a
 * time, so a true lock would put six or seven of the ten stations out of
 * reach at any given moment and somebody who loves Sunset AM could reach it
 * for one hour a day. The schedule now means something, and the mood is still
 * one extra tap away. The rule at the top of this file therefore still holds:
 * off air is presentation, not permission.
 *
 * Only stations that KEEP hours can be off air — a round-the-clock station
 * and the driver's own creations never ask.
 */
export function needsOffAirAsk(stationId: string, now: Date = new Date()): boolean {
  return isScheduled(stationId) && !isOnAir(stationId, now);
}

/** "On air now" or "Back at 8pm" — the one line a station page prints. */
export function scheduleLine(stationId: string, now: Date = new Date()): string {
  if (SCHEDULE[stationId] === 'always') return 'On air around the clock';
  return isOnAir(stationId, now) ? 'On air now' : (backOnLabel(stationId, now) ?? 'On air now');
}
