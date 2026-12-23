import {
  injuryAt,
  encoreInjury,
  freshSeed,
  type Wipeout,
} from '../crash/injury/catalogue';
import { deliveryAt } from './delivery';
import {
  encoreOpening,
  originalActs,
  rotateOpening,
  type Opening,
} from './openings';
import { campaignStep, dailyIndex, type CampaignState } from '../campaign';
import { encoreSoloist, soloistAt, type Soloist } from './soloists';
import { hourAt, type Hour } from './hours';
import { freshMouth, mouthAt, type MouthId } from './mouths';
import { freshSplash, splashAt, type SplashId } from './splashes';
// Five rotations. The three former permanent guests get separate nights.
// The other four performers in each line have different starting places.
const flights = ['witness', 'shoal', 'rally', 'vortex', 'cannon'] as const;
const endings = [
  'opera',
  'surgery',
  'carriage',
  'invasion',
  'billiards',
] as const;

function part<T>(cast: readonly T[], position: number, offset: number): T {
  const night = position % 5;
  // After five shows a new understudy follows the headliner.
  const index = night === 0 ? 0 : 1 + ((night - 1 + offset) % 4);
  const name = cast[index];
  if (!name) throw new Error('Missing cast member');
  return name;
}

/** Deterministic cast for a shared seed and a zero-based attempt number.
 * Replays carry the chosen bill in each pose. A missed jump still gets
 * different acts on the following attempt. */
export function casting(seed: number, attempt: number, version = 10) {
  const trio = castAt(
    [seed % 5, (seed >>> 4) & 3, (seed >>> 9) & 3, (seed >>> 14) & 3],
    attempt,
  );
  return openingNight(trio, seed, attempt, version);
}

type Order = readonly [number, number, number, number];
function castAt([start, open, air, end]: Order, attempt: number) {
  const night = start + attempt;
  const week = Math.floor(attempt / 5);
  return {
    opening: part(originalActs, night, open + week),
    apex: part(flights, night + 2, air + week),
    finale: part(endings, night + 4, end + week),
  };
}

// Starting night and three understudy offsets. The cycle gives the nine
// scheduled events 72 distinct trios. No slot repeats across the midnight
// boundary or on the same attempt tomorrow, including through the wrap.
const bookings: readonly Order[] = [
  [4, 3, 2, 2],
  [3, 1, 2, 0],
  [4, 2, 0, 2],
  [0, 2, 2, 3],
  [1, 3, 0, 1],
  [2, 1, 0, 3],
  [1, 0, 2, 1],
  [0, 0, 0, 0],
];

const mainClues = ['cluck', 'egg', 'pilot'] as const;
const extraClues = ['quill', 'trigger', 'peek'] as const;

/** The boot mystery follows cleared legs, independent of attempts and cast rotation. */
export type BootClue = (typeof mainClues)[number] | (typeof extraClues)[number];

type Stop = Pick<CampaignState, 'mode' | 'campaign' | 'stage'>;

/** Only boss bookings carry the route step. The recorded pose can then check
 * the same goal as the live game, even after the player has changed tours. */
export type Playbill = Opening &
  Omit<ReturnType<typeof castAt>, 'opening'> & {
    wipeout?: Wipeout;
    soloist?: Soloist;
    splash?: SplashId;
    mouth?: MouthId;
    hour?: Hour;
    boot?: Stop & { clue: BootClue };
  };

function bootBooking(run: Stop) {
  const { campaign, leg, act, boss } = campaignStep(run);
  if (!boss) return;
  const extra = campaign === 'grand' && leg % 2 === 0;
  const clue = (extra ? extraClues : mainClues)[act];
  if (!clue) return;
  return { mode: run.mode, campaign, stage: run.stage, clue };
}

type Request = Stop & {
  seed: number;
  attempt: number;
  contentVersion: number;
  dailyDate?: string;
  target?: number;
};

function openingNight(
  bill: ReturnType<typeof castAt>,
  seed: number,
  attempt: number,
  version: number,
): Playbill {
  if (version < 11) return bill;
  return {
    ...bill,
    wipeout: injuryAt(seed, attempt),
    soloist: soloistAt(seed, attempt),
    splash: splashAt(seed, attempt),
    mouth: mouthAt(seed, attempt),
    hour: hourAt(seed, attempt),
    ...rotateOpening(bill.opening, seed, attempt),
  };
}

