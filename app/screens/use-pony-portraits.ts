import { useEffect, useState } from 'react';
import type { ControllerRef } from './types';
import type { ViewState } from '@/lib/game/controller';

interface Portraits {
  key: string;
  portraits: Record<string, string>;
  error: string;
}

function requestPortraits(
  session: NonNullable<ControllerRef['current']>,
  hat: ViewState['save']['hat'],
  key: string,
  publish: (current: Portraits) => void,
) {
  let open = true;
  void session
    .prepareRenderer()
    .then((renderer) => {
      if (!open) return;
      const portraits = renderer.ponyPortraits(hat);
      publish({ key, portraits, error: '' });
    })
    .catch(() => {
      if (open)
        publish({
          key,
          portraits: {},
          error: 'Pony preview couldn’t load. Try again.',
        });
    });
  return () => {
    open = false;
  };
}

/** Ask for pixels only while dressing a pony. The request shares all artwork
 * with a course started from this menu. A closed panel or a new outfit makes
 * the previous response obsolete without aborting that shared work.
 */
export function usePonyPortraits(
  controller: ControllerRef,
  view: ViewState,
  active: boolean,
) {
  const [attempt, retry] = useState(0);
  const [preview, publish] = useState<Portraits>();
  const { hat, gentle } = view.save;
  const key = hat + ':' + gentle + ':' + attempt;
  const show = active && view.ready;
  useEffect(() => {
    const session = controller.current;
    if (!session || !show) return;
    return requestPortraits(session, hat, key, publish);
  }, [controller, show, hat, key]);
  const current = show && preview?.key === key ? preview : undefined;
  return {
    portraits: current?.portraits ?? {},
    error: current?.error ?? '',
    retry: () => retry((n) => n + 1),
  };
}
