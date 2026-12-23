import type { CarnageCue } from '../../lib/game/catalogue/escalation';
import { createGame, type GameState } from '../../lib/game/simulation';
import type { WorldId } from '../../lib/game/content';

/** Buttercup's head, `age` seconds after it came to rest beside the first act. */
export function dignifiedLanding(
  world: WorldId,
  age: number,
  cue: string,
  extra: Partial<CarnageCue> = {},
) {
  const state: GameState = createGame();
  Object.assign(state, {
    phase: 'landing',
    world,
    x: 3000,
    impactX: 3000,
    reactive: true,
    landing: 'dignified',
    time: 8 + age,
    sceneTime: 8 + age,
  });
  state.wreck = {
    bodies: [
      {
        id: 1,
        part: 'offended-head',
        x: 3000,
        y: -43,
        w: 74,
        h: 83,
        angle: 0,
        tint: 0xffffff,
        alpha: 1,
        boss: false,
      },
    ],
    focusId: 1,
    headId: 1,
    focusX: 3000,
    focusY: -43,
    time: 8 + age,
    kicks: 0,
    abilityReady: false,
    abilityAge: 20,
    havoc: 20,
    bossHits: 0,
    caption: '',
    synergy: '',
    carnage: {
      attachments: [],
      cues: [
        {
          id: cue,
          kind: 'landing',
          stage: 0,
          at: 8,
          x: 3000,
          y: 0,
          seed: 31,
          power: 1,
          world,
          landing: 'dignified',
          ...extra,
        },
      ],
    },
  };
  return state;
}
