import type { RenderStage } from './layers';
import type { GameState } from '../simulation';
import { TITLE_PONY_X } from '../camera';
import { weatherLight } from '../weather/clock';
import {
  frameShot,
  paintBackdrop,
  poseSubject,
  rattle,
  steady,
} from './camera-stage';
import { layoutLabels } from './course/signs';
import { plantHooves } from './pony-rig';
import {
  beginTrack,
  paintAftermath,
  paintBestMarker,
  paintLanding,
  paintTerrain,
} from './course-layer';
import { paintProps, paintRings, paintShadows } from './crowd-layer';
import {
  paintBodies,
  paintCrashHat,
  paintMarker,
  stepParticles,
  updateEffects,
} from './wreck-layer';

/** Update every layer from one frozen observation. Physics uses the original
 * scene. Only the foreground sprites see the optically enlarged poses.
 * Both clocks are in seconds. The renderer owns presentation and disposal. */
export function composeFrame(
  r: RenderStage,
  s: GameState,
  dt: number,
  time: number,
) {
  const crash = !!s.wreck && ['landing', 'results', 'replay'].includes(s.phase),
    title = s.phase === 'title';
  const ponyX = title ? TITLE_PONY_X : s.x;
  // Every layer below measures the unshaken picture.
  steady(r);
  const rig = poseSubject(r, s, time, crash, title, ponyX);
  const bottom = frameShot(r, s, dt, time, rig);
  plantHooves(r, s, bottom);
  const groundY = paintBackdrop(
    r,
    s,
    time,
    title,
    weatherLight(s.weather, time),
  );
  const left = r.cameraX - (r.w / 2 + 32) / r.zoom;
  beginTrack(r, s, left, time);
  paintTerrain(r, s, left);
  layoutLabels(r, s, title, groundY);
  paintLanding(r, s, crash);
  paintAftermath(r, s, time, crash);
  r.gnashers?.draw(r.track, s, r.reduced, r);
  r.crowdLayer.draw(r, s, time);
  r.mayhem?.draw(r, s);
  paintProps(r, s, time, title);
  paintRings(r, s, time, title, crash);
  paintBestMarker(r);
  paintShadows(r, s, crash, ponyX);
  r.waitingProps.draw(r, s);
  const action = r.monocle?.draw(r, s, crash) ?? s;
  r.jet?.draw(r, crash ? s.wreck : null);
  paintBodies(r, action, crash);
  // The locator hugs this frame's costume and joint deformation on a seek.
  paintMarker(r, action, crash);
  paintCrashHat(r, action, time, crash);
  stepParticles(r, dt);
  const shot = r.cast.measure(r, action);
  updateEffects(r, action, time);
  const room = r.impactEffects.breach;
  r.cast.draw(r, action, room.cutaway, shot, r.clinic.imprint(r, action));
  r.clinic.finish(r, action, shot);
  r.impactEffects.nuclear.supper(r, r.cast.invasion?.view);
  r.deluge?.draw(r, s, r.cast.lastShot);
  r.riot?.air.draw(r, action);
  const wreck = crash ? action.wreck : null;
  r.riot?.draw(r, wreck, room.open);
  r.special.draw(r, action);
  r.breakout.follow(r, wreck, room.open, r.cast.encore);
  r.gearShow?.draw(r, action, r.cast.lastShot);
  // Leave the room free of grade cards and stage signs.
  if (r.playerMarker.parent) r.playerMarker.parent.renderable = !room.open;
  r.cast.overlay.renderable = !room.open;
  r.routineShow.front.renderable = !room.open;
  const weather = r.weather?.draw(r, s, time, groundY);
  r.scenery?.light(weather);
  r.sideshow.draw(r, s, time, weather);
  r.projection.draw(r, s, time);
  if (!r.reduced) rattle(r, s);
}