/** The content version belongs to the invitation. Earlier links and checkpoints
 * keep their seeded acts, including an old tab sharing after the cutover. */
export function eventCast(run: Request): Playbill {
  const day =
    run.mode === 'daily' && run.contentVersion >= 8
      ? dailyIndex(run.dailyDate)
      : -1;
  const order = day < 0 ? undefined : bookings[day % bookings.length];
  const { seed, attempt, contentVersion } = run;
  const bill = order
    ? openingNight(castAt(order, attempt), seed, attempt, contentVersion)
    : casting(seed, attempt, contentVersion);
  const boot = run.contentVersion >= 10 && bootBooking(run);
  return boot ? { ...bill, boot } : bill;
}

function overlap(a: Playbill, b: Playbill) {
  return a.opening === b.opening || a.apex === b.apex || a.finale === b.finale;
}

/** A short local history keeps guest stars out of consecutive Quick games.
 * Change only the starting seed, so the share link needs no private history. */
export class Repertoire {
  private readonly recent: Playbill[] = [];
  /** Only a personal rematch can substitute another act. Linked challenges
   * and the original ten revisions keep the exact bill on the ticket. */
  book(run: Request) {
    const bill = eventCast(run);
    if (run.contentVersion < 11 || run.target !== undefined) return bill;
    const guests = this.guests(run.seed, run.attempt);
    if (run.mode === 'quick' && this.age(bill) >= 19)
      return { ...bill, ...guests };
    return { ...bill, ...encoreOpening(bill, this.recent, run), ...guests };
  }
  private age(bill: Playbill) {
    return this.recent.findIndex((prior) => prior.opening === bill.opening);
  }
  /** Prefer an entirely unseen cast. Never change a friend's invitation. */
  pick(seed: number, version = 10) {
    const due = this.recent.length === 1 || this.recent.length >= 3;
    const wantsBlast =
      due && !this.recent.slice(0, 3).some((bill) => deliveryAt(bill));

    let best = -1,
      choice = seed;
    for (let i = 0; i < 256; i++) {
      const trial = (seed + Math.imul(i, 0x9e3779b9)) >>> 0;
      const bill = casting(trial, 0, version);
      const rank = this.rank(bill, wantsBlast, version);
      if (rank > best) {
        choice = trial;
        best = rank;
        if (rank === 19) break;
      }
    }
    if (version < 11) return choice;
    return freshSeed(choice, (option) => this.news(option), 15);
  }
  /** A shared link carries only the seed. So the seed itself has to bring the
   * new injury, trampoline, singer and splash, in this order. */
  private news(seed: number) {
    const { wipeout, mouth, soloist, splash } = this.guests(seed, 0);
    return (
      8 * Number(wipeout === injuryAt(seed, 0)) +
      4 * Number(mouth === mouthAt(seed, 0)) +
      2 * Number(soloist === soloistAt(seed, 0)) +
      Number(splash === splashAt(seed, 0))
    );
  }
  private guests(seed: number, attempt: number) {
    const { recent } = this;
    return {
      wipeout: encoreInjury(seed, attempt, recent),
      soloist: encoreSoloist(seed, attempt, recent),
      splash: freshSplash(seed, attempt, recent),
      mouth: freshMouth(seed, attempt, recent),
    };
  }
  private rank(bill: Playbill, wantsBlast: boolean, version: number) {
    const distance = this.recent.findIndex((b) => overlap(b, bill));
    const gap = distance < 0 || distance >= 4 ? 5 : distance;
    const delivers = !wantsBlast || deliveryAt(bill) !== undefined;
    // Preserve two full nights between guests even when the blast is due.
    if (gap < 2 || !delivers) return gap;
    const age = version >= 11 ? this.age(bill) : -1;
    // An unseen opening outranks a longer interval between air acts.
    // Reserve the delivery when due, then prefer at least 19 intervening
    // shows if the final unplayed role cannot make that booking.
    if (age < 0) return gap + 14;
    return gap + (age >= 19 ? 10 : 6);
  }
  /** Keep decisions across Home and level picks, discard cancelled loads. */
  played(bill: Playbill) {
    this.recent.unshift(bill);
    if (this.recent.length > 24) this.recent.pop();
  }
}
