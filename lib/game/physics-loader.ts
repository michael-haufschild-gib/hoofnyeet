import RAPIER from '@dimforge/rapier2d-compat';

let pending: Promise<void> | undefined;

/** The session can start the selected binary as soon as the bindings arrive.
 * Direct crash callers and retries share the same initialization. */
export function startSolver() {
  return (pending ??= RAPIER.init().catch((error) => {
    pending = undefined;
    throw error;
  }));
}
