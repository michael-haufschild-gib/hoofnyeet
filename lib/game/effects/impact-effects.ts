import { ScreenBreak } from './shaders/screen-break';
import {
  Application,
  Container,
  Graphics,
  Sprite,
  Texture,
  type Renderer,
} from 'pixi.js';
import { prepareFilters } from './shaders/prepare-pipelines';
import { ImpactBurst, type ImpactShot } from './impact-caption';
import { ImpactLens } from './impact-lens';
import { portalVortex } from './shaders/portal-vortex';
import { GallopEffects } from './gallop/gallop';
import { NuclearEffects } from './nuclear';
import { eventSceneTime, impactMote } from './motion/impact-motion';
import {
  BIG_SOUNDS,
  debrisKind,
  debrisTint,
  drawAbilityRings,
  drawSingularity,
  IMPACT_SOUNDS,
  pruneMotes,
  sparkleCue,
  spawnMote,
  type Mote,
  type MoteKind,
} from './impact-debris';
import { hashSeed, random } from '../content';
import type { GameEvent, GameState } from '../simulation';
type Wreck = NonNullable<GameState['wreck']>;
// Short burst/shard and sparkle-tail curves adapted from Slot's pixi-runtime
// particle presets. One manually advanced clock, no ticker or asynchronous replay.
/**
 * Impact feedback for one attempt: pooled debris sprites, comic captions, the
 * decaying camera shake read back through `shakeAt`, and the ability portal.
 * Every visual is sampled from the clock handed to `update` in seconds, so a
 * replay repaints identically and nothing runs between calls. `event` may be
 * fed the same cue twice; identified cues are remembered and ignored. Owns
 * the textures it generates, which `dispose` releases.
 */
export class ImpactEffects {
  density = 1;
  container = new Container();
  backdrop = new Container();
  readonly lens = new ImpactLens();
  readonly nuclear: NuclearEffects;
  readonly breach: ScreenBreak;
  readonly gallop: GallopEffects;
  private front = new Container();
  private motes: Mote[] = [];
  private readonly bursts = [new ImpactBurst(), new ImpactBurst()] as const;
  private textures: Texture[] = [];
  private elapsed = 0;
  private shakeBorn = -Infinity;
  private shakePower = 0;
  private seen = new Set<string>();
  private flightTrail: Sprite[] = [];
  private prepared = false;
  private waves = new Graphics();
  private portal = new Sprite({
    texture: Texture.WHITE,
    anchor: 0.5,
    label: 'ability-vortex',
  });
  private portalFilter = portalVortex();
  constructor(app: Application, artwork: Record<string, Texture>) {
    this.nuclear = new NuclearEffects(artwork);
    this.breach = new ScreenBreak(artwork);
    this.gallop = new GallopEffects(artwork);
    this.backdrop.addChild(this.gallop, this.nuclear.view);
    this.container.addChild(
      this.waves,
      this.portal,
      this.front,
      this.nuclear.foreground,
    );
    this.portal.filters = [this.portalFilter];
    this.portal.visible = false;
    for (let i = 0; i < 12; i++) {
      const sprite = new Sprite({ anchor: 0.5, label: 'flight-spark' });
      sprite.tint = 0xffe798;
      sprite.visible = false;
      this.front.addChild(sprite);
      this.flightTrail.push(sprite);
    }
    for (const burst of this.bursts) {
      this.backdrop.addChild(burst.sprite);
      this.front.addChild(burst.label);
    }
    // Acquire GPU targets last. A failed shader constructor leaves no owner
    // the caller could ask to release them.
    this.textures = this.createTextures(app);
    const spark = this.textures[1] ?? Texture.EMPTY;
    for (const sprite of this.flightTrail) sprite.texture = spark;
  }
  private createTextures(app: Application) {
    const shapes = [
      new Graphics().circle(16, 16, 15).fill(0xffffff),
      new Graphics().star(16, 16, 4, 15, 4).fill(0xffffff),
      new Graphics().poly([0, 0, 19, 4, 7, 17]).fill(0xffffff),
    ];
    const textures: Texture[] = [];
    try {
      for (const shape of shapes)
        textures.push(app.renderer.generateTexture(shape));
      return textures;
    } catch (error) {
      for (const texture of textures) texture.destroy(true);
      throw error;
    } finally {
      for (const shape of shapes) shape.destroy();
    }
  }

  /** Keep the recorded event history, living debris and burst clocks intact.
   * Only GPU-generated textures and released caption rasters need rebuilding. */
  restoreGraphics(app: Application) {
    const previous = this.textures;
    this.textures = this.createTextures(app);
    for (const sprite of [
      ...this.flightTrail,
      ...this.motes.map((m) => m.sprite),
    ]) {
      const index = previous.indexOf(sprite.texture);
      if (index >= 0) sprite.texture = this.textures[index];
    }
    for (const texture of previous) texture.destroy(true);
    for (const burst of this.bursts) burst.label.unload();
    this.prepare(app.renderer, true);
  }

