# Policy: Minimal State Representation

Reject boolean soup (`isLoading && !hasError && isReady`) where a closed union makes invalid states unrepresentable; game phases already use a `phase` union in lib/game/game-state.ts.

Reject derived state stored separately when it can be computed from canonical state, such as view fields that `app/screens/derive-view.ts` could derive.

Simulation state stays a pure function of seed, inputs and the fixed step: no wall-clock reads or `Math.random()` inside it.
