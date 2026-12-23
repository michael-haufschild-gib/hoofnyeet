import {
  Rectangle,
  Sprite,
  type Renderer,
  type Container,
  type Texture,
} from 'pixi.js';
import {
  wipeouts,
  type Wipeout,
  type Wound,
} from '../../crash/injury/catalogue';
import type { PonyId } from '../../catalogue/cosmetics';
import type { TextureUploads } from '../texture-uploads';
import type { ArenaArtwork } from '../asset-loading';
import type { StandIns } from '../../special/booking';
import type { CrashFrame } from '../../catalogue/wreck';
import type { GameState } from '../../game-state';
import type { ArcadeShot } from '../../crew/staging';
import { recolour } from '../../effects/shaders/pony-palette';
import { WipeoutActor, type InjuryRig } from './wipeout';

/** Services shared by the optional face and full-body atlases. */
export interface WoundMedia {
  app: { renderer: Renderer };
  uploads: Pick<TextureUploads, 'warm'>;
  artwork: Pick<ArenaArtwork, 'load' | 'archive' | 'releasePending'>;
  special: { standIns: StandIns };
  disposed: boolean;
  gentle: boolean;
}
interface Scene {
  gentle: boolean;
  reduced: boolean;
  surrender?: Pick<Container, 'visible'>;
  cast: { finish: { injury: Container } };
}

const pathFor = (id: Wipeout) => '/arcade/wipeout-' + id + '.webp';
interface Print {
  id: Wipeout;
  pony: PonyId;
  uploads: WoundMedia['uploads'];
  ready?: Promise<void>;
  actor?: WipeoutActor;
  tint?: Texture;
}

// A missed launch has no damage progression or points. Dress the actual
// breakup on its single recorded frame. A faceplant into the post bursts
// straight through the muzzle. An early jump leaves it dangling instead.
function costume(s: GameState, w: CrashFrame | null): Wound | undefined {
  const log = w?.carnage;
  if (log?.wound) return log.wound;
  if (!w?.jumpMiss || !log?.spill || (s.contentVersion ?? 0) < 11) return;
  const id = s.bill?.wipeout;
  if (!id) return;
  return { id, tier: w.jumpMiss === 'early' ? 2 : 3, at: log.spill.at };
}

/** A single late-arriving sheet. Never wait for it on a real start.
 * If it arrives after contact the actor joins at the recorded pose.
 * The historical sheet doubles as an offline fallback. */
export class Clinic {
  private current?: Print;
  private wanted?: Wipeout;
  private coat: PonyId = 'buttercup';

  prepare(r: WoundMedia, id: Wipeout | undefined, pony: PonyId) {
    this.wanted = id;
    this.coat = pony;
    const prior = this.current;
    if (
      prior &&
      prior.id === id &&
      prior.pony === pony &&
      prior.uploads === r.uploads
    )
      return prior.ready;
    this.retire(r, id);
    if (!id || r.gentle || !wipeouts.includes(id)) return;
    const job: Print = { id, pony, uploads: r.uploads };
    this.current = job;
    job.ready = this.fetch(r, job).catch((error: unknown) => {
      if (this.current !== job || r.disposed) return;
      r.special.standIns.waiting.set(pathFor(id), error);
      this.retire(r);
    });
    return job.ready;
  }

  resume(r: WoundMedia) {
    return this.prepare(r, this.wanted, this.coat);
  }

  private async fetch(r: WoundMedia, job: Print) {
    const { id, pony, uploads } = job;
    const key = pathFor(id);
    // If one of the two jobs failed first, wait for its companion before
    // archiving. Otherwise a late bitmap could escape retirement.
    const rig: Promise<{ default: InjuryRig }> = import(
      `../../../../assets/source-art/wipeouts/rigs/${id}.json`
    );
    const [art, source] = await Promise.allSettled([r.artwork.load(key), rig]);
    if (art.status === 'rejected') throw art.reason;
    if (source.status === 'rejected') throw source.reason;
    const sheet = art.value;
    if (this.current !== job || r.disposed || uploads !== r.uploads) return;
    await uploads.warm(r.app.renderer.prepare, [sheet]);
    if (this.current !== job || r.disposed || uploads !== r.uploads) return;
    if (pony !== 'buttercup')
      job.tint = recolour(
        r.app.renderer,
        new Sprite(sheet),
        pony,
        true,
        // The jets are ketchup, pollen or fire. Keep their original colour.
        new Rectangle(0, 0, sheet.width, Math.min(800, sheet.height)),
      );
    job.actor = new WipeoutActor(
      id,
      source.value.default,
      job.tint ?? sheet,
      sheet,
    );
    r.special.standIns.waiting.delete(key);
  }

  private retire(r: WoundMedia, next?: Wipeout) {
    const job = this.current;
    if (!job) return;
    this.dispose();
    if (next !== job.id) r.artwork.releasePending(pathFor(job.id));
    // A decode can also belong to another renderer preparing a shared
    // movie. Let any active upload finish before dropping the pixels.
    void job.ready?.then(() => {
      if (!r.disposed && this.current?.id !== job.id)
        r.artwork.archive(pathFor(job.id));
    });
  }

  passenger(s: GameState) {
    const actor = this.current?.actor;
    return actor && actor.id === s.bill?.wipeout ? actor : undefined;
  }

  begin(r: Scene, s: GameState, w: CrashFrame | null) {
    const actor = this.current?.actor;
    if (!actor) return;
    if (!w && r.surrender?.visible && this.passenger(s)) return;
    const wound = costume(s, w);
    if (
      !w ||
      !wound ||
      r.gentle ||
      wound.id !== actor.id ||
      w.show?.stomp?.strike
    ) {
      actor.hide();
      return;
    }
    const cue = s.special?.cue;
    const busy = !!cue && cue.stage === 'ground' && s.time - cue.at < 1.2;
    return actor.sample(w, wound, r.reduced, busy);
  }

  /** Keep the plate in the recorded coat, including on quiet or older art.
   * Held frames use the same picture and their own recorded contact age. */
  imprint(r: Scene & { ponyTexture(name: string): Texture }, s: GameState) {
    const wreck = s.wreck;
    if (!wreck?.show?.stomp?.strike) return;
    const actor = this.current?.actor;
    if (!r.gentle && actor?.imprint && actor.id === costume(s, wreck)?.id)
      return actor.imprint;
    return { texture: r.ponyTexture('flatButtercup') };
  }

  finish(r: Scene, s: GameState, shot: ArcadeShot | null) {
    const actor = this.current?.actor;
    if (!shot || r.reduced || r.gentle) return;
    if (actor && s.wreck?.carnage?.wound?.id === actor.id)
      actor.escape(r.cast.finish.injury, s, shot);
  }

  dispose() {
    this.current?.actor?.dispose();
    this.current?.tint?.destroy(true);
    this.current = undefined;
  }
}