  prepare(renderer: Renderer, force = false) {
    // The cloud may arrive on a later course when dynamite is first equipped.
    this.nuclear.prepare(renderer, force);
    this.breach.prepare(renderer, force);
    if (this.prepared && !force) return;
    prepareFilters(renderer, [
      this.bursts[0].filter,
      this.portalFilter,
      this.lens.filter,
    ]);
    this.prepared = true;
  }

  private mote(
    x: number,
    y: number,
    rng: () => number,
    kind: MoteKind,
    color: number,
    reduced: boolean,
    born: number,
  ) {
    if (this.motes.length >= (reduced ? 60 : 260) * this.density) return;
    const mote = spawnMote(this.textures, kind, x, y, color, born, rng);
    this.front.addChild(mote.sprite);
    this.motes.push(mote);
  }

  /** Records an identified cue and reports whether it is new. Unidentified
   * cues are always new: they are already keyed by position and time. */
  private remember(e: GameEvent) {
    if (!e.id) return true;
    if (this.seen.has(e.id)) return false;
    this.seen.add(e.id);
    if (this.seen.size > 1600)
      this.seen.delete(this.seen.values().next().value!);
    return true;
  }

  /** Sparkles above a flourish, in ghost green when the pony phases through. */
  private glideSparkles(
    e: GameEvent,
    sound: string,
    rng: () => number,
    reduced: boolean,
    born: number,
  ) {
    const count = Math.ceil((reduced ? 3 : 10) * this.density);
    const tint = sound === 'ghost' ? 0x8dfbe0 : 0xffdf72;
    for (let i = 0; i < count; i++)
      this.mote(e.x, e.y - 30, rng, 'star', tint, reduced, born);
  }

  /** The full debris spread of one impact, widest for the heaviest sounds. */
  private impactMotes(
    e: GameEvent,
    rng: () => number,
    reduced: boolean,
    born: number,
    big: boolean,
    gentle: boolean,
  ) {
    const count = Math.ceil((reduced ? 6 : big ? 42 : 16) * this.density);
    for (let i = 0; i < count; i++)
      this.mote(
        e.x,
        e.y,
        rng,
        debrisKind(i),
        debrisTint(i, gentle),
        reduced,
        born,
      );
  }

  /** One readable impact at a time. A blast can interrupt an ordinary
   * hit, including one recorded on the very same tick. Debris and pressure
   * waves still fire even when the lettering is already occupied. */
  private takeBurstSlot(sound: string, born: number) {
    const [hit, blast] = this.bursts;
    if (sound === 'explosion') {
      if (born - blast.born < 0.15) return;
      hit.cut(born);
      return blast;
    }
    if (born >= hit.until && born >= blast.until) return hit;
    return undefined;
  }

  event(e: GameEvent, reduced: boolean, gentle: boolean) {
    if (!this.remember(e)) return;
    const born = eventSceneTime(e, this.elapsed);
    const sound = e.sound ?? e.kind;
    if (sound === 'tap' || sound === 'jump') {
      this.gallop.kick(e.x, born);
      return;
    }
    // Capacity is evaluated at the contact tick, including when several ticks
    // arrive between renders. Slow rendering must not discard different debris.
    this.motes = pruneMotes(this.motes, born);
    const rng = random(hashSeed(e.id ?? `${sound}:${e.x}:${born}`));
    this.lens.event(e, this.elapsed);
    if (sparkleCue(e, sound)) this.glideSparkles(e, sound, rng, reduced, born);
    if (!IMPACT_SOUNDS.includes(sound)) return;
    this.shakePower = Math.max(
      this.shakeAt(born),
      sound === 'explosion' ? 14 : 6,
    );
    this.shakeBorn = born;
    const big = BIG_SOUNDS.includes(sound);
    this.impactMotes(e, rng, reduced, born, big, gentle);
    if (reduced) return;
    this.takeBurstSlot(sound, born)?.start(
      e,
      sound,
      -0.095 + rng() * 0.14,
      big,
      born,
    );
  }
  shakeAt(time: number) {
    if (time < this.shakeBorn) return 0;
    return this.shakePower * Math.exp(-Math.max(0, time - this.shakeBorn) * 12);
  }
  update(
    time: number,
    s: GameState,
    reduced: boolean,
    world: Container,
    gentle = false,
    shot?: ImpactShot,
  ) {
    this.elapsed = time;
    this.gallop.draw(s, time, world, reduced, this.density, gentle);
    const blast = this.nuclear.update(
      s.wreck?.carnage?.cues ?? [],
      s.wreck?.time ?? 0,
      reduced,
      gentle,
      this.density,
      shot,
    );
    this.breach.draw(shot, s.bill, blast, reduced, gentle, this.density);
    // One framebuffer per frame even when the volley starts on a collision.
    this.lens.update(
      time,
      s,
      world,
      reduced || this.breach.filter.enabled,
      this.density,
    );
    this.updateFlightTrail(time, s, reduced);
    for (const burst of this.bursts) burst.draw(time, s, reduced, shot);
    this.updateMotes(time);
    this.waves.clear();
    const wreck = s.wreck;
    this.portal.visible = false;
    if (wreck && !wreck.abilityReady) this.updateAbility(s, wreck, reduced);
  }

