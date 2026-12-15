# Policy: No Tautological or Mock-Theater Tests

Reject tests that only assert existence or truthiness, mirror implementation internals, mock the module under test, use arbitrary sleeps or `waitForTimeout()`, or weaken, skip or delete an existing assertion. The `hoof/*` test rules in docs/lint-rules.md catch the mechanical forms.

Every test names the concrete production bug it would catch in its description. Prefer the real simulation (`stepGame` in lib/game/simulation.ts) and real browser flows through tests/browser/fixtures.ts over stubs.
