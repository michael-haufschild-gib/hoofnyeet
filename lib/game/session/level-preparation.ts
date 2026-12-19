import { eventCast, type Playbill } from '../acts/casting';
import {
  act,
  createGame,
  startGame,
  STEP,
  type GameState,
} from '../simulation';
import { boardingOrder } from '../catalogue/crew';
import { applyChallenge } from '../catalogue/challenge-rules';
import { modifiers, relicArt, relicById, type WorldId } from '../content';
import { decodedImage, loadStep, nextTask } from '../load-step';
import { beginAttempt, items, objective, type RunState } from '../run';
import type { GameRenderer } from '../renderer';
import type { GameSession } from './session-view';

/** Browser inspection tools sometimes draw a pose before choosing a level. */
export async function preparePreview(c: GameSession) {
  c.ready = false;
  try {
    await Promise.all([
      c
        .prepareRenderer()
        .then((renderer) => renderer.loadWorld('farm', 'preview')),
      c.preparePhysics(),
      c.prepareField(),
    ]);
    c.ready = true;
  } catch (error) {
    c.error =
      error instanceof Error ? error.message : 'Could not load the preview.';
  }
  if (!c.disposed) c.publish();
}

/**
 * Keeps the ability illustration resident before the in-game hint mounts.
 *
 * Rejects after 20 seconds so a stalled image cannot hold the course loader
 * open indefinitely. Already-decoded artwork returns at once.
 */
export async function prepareAbilityIcon(
  c: GameSession,
  ability: string,
  signal?: AbortSignal,
) {
  const src = relicArt(ability);
  if (c.abilityIcons.has(src)) return;
  const image = await loadStep(
    'Ability illustration',
    (request) => decodedImage(src, request),
    signal,
  );
  if (!c.disposed && !signal?.aborted) c.abilityIcons.set(src, image);
}

// Rapier's low-level warmup covers the hinge and spring. The first real
// landing also builds the rig, fires its ability and reads contact events.
// Throw away one complete tick, including its private seed, log and pose.
async function practiceLanding(
  c: GameSession,
  kit: Pick<GameState, 'world' | 'ability' | 'equipment' | 'bill'>,
  active: () => boolean,
  drawing: Promise<GameRenderer>,
) {
  if (!c.physics || c.landingPrepared || !active()) return;
  await nextTask();
  if (c.landingPrepared || !active()) return;
  const state = createGame();
  Object.assign(state, kit, {
    mod: modifiers(kit.equipment, kit.world),
    crew: boardingOrder(kit.world, state.seed),
    phase: 'landing',
    launched: true,
    reactive: true,
    impactRotation: -0.18,
    vx: 1820,
    vy: 194,
  });
  const wreck = new c.physics(state);
  try {
    wreck.step(STEP);
    state.wreck = wreck.snapshot();
    wreck.drain();
  } finally {
    wreck.dispose();
  }
  // Use the same detached pose once the cast is available. Free Rapier
  // first and give guide input its own turn before dressing the sprites.
  const renderer = await drawing;
  if (!active()) return;
  await nextTask();
  if (!active()) return;
  renderer.prepareLanding(state);
  c.landingPrepared = true;
}

function courseProgress(
  c: GameSession,
  preparation: NonNullable<GameSession['preparation']>,
  active: () => boolean,
  signal: AbortSignal,
) {
  const completion: [number, number, number, number] = [0, 0, 0, 0];
  let paint: number | undefined;
  const flush = () => {
    paint = undefined;
    if (active()) c.publish();
  };
  const progress = (part: number, value: number) => {
    if (!active()) return;
    completion[part] = value;
    const before = Math.round(100 * preparation.progress);
    preparation.progress =
      completion[0] * 0.48 +
      completion[1] * 0.38 +
      completion[2] * 0.04 +
      completion[3] * 0.1;
    // Cached files can finish in one turn. Keep exact progress available
    // for guide input, but copy the run at most once per visible change.
    if (
      paint !== undefined ||
      before === Math.round(100 * preparation.progress)
    )
      return;
    paint = requestAnimationFrame(flush);
  };
  // Back releases this attempt immediately. The shared renderer and physics
  // may still finish and be reused by the next launch.
  const cancelled = new Promise<void>((resolve) => {
    signal.addEventListener(
      'abort',
      () => {
        if (paint !== undefined) cancelAnimationFrame(paint);
        resolve();
      },
      { once: true },
    );
  });
  return { progress, cancelled };
}