  /** Poses the sparkle tail behind a pony in flight. The pool is fixed and
   * every sample is a fraction of a 0.05 s cycle behind the one before it, so
   * the tail reads the same at any frame rate. Beans replace it with a plume. */
  private updateFlightTrail(time: number, s: GameState, reduced: boolean) {
    for (let i = 0; i < this.flightTrail.length; i++) {
      const p = this.flightTrail[i];
      const age = (time % 0.05) + i * 0.05;
      p.visible =
        s.phase === 'flight' &&
        !reduced &&
        !s.equipment.includes('beans') &&
        i < 12 * this.density;
      if (!p.visible) continue;
      p.position.set(
        s.x - 45 - s.vx * age * 0.7,
        s.y - 40 - s.vy * age * 0.5 + Math.sin(time * 9 - i) * 7,
      );
      p.rotation = time * 3 + i * 1.7;
      p.width = p.height = (7 + Math.sin(i * 3.7) * 3) * (1 - age);
      p.alpha = (1 - age / 0.6) * 0.75;
    }
  }

  /** Re-poses every live mote from its closed-form motion and retires the
   * ones whose life has run out, so a rewound clock keeps its debris. */
  private updateMotes(time: number) {
    for (const m of this.motes) {
      const pose = impactMote(m, time);
      m.sprite.visible = !!pose;
      if (pose) {
        m.sprite.position.set(pose.x, pose.y);
        m.sprite.rotation = pose.angle;
        m.sprite.alpha = pose.alpha;
        m.sprite.width = m.sprite.height = pose.size;
      } else if (time >= m.born + m.life) m.sprite.destroy();
    }
    this.motes = this.motes.filter((m) => !m.sprite.destroyed);
  }

  /** Paints the 1.3 s of feedback that follows a spent ability: the vortex
   * for the two that displace the pony, and the shock waves for all of them. */
  private updateAbility(s: GameState, wreck: Wreck, reduced: boolean) {
    const age = wreck.abilityAge ?? 10,
      x = wreck.focusX,
      y = wreck.focusY;
    if (age >= 0 && age < 1.3 && ['blackhole', 'ghost'].includes(s.ability))
      this.showPortal(x, y, age, s.ability, reduced);
    if (age < 1.3 && !reduced) {
      if (s.ability === 'blackhole') drawSingularity(this.waves, x, y, age);
      else drawAbilityRings(this.waves, s.ability, x, y, age);
    }
  }

  /** Opens the shared vortex sprite on the handoff. Reduced motion freezes
   * its swirl at a fixed phase and dims it rather than hiding it. */
  private showPortal(
    x: number,
    y: number,
    age: number,
    ability: string,
    reduced: boolean,
  ) {
    this.portal.visible = true;
    this.portal.position.set(x, y);
    this.portal.width = this.portal.height =
      ability === 'blackhole' ? 330 : 245;
    const u = this.portalFilter.resources.portal.uniforms;
    u.uAge = reduced ? 0.5 : age;
    u.uTime = reduced ? 0 : age;
    u.uGhost = ability === 'ghost' ? 1 : 0;
    u.uOpacity =
      Math.min(1, age * 12) *
      Math.min(1, (1.3 - age) / 0.25) *
      (reduced ? 0.45 : 1);
  }
  reset() {
    this.elapsed = 0;
    this.shakeBorn = -Infinity;
    this.shakePower = 0;
    this.seen.clear();
    this.breach.filter.enabled = false;
    this.lens.reset();
    this.nuclear.reset();
    this.gallop.reset();
    this.portal.visible = false;
    this.portalFilter.resources.portal.uniforms.uOpacity = 0;
    for (const p of this.flightTrail) p.visible = false;
    for (const m of this.motes) m.sprite.destroy();
    this.motes = [];
    for (const burst of this.bursts) burst.reset();
    this.waves.clear();
  }
  dispose() {
    this.reset();
    this.breach.filter.destroy();
    this.lens.dispose();
    this.nuclear.dispose();
    this.gallop.destroy({ children: true });
    this.portalFilter.destroy();
    for (const b of this.bursts) b.filter.destroy();
    for (const t of this.textures) t.destroy(true);
  }
}
