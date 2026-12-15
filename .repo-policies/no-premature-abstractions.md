# Policy: No Premature Abstractions

Reject single-implementation interfaces, factories, speculative strategy or plugin layers, unused options or flags, and pass-through wrappers that add indirection without hiding real complexity or decoupling a real boundary.

The game already has its seams: `GameController` (lib/game/controller.ts) for app-to-game calls, `GameRenderer` (lib/game/renderer.ts) for drawing, `CrashWorld` (lib/game/crash.ts) for physics. Extend those before adding a layer.

Flag a new module that could collapse into its only caller without hurting testability, or that exists for fewer than three real callers.