/**
 * Loads artwork, audio and the ability icon for one course together, reporting
 * a blended 0 to 1 through the session's preparation state.
 *
 * Progress from a superseded preparation is discarded, so an abandoned course
 * cannot drive the visible bar.
 */
async function prepareCourse(
  c: GameSession,
  run: RunState,
  selected: WorldId,
  signal: AbortSignal,
  bill: Playbill,
) {
  const preparation = c.preparation;
  if (!preparation) return;
  const ability = relicById(run.ability)?.ability;
  if (!ability) throw new Error('The equipped ability is unavailable.');
  const active = () =>
    !signal.aborted &&
    !c.disposed &&
    c.run === run &&
    c.preparation === preparation;
  const { progress, cancelled } = courseProgress(
    c,
    preparation,
    active,
    signal,
  );
  // Kick off both imports before the synchronous audio device open. Never
  // await a request first. The original tap must also unlock the context.
  const equipment = items(run);
  const kit = { ability, bill, equipment };
  const drawing = c.prepareRenderer(kit);
  const physics = c.preparePhysics();
  const controls = c.prepareField();
  void c.audio.unlock();
  const loading = Promise.all([
    controls,
    drawing.then((renderer) => {
      if (!active()) return;
      progress(0, 0.25);
      return renderer.prepareLevel(
        selected,
        c.save.pony,
        (p) => progress(0, 0.25 + 0.75 * p),
        ability,
        signal,
        bill,
        equipment,
      );
    }),
    physics.then(async () => {
      await practiceLanding(c, { ...kit, world: selected }, active, drawing);
      progress(3, 1);
    }),
    c.audio.prepareLevel(
      selected,
      objective({ ...run, world: selected }).boss,
      (p) => progress(1, p),
      signal,
      bill,
      { mode: run.mode, equipment },
    ),
    prepareAbilityIcon(c, ability, signal).then(() => progress(2, 1)),
  ]);
  await Promise.race([loading, cancelled]);
}

/**
 * Locks in the outfit the attempt is recorded with, then seeds the simulation
 * from the run's equipment, challenge rules and stage seed.
 *
 * A first-time player starts paused behind the control guide; a returning one
 * starts part-way through the countdown.
 */
function dressAttempt(c: GameSession, run: RunState, bill: Playbill) {
  c.attemptAppearance = {
    hat: c.save.hat,
    ponyId: c.save.pony,
    gentle: c.save.gentle,
    reduced: c.save.reduced,
  };
  Object.assign(c.renderer, c.attemptAppearance);
  startGame(c.state);
  // An early opt-in belongs only to this launch. A failure or Back must
  // leave the first lesson available, even if the next call is a retry.
  // A try only starts moving when someone presses a pad.
  if (
    (c.preparation?.guide || run.mode !== 'quick') &&
    run.contentVersion >= 10
  )
    c.state.firstRun = 'waiting';
  if (c.preparation?.guide === 'queued') c.save.controlsSeen = true;
  c.tutorial = c.preparation?.guide === 'reading';
  c.state.paused = c.tutorial || c.preparationInterrupted || document.hidden;
  const reveal = run.mode === 'quick' && c.quickDeck.isNew(run);
  if (!reveal && (run.attempt > 1 || c.save.rounds > 0))
    c.state.phaseTime = 1.45;
  const equipment = items(run),
    mod = applyChallenge(modifiers(equipment, run.world), run.rules);
  Object.assign(c.state, {
    world: run.world,
    contentVersion: run.contentVersion,
    bill,
    equipment,
    ability: run.ability,
    mod,
    reactive: true,
    boss: objective(run).boss,
    seed: run.seed + run.stage * 719,
    disaster: (run.seed + run.stage) % 4,
    maxFlaps: mod.maxFlaps,
    flaps: mod.maxFlaps,
  });
}

