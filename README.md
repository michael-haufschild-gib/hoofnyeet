# Hoof & Yeet · Extremely Unstable

A two-button browser game about a horse, a trampoline and the circumstances behind a very large shoe. Get a running start, launch as far as possible and keep the wreck moving. Expect cartoon blood, detachable organs and occasional close harmony.

## Local play

Use Node.js 24 or newer and pnpm 10. The repository pins the package manager.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by [Vercel Portless](https://github.com/vercel-labs/portless). Run `pnpm exec portless get hoofnyeet` to look it up again. Portless reuses the local proxy configuration and may request certificate trust on first use. Its optional LAN mode lets a phone on the same network join. Records, settings and incidents belong to the browser origin, including port and scheme.

## Getting good at it

| Default input                   | Run-up                | Leap  | Flight             | Crash           |
| ------------------------------- | --------------------- | ----- | ------------------ | --------------- |
| ← / A / left click / left pad   | Jump once             | Buck  | Flap, honk or spit | Bounce or punch |
| → / D / right click / right pad | Hold or tap to gallop | Bite  | Air trick          | Power or fart   |
| P, Escape or pause button       | Pause                 | Pause | Pause              | Pause           |

Practice the jump during first load. The chicken works before the physics engine is ready. Run on the right and jump on the left. Each key stays on its side throughout the run. The first arrow or letter you use picks the on-screen prompts. Switch pairs whenever you like. Remap a side under **Settings → Controls & sound** to replace both defaults on that side. The device you use to jump chooses the prompts near the horse. Touch uses the two pads.

1. **Hit the trampoline.** Tour and Daily wait for your first move. The opening joke comes with a short goal. Run at least once, then jump whenever you like before the post. Launch early for a huge leap or gallop longer to hit the spring with more speed. Holding Run stops generating taps as soon as you leave the run-up. Kick with **BUCK** for speed or **BITE** for lift all the way to the spring. Both are optional. Neither uses a wingbeat.
2. **Pick up passengers.** Use the right control in flight to reserve the next passenger. Stay airborne until they arrive. Trick with a rider in sight for a star and extra speed. Hit the same button again to speed up and wind another turn. The left button flaps, honks or spits a screaming gob of snot. Save a flap for the descent, or spend it mid-roll for a different trick. Once a roll counts, even a last-second wipeout can’t erase it.
3. **Play the landing.** Bounce as the wreck comes down. Every charged bounce pays the perfect grade. Use the right control to fire your power for distance. Saving fuel grows the payout. Bounces six and ten fire their own jets. Leftover fuel goes straight into the final stomp, with every point intact. Between charges, left punches the detached jaw and right farts out a tiny demon. Headshots count double toward the state of Buttercup's face. The eye goes, the skull shows through, then the brain joins in. Give up the fight once the wreck stalls and the shoe drops on its own. Nothing left but jam.
4. **Read the result.** A metre earns ten points. Style and havoc add to that total. Only the furthest position of the controlled body counts for distance. Debris cannot steal the record. The result separates flight from distance earned after landing. On Tour, the last box shows the points earned in this event and the running total. A failed event adds zero. Open the judges’ breakdown to see which moves scored.
5. **Bribe the geese.** Madame Vertigo loves spins and passengers. Lord McWhiff sniffs out left taps in flight and farts on the ground. Dr. Headbutt wants bounces, punches and changes of hand after impact. A fresh punch or fart counts even while the last one is still going. After sixteen farts McWhiff pays by the pair. Each mark out of ten pays 50 style per point when the boot drops. No grade, rhythm or clean landing is required to progress.

## What to play

Only distance and Pause stay at the top during a flight or wreck. Pause in flight to check style, passengers and equipped moves. During a bounce, check speed and bounce count. Quick play also shows your running score here. Resume drops you back into the same pose.

- **Quick play** deals a world, one power and three perks with a working combination. Worlds and powers rotate without replacement. The local draw history only advances after a successful launch. At results, **Again** keeps the world and gear, while **Quick play** deals a new set.
- **Free play** lets you choose a scene, one of 12 powers and up to three of 45 useful standalone perks. **Levels** starts a simple attempt with a spring. Standalone play leaves a tour checkpoint intact.
- **Classic Tour** takes nine events across three worlds. **Grand Tour** takes 18 across six. Each act offers three pairs of destinations, giving 27 pair combinations across a tour. On a fresh personal act, tap a pair to preview both venues and pick a course. A retry keeps the pair. Grand books the other venue for the next leg. Every third event ends with a boss. Later bosses need a crew delivery to break the last shield. The briefing gives the current task. Each venue has a three-part grudge. The next line plays on the track even when you jump straight in from a pit stop.
- **Who’s in the boot?** Clear a Tour boss to shake a clue out of the shoe. Crash into the boss for the first hit. In Act II, bounce to fire a rider. In Act III, catch a rider in the air and bounce twice. Buttercup aims both shots. An empty seat gets a volunteer. Follow the evidence through all three acts. Grand has six clues. No clean landing required.
- **Daily Disaster** fixes the nine-event route, seed and cast schedule for the UTC date. Resume it after midnight to finish the original day. Share a challenge to give someone else the same conditions. Records live on the device.
- **Stamp book** is in the Scrapbook and on the results screen. Each of the 18 worlds has a flight task, a crash task and a boss stamp for doing both on a boss clear. Standalone attempts can earn the first two together. Tours award the task for that event on a clear. On events with a move objective, clear it and pause during the wreck to see a stamp hint or your score so far. Each earned stamp comes with an illustrated letter. Earn three stamps for Head of State, then collect three, six and twelve different boss stamps for the other hats.

Each launch unlocks one new card until your collection is full. Catch, bounce or send a rider for a second. Your first missed jump awards Lucky last hoof if still locked. See the names on the scorecard and check **Upgrades** for what comes next. New personal tours draw from your collection. Saved tours keep their original pool.

A tour loadout holds four passive perks and one active power. Choose a free upgrade at the pit stop to keep moving, keep your kit when offered, or open **Shop & reroll** first to stay and spend salvage. A full loadout prompts for a replacement and previews which combinations change. With four perks equipped, **KEEP KIT** on the scorecard skips the free pick and takes you straight on. **NEXT** keeps the free choice and shop open. There are 48 passive perks, 12 powers and 24 equipment pairs. The three economy and insurance perks only matter in a tour.

Missing a tour objective costs insurance. A Grand Tour boss win refunds one policy up to the cap unless the challenge forbids it. Completed tours keep separate records by length, rule set and course version. A new personal tour asks before retiring an earned checkpoint. Earlier records keep their original brackets. Quick Play keeps old course scores in Scrapbook and compares only points earned under the same rules. Lifetime distance survives a course change. A retired daily course can continue as a tour without submitting a new daily score.

**Pony & hats** has four ponies and eleven headwear choices. Scrapbook also stores personal records, 72 discoverable disasters, landing awards, gear and the five most recent incidents. **Replay** uses the original outfit and poses. **Share** makes a scorecard or a full incident or 8, 10 or 12-second clip in portrait or landscape. Video uses MP4 when supported and WebM otherwise. Nothing is uploaded automatically.

## Production

```sh
pnpm build
pnpm preview
pnpm exec portless get preview.hoofnyeet
```

Serve `dist/` at the site root over HTTPS. The static build needs no account, backend, AI service or Portless installation on the host.

- Enable [Brotli or gzip](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Compression) for HTML, CSS, JavaScript, JSON and WebAssembly. Use the matching `Content-Encoding` and `Vary: Accept-Encoding`. WebP, AVIF, MP3 and WOFF2 are already compressed.
- Serve both physics binaries as [application/wasm](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static). The browser selects one after a feature probe. The build verifies the pinned Rapier input and both Binaryen outputs. Production omits full-world serialization because replays use recorded poses. Development keeps the full API. Restore the two exports and their wrapper methods in `scripts/vite/rapier-*` before using Rapier snapshots in the game.
- Serve `index.html` with `Cache-Control: no-cache`. Keep old hashed assets for open tabs and cache hashed files under `/assets/` and `/arcade/props-<hash>.webp` as immutable. Keep query strings in cache keys for revisioned artwork and sound. Give stable URLs short lifetimes and validators such as `ETag`.

The JavaScript targets Chrome and Edge 80, Firefox 78, Safari 14 and iOS 14. Play requires WebAssembly and WebGL. WebGL 1 has its own compatibility checks. The build targets are distinct from the versions exercised by Playwright. Phone profiles emulate mobile browsers. They cannot establish physical-device battery life or guarantee a frame rate on old hardware.

## Engine

- `app/` owns the React screens, two inputs, accessible dialogs and results. The title can run without PixiJS, Rapier, a WebGL context or the media encoders. A course starts the engine imports, image work and audio preparation together. The first-run practice screen stays usable while those finish.
- `lib/game/session/` handles launch, focus, input release, saves, fixed steps, recording and pause. A lost graphics context freezes the attempt. Restoring the picture leaves the game paused until resumed. Failed preparation can be retried without spending an attempt.
- `lib/game/game-state.ts`, `simulation.ts`, `airborne.ts` and `routine.ts` implement trampoline contact, 120 Hz movement, seven skating tricks and the style ledger. `crew/` handles guest timing and the airborne cast. `catalogue/` owns equipment, tasks, route rules, score receipts and stable save IDs.
- `lib/game/crash/` runs Rapier 2D joints, collisions, possession, crew deliveries and the shoe. The comedy director chooses from 100 routines. Arrivals, contacts and follow-ups have independent clocks. A fire engine has to drive to its victim. The final piano waits for the skid. Up to 80 physics pieces share the stage.
- `lib/game/renderer/`, `art/`, `weather/` and `effects/` draw the PixiJS 8 layers, posed actors and local shader effects. A single compact sheet covers 132 comedy roles before full-resolution replacements arrive. Bounded pools and adaptive effects protect the frame rate. Rendering a still screen needs no continuous game loop. The patch in `patches/pixi.js@8.16.0.patch` releases per-renderer texture listeners and shared filter bindings. When upgrading Pixi, check the listener and context recovery tests before retiring or rebasing it.
- `lib/game/audio/` supplies local samples, synthesized foley and a bounded mix. Production bundles the 63 effects every course needs into six downloads. The mixer fades outgoing voices, including interruptions. Individual takes and drum hits fade to silence before mixing. Muting both buses drains the output before the device sleeps. A stalled incidental voice or late costume can fall back while the show goes on. Other worlds and the stamp sheets load on demand.
- `lib/game/playback/` and `sharing/` reuse recorded transforms, timing, events and receipts. Hit freezes survive playback. Replay cannot award unlocks. Seeded choices reproduce the programme, while floating-point collisions may vary across engines. Existing recordings retain the rules and presentation their data supports.

## Artwork and sound

See [asset provenance](docs/asset-provenance.md) for credits and generation records. The runtime bank contains 10 music tracks and 73 effects and stings. The game combines these with local synthesis. Source paintings, prompts and mixer inputs stay outside the production build.

- `node scripts/prepare-arcade.mjs` builds the title art, cast sheets, postcards and supporting images from `assets/source-art/arcade/`.
- `node scripts/measure-art.mjs` refreshes Rapier outlines after a silhouette changes. `pnpm optimize:images` packs the original game sprites from `assets/source-art/masters/`.
- `uv run scripts/prepare-fonts.py` rebuilds the WOFF2 files and checks the outlines, spacing and shaping against the original fonts.
- `node scripts/audio/print.mjs` and `node scripts/audio/envelopes.mjs` rebuild the foley mixes and voice animation data with FFmpeg. The original extraction tools can also use `HOOF_ASSET_DIR` for the separate source collection.

## Verification

```sh
pnpm typecheck
pnpm lint
pnpm lint:rules
pnpm test
pnpm exec playwright install chromium firefox webkit
pnpm test:browser
pnpm build
```

Run browser tests with the dev server open. `HOOF_BASE_URL` overrides Portless discovery. The fixtures mute actual speakers while keeping recording tracks available. The development-only `window.__hoof` interface is absent from production. Tests cover mouse, keyboard and touch, mobile layouts, tours, WebGL fallback and restoration, replay and video export. Local reports and screenshots go to `output/playwright/`. On a Mac connected to power, `caffeinate -is pnpm test:browser` prevents sleep for the run.

With the production preview open, set `HOOF_PREVIEW_URL` to override discovery if needed.

```sh
node scripts/profile-home.mjs
node scripts/production-check.mjs
HOOF_MOBILE=1 HOOF_WIDTH=390 HOOF_HEIGHT=844 node scripts/production-check.mjs
```

The title profile takes three fresh runs per viewport with 4× CPU throttling. It reports readiness, main-thread time, idle WebGL work, bytes and the first practice interaction. The round check uses public buttons, verifies engine and media requests, and records individual long frames, page visibility, GPU identity and the results. Byte counts use response lengths from the local preview. They include the uncompressed scripts and binary payloads it serves.

For the renderer trace, use the development server. The other two checks run in Node without a server.

```sh
HOOF_PROFILE_ARCADE=1 HOOF_ADAPTIVE=1 HOOF_PROFILE_FIRE=1 node scripts/profile-renderer.mjs
HOOF_PROFILE_ARCADE=1 node --import tsx scripts/profile-crash.mjs
node --import tsx scripts/play-balance.mjs starter standard 127
```

The renderer trace replays one fixed incident at native animation cadence. `HOOF_PROFILE_WORLD` selects a course, `HOOF_CPU_RATE` slows the CPU and `HOOF_HEADED=1` opens a visible browser. The physics check measures fixed steps, snapshot cost and recording size across worlds. The balance run compares the same 18 Grand Tour events using multiple input strategies and display rates. Add `--rows` to see individual outcomes.
