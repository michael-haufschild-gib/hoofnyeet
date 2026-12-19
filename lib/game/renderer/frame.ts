import type { RenderStage } from './layers';
import type { GameState } from '../simulation';
import { TITLE_PONY_X } from '../camera';
import { weatherLight } from '../weather/clock';
import { drawJetstream } from '../art/flight';
import { frameShot, paintBackdrop, poseSubject } from './camera-stage';
import {
  layoutLabels,
  paintAftermath,
  paintBestMarker,
  paintLanding,
  paintTerrain,
} from './course-layer';
import { paintProps, paintRings, paintShadows } from './crowd-layer';
import {
  paintBodies,
  paintCrashHat,
  paintFlash,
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
  r.pony.visible = !crash;
  const rig = poseSubject(r, s, time, crash, title, ponyX);
  frameShot(r, s, dt, time, rig);
  const groundY = paintBackdrop(
    r,
    s,
    time,
    title,
    weatherLight(s.weather, time),
  );
  r.track.clear();
  const left = r.cameraX - (r.w / 2 + 32) / r.zoom;
  drawJetstream(r.track, s, left, left + (r.w + 64) / r.zoom, time, r.reduced);
  paintTerrain(r, s, left);
  layoutLabels(r, s, title, groundY);
  paintLanding(r, s, crash);
  paintAftermath(r, s, time, crash);
  r.gnashers?.draw(r.track, s, r.reduced, r);
  r.crowdLayer.draw(r, s, time);
  paintProps(r, s, time, title);
  paintRings(r, s, time, title, crash);
  paintBestMarker(r);
  paintShadows(r, s, crash, ponyX);
  const action = r.monocle?.draw(r, s, crash) ?? s;
  r.jet?.draw(r, crash ? s.wreck : null);
  paintMarker(r, action, crash);
  paintBodies(r, action, crash);
  paintCrashHat(r, action, time, crash);
  stepParticles(r, dt);
  paintFlash(r, s);
  const shot = r.cast.measure(r, action);
  updateEffects(r, action, time);
  const room = r.impactEffects.breach;
  r.cast.draw(r, action, room.cutaway, shot);
  r.impactEffects.nuclear.supper(r, r.cast.invasion?.view);
  r.deluge?.draw(r, s, r.cast.lastShot);
  r.riot?.air.draw(r, action);
  const wreck = crash ? action.wreck : null;
  r.riot?.draw(r, wreck, room.open);
  r.breakout.follow(r, wreck, room.open, r.cast.encore.bow.view);
  r.gearShow?.draw(r, action, r.cast.lastShot);
  // Leave the room free of grade cards and stage signs.
  if (r.playerMarker.parent) r.playerMarker.parent.renderable = !room.open;
  r.cast.overlay.renderable = !room.open;
  r.routineShow.front.renderable = !room.open;
  const weather = r.weather?.draw(r, s, time, groundY);
  r.scenery?.light(weather);
  r.sideshow.draw(r, s, time, weather);
  r.projection.draw(r, s, time);
}