/** Clears the recording buffers, physics and celebration flags of the last go. */
function resetAttempt(c: GameSession) {
  c.screen = 'game';
  c.preparation = null;
  c.clock.reset();
  c.frames = [];
  c.recordedEvents = [];
  c.previousSimTime = 0;
  c.recordTick = 0;
  c.recordTime = 0;
  c.lastGallop = -Infinity;
  // Launch cleared all previous inputs. Only a fresh Run key can be
  // held during loading, and an interrupted launch must forget even that.
  if (c.state.paused) c.clearInputs();
  c.playInput = c.held.size ? 'keyboard' : undefined;
  if (c.held.size) act(c.state, 'primary');
  c.crash?.dispose();
  c.crash = null;
  c.renderer.reset();
  c.audio.reset();
  c.pictureTime = undefined;
  c.newBest = false;
  c.newQuickBest = false;
  c.newTourBest = false;
  c.newHats = [];
  c.newGear = [];
  c.newStamps = [];
  c.archiveFailed = false;
  c.persist(c.run);
  if (c.state.paused) c.audio.pause();
}

/** Surfaces a preparation failure on the loader, unless it was superseded. */
function reportPreparationFailure(
  c: GameSession,
  error: unknown,
  preparationId: number,
) {
  if (c.disposed || preparationId !== c.preparationId) return;
  c.error =
    error instanceof Error && error.message.trim()
      ? error.message
      : 'Course preparation was interrupted. Try again.';
  if (c.preparation) c.preparation.failed = true;
}

/** Hands control back to the player once this preparation is the current one. */
function finishPreparation(c: GameSession, preparationId: number) {
  if (!c.disposed && preparationId === c.preparationId) {
    c.ready = true;
    c.publish();
  }
}

function startCourse(
  c: GameSession,
  run: RunState,
  selected: WorldId,
  bill: Playbill,
) {
  if (c.graphicsLost)
    throw new Error(
      'Course preparation was interrupted. Try again when the picture recovers.',
    );
  if (!beginAttempt(run, selected)) {
    c.preparation = null;
    return;
  }
  dressAttempt(c, run, bill);
  resetAttempt(c);
  void c.audio.prepareComedy(run.contentVersion);
  c.repertoire.played(bill);
  if (run.mode === 'quick') c.quickDeck.played(run);
}

/**
 * Prepares a course and drops the player into it, or leaves a retryable error
 * on the loading overlay.
 *
 * Only a briefing or an in-progress run can launch. A newer launch, a dispose
 * or a swapped run abandons this one silently; a lost picture fails loudly,
 * because the course cannot be drawn.
 */
export async function launchLevel(c: GameSession, world?: WorldId) {
  const run = c.run;
  if (
    c.disposed ||
    !c.ready ||
    !run ||
    c.graphicsLost ||
    !['briefing', 'playing'].includes(run.status) ||
    !c.refreshProgress(true)
  )
    return;
  const selected = world ?? run.world;
  const bill = eventCast(run);
  c.ready = false;
  c.error = '';
  const preparationId = ++c.preparationId;
  const job = new AbortController();
  c.preparing = job;
  c.preparationInterrupted = false;
  c.preparation = { world: selected, progress: 0, failed: false };
  if (!c.save.controlsSeen && c.save.rounds === 0)
    c.preparation.guide = 'reading';
  c.clearInputs();
  c.publish();
  try {
    await prepareCourse(c, run, selected, job.signal, bill);
    if (
      job.signal.aborted ||
      c.disposed ||
      preparationId !== c.preparationId ||
      c.run !== run ||
      !c.refreshProgress(true)
    )
      return;
    startCourse(c, run, selected, bill);
  } catch (e) {
    reportPreparationFailure(c, e, preparationId);
  } finally {
    job.abort();
    if (c.preparing === job) c.preparing = undefined;
    finishPreparation(c, preparationId);
  }
}
