import type { WorldId } from '../../content';
import type { GameState } from '../../game-state';

interface Reading {
  done: boolean;
  label: string;
}

interface Feat {
  title: string;
  task: string;
  hint: string;
  read: (game: GameState) => Reading;
}

function count(n: number, target: number, noun: string): Reading {
  return {
    done: n >= target,
    label: Math.min(n, target) + '/' + target + ' ' + noun,
  };
}

function landed(s: GameState) {
  return s.phase === 'landing' || s.phase === 'results';
}

function cleanRolls(s: GameState, target: number) {
  const rolls = count(s.flips, target, 'rolls');
  if (!rolls.done) return rolls;
  const done = !!s.routine?.cleanFinish;
  return { done, label: done ? 'Clean finish' : 'Land clean' };
}

// A heavy jetpack can force an accordion landing even on a clean tuck.
// The single-roll challenge counts the catch, independent of impact speed.
function singleRoll(s: GameState) {
  const caught = guests(s, 1);
  if (!caught.done) return caught;
  const done = landed(s) && s.flips === 1 && !!s.routine?.cleanFinish;
  return { done, label: s.flips > 1 ? 'Extra roll' : 'One clean roll' };
}

function guests(s: GameState, target: number) {
  return count(
    s.crew?.team.length ?? 0,
    target,
    target === 1 ? 'guest' : 'guests',
  );
}

function perfect(s: GameState, target: number) {
  return count(
    s.wreck?.show?.perfect ?? 0,
    target,
    (s.contentVersion ?? 0) >= 8
      ? target === 1
        ? 'bounce'
        : 'bounces'
      : 'perfect',
  );
}

// A wreck task can require an airborne decision. Cue guests before impact,
// then count actual deliveries, including volunteers, on the ground.
function bring(s: GameState, target: number) {
  if (s.phase !== 'flight') return;
  const aboard = guests(s, target);
  if (!aboard.done) return aboard;
  return undefined;
}

function calls(s: GameState, target: number, beats: number) {
  const invitation = bring(s, target);
  if (invitation) return invitation;
  const called = count(
    s.wreck?.show?.calls ?? 0,
    target,
    (s.contentVersion ?? 0) >= 8 ? 'sent' : target === 1 ? 'call' : 'calls',
  );
  return called.done ? perfect(s, beats) : called;
}

function volunteers(s: GameState, target: number) {
  return count(
    s.wreck?.show?.volunteers ?? 0,
    target,
    target === 1 ? 'volunteer' : 'volunteers',
  );
}

function firstPair(s: GameState) {
  const show = s.wreck?.show;
  const boost = show?.bank?.boosts?.[0];
  if (boost) {
    const done = boost.bounces === 2 && boost.perfect === 2;
    return { done, label: done ? 'Boosted' : 'First boost missed' };
  }
  if (show && (show.bounces > 2 || (show.bounces === 2 && !show.bank?.pot)))
    return { done: false, label: 'Boost window missed' };
  if (show && show.perfect < show.bounces)
    return { done: false, label: 'First 2 must be gold' };
  return perfect(s, 2);
}

function boostTask(n: number) {
  return {
    task: 'Bounce ' + n + ' times and boost',
    hint: 'Bounce ' + n + ' times. BOOST or reach bounce six.',
  };
}

/** Each course teaches one airborne choice and one wreck move. The boss
 * combines the same two receipts, independently of the visiting cast. */
export const FEATS: Record<
  WorldId,
  { flight: Feat; crash: Feat; boss: string }
