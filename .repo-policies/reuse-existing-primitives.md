# Policy: Reuse Canonical Primitives

Check `primitives.yaml` and the owning folder (docs/lint-rules.md lists which folder owns what) before accepting a new helper, loader, storage call, random source, clock read, id type, class-name merge, dialog, or Playwright fixture.

Reject re-implemented utilities, copy-pasted blocks of 8 or more lines, and a second way of doing something the repository already does one way. Machine checks cover part of this (`.ast-grep/rules`, `scripts/guardrails/duplication.mjs`, `scripts/guardrails/unique-exports.mjs`); review covers the rest.

A genuinely new shared primitive is registered in `primitives.yaml` in the same change, with the rule that bans the raw pattern it replaces.
