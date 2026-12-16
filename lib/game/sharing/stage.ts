import { replayLeadIn } from '../replay';
import type { Recording } from '../session/model';
import type { GameRenderer } from '../renderer';
import type { GameState } from '../game-state';
import type { ExportTask } from './export-task';

/** Holds a renderer from construction through cleanup, including failed loads. */
export interface SceneSurface {
  source: HTMLCanvasElement;
  renderer?: GameRenderer;
}

/**
 * The still and movie use the same outfit cache, course and graphics as the
 * recorded attempt. Check after each asynchronous boundary so late asset
 * arrivals never restart a disposed scene.
 */
export async function prepareScene(
  surface: SceneSurface,
  recording: Recording,
  frames: GameState[],
  size: { width: number; height: number },
  task: ExportTask,
) {
  const first = frames[0];
  if (!first) throw new Error('Complete an attempt first.');
  const { GameRenderer } = await import('../renderer');
  task.check();
  const renderer = new GameRenderer(surface.source, 1);
  surface.renderer = renderer;
  await renderer.load();
  task.check();
  const appearance = recording.appearance;
  renderer.hat = first.outfit?.hat ?? appearance?.hat ?? renderer.hat;
  renderer.ponyId =
    first.outfit?.ponyId ?? appearance?.ponyId ?? renderer.ponyId;
  if (appearance) {
    renderer.gentle = appearance.gentle;
    renderer.reduced = appearance.reduced;
  }
  renderer.resize(size.width, size.height);
  await Promise.all([
    renderer.prepareLevel(
      first.world,
      renderer.ponyId,
      undefined,
      first.ability,
      undefined,
      first.bill,
      first.equipment,
    ),
    renderer.prepareOutfits(frames),
  ]);
  task.check();
  return renderer;
}

/** Restore living effects at a cut without replaying any earlier sound. */
export function primeScene(
  renderer: GameRenderer,
  recording: Recording,
  first: number,
) {
  for (const event of replayLeadIn(recording.events, recording.frames, first))
    renderer.event(event);
}

/**
 * Optional local branding must never prevent a save on a patchy connection.
 * The caller draws a text or vector alternative if the art is unavailable.
 */
export function arcadeArt(filename: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    const finish = (loaded: boolean) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      if (!loaded) image.removeAttribute('src');
      resolve(loaded ? image : null);
    };
    const timer = setTimeout(() => finish(false), 1800);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = '/arcade/' + filename;
  });
}