> = {
  farm: {
    flight: {
      title: 'Grade A eggs',
      task: 'Make a perfect catch',
      hint: 'Roll when the guest’s ring turns gold. Catch them halfway through the spin.',
      read: (s) => ({
        done: !!s.crew?.team.some((t) => t.perfect),
        label: 'Perfect catch',
      }),
    },
    crash: {
      title: 'Free range',
      task: 'Send a guest and boost',
      hint: 'Roll to catch a guest. Bounce to send them. BOOST before the next bounce.',
      read: (s) => calls(s, 1, 1),
    },
    boss: 'Crop dusted',
  },
  candy: {
    flight: {
      title: 'Swiss roll',
      task: 'Finish 2 rolls and land clean',
      hint: 'Roll twice in the air. Stop rolling before impact.',
      read: (s) => cleanRolls(s, 2),
    },
    crash: {
      title: 'Fresh meat',
      task: 'Recruit a volunteer and boost',
      hint: 'Bounce once per guest, then once more to recruit a volunteer. BOOST after a bounce.',
      read: (s) => volunteers(s, 1),
    },
    boss: 'Tooth fairy',
  },
  carnival: {
    flight: {
      title: 'Three-ring circus',
      task: 'Start a stampede',
      hint: 'Catch 3 guests in a row. Meet at least 2 halfway through a roll.',
      read: (s) => ({
        done: !!s.crew?.team.some((t) => t.stampede),
        label: 'Stampede',
      }),
    },
    crash: {
      title: 'Ankle biter',
      task: 'Start a polka and boost',
      hint: 'Catch a guest in flight. Bounce with them to start a polka. BOOST after a bounce.',
      read: (s) =>
        bring(s, 1) ?? { done: !!s.wreck?.show?.polka, label: 'Polka' },
    },
    boss: 'Joint custody',
  },
  office: {
    flight: {
      title: 'In triplicate',
      task: 'Land 3 different tricks',
      hint: 'Roll while rising. Flap during the second roll. Finish with a low spiral.',
      read: (s) =>
        count(Object.keys(s.routine?.counts ?? {}).length, 3, 'tricks'),
    },
    crash: {
      title: 'Mandatory fun',
      task: 'Send 3 guests and boost',
      hint: 'Catch 3 guests. Bounce to send each one, then BOOST.',
      read: (s) => calls(s, 3, 2),
    },
    boss: 'Severance pay',
  },
  moon: {
    flight: {
      title: 'Milky Way',
      task: 'Catch 4 guests',
      hint: 'Spend flaps to stay aloft. Roll as each guest approaches.',
      read: (s) => guests(s, 4),
    },
    crash: {
      title: 'Cheese board',
      task: 'Send 3 and boost at ×4',
      hint: 'Catch 3 guests and bounce to send them. Save your BOOST for 4 bounces in a row.',
      read: (s) => calls(s, 3, 4),
    },
    boss: 'Udder eclipse',
  },
  afterlife: {
    flight: {
      title: 'Downward spiral',
      task: 'Finish a death spiral',
      hint: 'Roll low on the way down. Finish the turn before impact.',
      read: (s) => ({
        done: !!s.routine?.counts.spiral,
        label: 'Death spiral',
      }),
    },
    crash: {
      title: 'Late checkout',
      task: 'First boost after 2 bounces',
      hint: 'Bounce twice. Use your first BOOST before bounce three.',
      read: (s) => {
        if ((s.contentVersion ?? 0) >= 8) return firstPair(s);
        const beats = perfect(s, 2);
        return beats.done
          ? { done: !!s.wreck?.show?.stomp?.strike, label: 'Land a stomp' }
          : beats;
      },
    },
    boss: 'Death warmed up',
  },
  reef: {
    flight: {
      title: 'Plug the leak',
      task: 'Catch a guest and save a flap',
      hint: 'Roll to catch a guest. Keep at least one flap unused until impact.',
      read: (s) => {
        const caught = guests(s, 1);
        if (!caught.done) return caught;
        return { done: landed(s) && s.flaps > 0, label: 'Save a flap' };
      },
    },
    crash: {
      title: 'Double flush',
      ...boostTask(2),
      read: (s) => perfect(s, 2),
    },
    boss: 'Royal pain',
  },
  feast: {
    flight: {
      title: 'Plus one',
      task: 'Catch 2 guests',
      hint: 'Roll as each of the first two guests approaches.',
      read: (s) => guests(s, 2),
    },
    crash: {
      title: 'Room service',
      task: 'Send 2 guests and boost twice',
      hint: 'Catch 2 guests. Bounce twice. BOOST after each or reach bounces 6 and 10.',
      read: (s) => calls(s, 2, 1),
    },
    boss: 'Stuffed again',
  },
  jurassic: {
    flight: {
      title: 'Pigs in blankets',
      task: 'Finish 3 rolls and land clean',
      hint: 'Roll three times early. Finish your last spin before impact.',
      read: (s) => cleanRolls(s, 3),
    },
    crash: {
      title: 'Pork crackling',
      ...boostTask(3),
      read: (s) => perfect(s, 3),
    },
    boss: 'Mass ex-stink-tion',
  },
  opera: {
    flight: {
      title: 'Break a leg',
      task: 'Roll into a ballet landing',
      hint: 'Save your last roll for a low descent. Complete the spiral before impact.',
      read: (s) => ({
        done: landed(s) && s.flips > 0 && s.landing === 'ballet',
        label: 'Ballet landing',
      }),
    },
    crash: {
      title: 'Understudy',
      task: 'Bounce twice with a volunteer and boost',
      hint: 'Bounce at least twice, including once with no guests left. BOOST after a bounce.',
      read: (s) => {
        const extra = volunteers(s, 1);
        return extra.done ? perfect(s, 2) : extra;
      },
    },
    boss: 'Bleat the odds',
  },
  gut: {
    flight: {
      title: 'Hold it in',
      task: 'Catch a guest with just 1 clean roll',
      hint: 'Roll to meet the first guest. Save every other roll for another day.',
      read: singleRoll,
    },
    crash: {
      title: 'Second helping',
      task: 'Recruit 2 volunteers and boost',
      hint: 'Send everyone, then bounce twice with no guests left. BOOST after a bounce.',
      read: (s) => volunteers(s, 2),
    },
    boss: 'Holy roller',
  },
  clock: {
    flight: {
      title: 'Rude awakening',
      task: 'Honk on a catch',
      hint: 'Spend every flap. Start a roll, then honk just before meeting a guest.',
      read: (s) => ({ done: !!s.crew?.rang, label: 'Honk on a catch' }),
    },
    crash: {
      title: 'Five more minutes',
      task: 'Save for a ×6 boost',
      hint: 'Bounce 6 times without spending. They BOOST together.',
      read: (s) => perfect(s, 5),
    },
    boss: 'Cuckoo coup',
  },
};
