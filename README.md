# Hoof & Yeet · Extremely Unstable

A three-button browser game about a horse, a trampoline and the circumstances behind a very large shoe. Run, launch and keep the wreck moving. Expect cartoon blood, detachable organs and occasional close harmony.

## Local play

Use Node.js 24 or newer and pnpm 10. The repository pins pnpm in `package.json`. The checked-in assets are ready to play. Local play and production builds need no generation keys.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by [Vercel Portless](https://github.com/vercel-labs/portless). Run `pnpm exec portless get hoofnyeet` to look it up again. Portless uses the local proxy configuration and may request certificate trust on first use. Its optional LAN mode lets a phone on the same network join. Records, settings and incidents belong to the browser origin, including port and scheme.

## Controls

| Pad    | Keyboard | Mouse on field  | Run-up | Leap | Flight             | Landing         |
| ------ | -------- | --------------- | ------ | ---- | ------------------ | --------------- |
| Left   | ← or A   | Left click      | Jump   | Buck | Flap, honk or spit | Bounce or punch |
| Middle | ↑ or W   | Click the wheel | Yeet   | Yeet | Stunt              | Splat           |
| Right  | → or D   | Right click     | Run    | Bite | Air trick          | Power or fart   |

Use the three pads on touchscreens. The practice chicken takes the same inputs while the first course loads. Try the middle pad for an egg. Pause with Escape, the pause button or P when unassigned.

**Settings → Controls & sound** lets you select a pad and press a physical key or pick one on screen. Choose letters, numbers, arrows or Space. The editor previews conflicts, supports swaps and offers Undo, defaults and two one-handed layouts, `J I L` and `1 2 3`. Each default arrow also accepts its letter until remapped. The prompt follows the last key family. Gentle mode and Reduced motion are independent.

1. **Hit the trampoline.** Tour and Daily wait for the first move. Tap or hold Run on the right. Press Jump or Yeet when the lane turns green. Aim the pin under the saddle at the gold star. Speed and accuracy both increase your launch. Jump too soon and you land in the dirt. Wait too long and you hit the post. Holding Run stops repeating at takeoff. Buck for speed or Bite for lift on the way to the spring.
2. **Add a trick.** Yeet can start the jump or add a trick to one already in progress. The trick fires at spring release. Stunt in flight and Splat during the moving wreck. No charge is required. Each phase starts with its venue's own act. Repeat in flight or on landing to cycle through three more acts for that phase. Further taps on the same body redirect the impulse. The outer controls steer the moves. You can still play the whole game with those two buttons alone.
3. **Pick up passengers.** Air trick reserves the next rider. Stay aloft until they arrive. A rider adds bounce fuel. Flap mid-roll to change the trick, or save a flap for the descent.
4. **Play the landing.** Every charged bounce pays the perfect grade. Fire the right-hand power for distance or build up fuel. Bounces six and ten fire their own jets. Leftover fuel counts at the stomp. Between charges, left punches the jaw and right releases a tiny demon. Impacts and punches advance the injury through one of 15 alternate wipeouts or the original skull sequence. After the reveal, try each outside button. The tiny driver can get an airbag in the face or hit the ejector seat.
5. **Bribe the geese.** Madame Vertigo likes spins and passengers, Lord McWhiff likes midair left taps and ground farts, and Dr. Headbutt likes bounces, punches and changes of hand. Each point on a judge’s paddle pays 50 style. The score adds ten points per metre to style and havoc. Distance follows the furthest position of the controlled body. A failed Tour event contributes zero.

## What to play

- **Quick play** deals one world, one power and three perks with a working combination. Worlds and powers rotate independently after a successful launch. **Again** keeps the deal. **Quick play** draws another.
- **Free play** offers 24 venues, 12 powers and up to three of 45 standalone perks. **Levels** starts a simple spring attempt. Both leave a Tour checkpoint intact.
- **Classic Tour** spans nine events across three worlds. **Grand Tour** spans 18 across six. Four destination pairs per act give 64 pair combinations. Preview a pair and choose a first stop on a personal tour. Grand visits the other venue next. Retries keep the pair. Every third event ends with a boss.
- **Daily Disaster** fixes a nine-event route, seed and cast schedule for the UTC date. Resume after midnight to finish the original day. A challenge link carries the course conditions. Records stay on the device.
- **Scrapbook** holds 96 disasters, records, landing awards and the five latest incidents. Each venue has a flight stamp, a crash stamp and a boss stamp for doing both on a boss clear. That makes 72 illustrated letters. **Pony & hats** offers four ponies and eleven headwear choices. Earn Head of State with three stamps and unlock three more hats at three, six and twelve different boss stamps.

Clear bosses to uncover who’s operating the boot. Crash into the boss for the first hit. In Act II, bounce to fire a rider. In Act III, catch a rider and bounce twice. Buttercup aims the shots. Each world also has a roadside heckler and its own stomp. Once the local shoe has landed, an eligible repeat visit has a one-in-eight chance to book one of five rare guest shoes. Bosses, clue events and the turn after a guest keep the local shoe. A late guest image leaves the home shoe in place.

A launch unlocks one card until the collection is full. A crowd badge earns a second. Your first missed jump unlocks Lucky last hoof if still locked.

A Tour loadout holds four passive perks and one power. There are 48 perks, 12 powers and 24 equipment pairs. New personal tours draw from the unlocked collection. Saved tours keep their pool. Pick a free upgrade, spend salvage in **Shop & reroll**, or choose **KEEP KIT** when offered. Missing an objective costs insurance. A Grand Tour boss win refunds one policy up to the cap unless the challenge forbids it.

**Replay** uses the original poses and outfit. **Share** offers a scorecard, the full incident or an 8, 10 or 12-second cut in portrait or landscape. Video uses MP4 where supported and WebM otherwise. Nothing uploads automatically.

## Compatibility and saves

- [Storage](lib/game/storage.ts) writes `hoof-and-yeet:v2` and reads the retired v1 key as a fallback. Missing shoe history starts with local debuts. A failed launch or replay cannot consume one.
- [Binding revision 3](lib/game/session/bindings.ts) migrates the old default pair first and preserves deliberate revision 2 choices, including Up and Space. The middle pad takes the first free valid key among its saved assignment, Up, W and Space. Explicit assignments win over letter aliases.
- [Content version 11](lib/game/content.ts) adds the fourth circuit and the middle control. Versions 7–10 remain playable from checkpoints and invitations with two controls. Scores keep their course brackets. Lifetime distance carries forward. Recordings preserve the choices and timing available in their original data.

## Engine and performance

- `app/` renders the title, practice, dialogs and scorecard. The poster and animated lettering use responsive AVIF or WebP sheets and precompiled browser animation tracks. Starting a course overlaps PixiJS, physics, pictures and audio. The title needs no WebGL context.
- `lib/game/session/` handles focus, held inputs, saves and recording. Simulation and Rapier 2D run at 120 Hz. The [frame loop](lib/game/session/frame-loop.ts) batches idle ticks at the starting line, skips unnecessary intermediate crash snapshots and reuses still pictures. Inputs use their own timestamps. Graphics loss freezes the attempt. Recovery leaves play paused.
- `lib/game/crash/` handles contacts, crew deliveries and the stomp. Up to 80 physics pieces share the stage. `lib/game/special/` selects 78 middle-button routines across 24 venues and six shared encores. The recording keeps the chosen move, direction and trigger time.
- `lib/game/art/spine/` samples Spine 4.2 skeletons and weighted meshes for PixiJS 8. The official Spine reader is a development dependency for offline compilation and tests. [Stage layers](lib/game/effects/act-layer.ts) detach idle casts and reuse the same actors on seek. A 132-cell preview covers the comedy cast while 22 larger sheets stream in. Adaptive budgets control effects density. The [Pixi patch](patches/pixi.js@8.16.0.patch) releases texture listeners and shared filter bindings. Check context recovery and lifetime tests when upgrading.
- `lib/game/audio/` mixes bundled recordings, hand-scored parts and local synthesis. Six shared banks carry 66 cues. Quick Play can defer two banks with 16 late effects to the first unpaused frame. Slow connections load all six before launch. Two optional stunt banks cover the six shared encores and the selected venue’s three moves. They load outside the launch gate. Individual MP3s support partial retries and replay.
- `lib/game/playback/` and `lib/game/sharing/` replay recorded poses, hit freezes, audio and score receipts. Replays cannot award unlocks. Floating-point collisions may vary between engines.

See [asset provenance and rebuild recipes](docs/asset-provenance.md) for the OpenAI paintings, ElevenLabs masters, sibling project transfers, hand-authored animation and editor exports.

## Production

```sh
pnpm build
pnpm preview
pnpm exec portless get preview.hoofnyeet
```

Serve `dist/` at the site root over HTTPS. The static site needs no backend or Portless on the host.

- [Precompression](scripts/vite/precompressed.ts) keeps the originals and adds `.br` and `.gz` siblings for hashed JS, CSS, WebAssembly and effect banks (`effects-*.bin`, `application/octet-stream`) of at least 4 KiB when both encodings save space. Preview negotiates them. Configure the production host to honor `Accept-Encoding`, return the matching `Content-Encoding` and `Vary: Accept-Encoding`, and keep the original MIME type. Allow uncompressed fallback.
- Serve both physics binaries as `application/wasm`. The browser selects one after a feature probe. The build checks the pinned Rapier input and both Binaryen outputs. Production omits full-world serialization. Development keeps the full API.
- Serve `index.html` with `Cache-Control: no-cache`. Keep old hashed assets available for open tabs and cache hashed files under `/assets/` and `/arcade/props-<hash>.webp` as immutable. Include query strings in cache keys for revisioned media. Give stable URLs short lifetimes and validators.

JavaScript targets Chrome and Edge 80, Firefox 78, Safari 14 and iOS 14. Play requires WebAssembly and WebGL. The targets describe compilation. Playwright phone profiles emulate browsers and cannot establish battery life or sustained frame rates on physical devices.

## Verification

`pnpm verify` runs the repository checks, unit tests and build. Run browser tests separately with the dev server open. `HOOF_BASE_URL` overrides Portless discovery.

```sh
pnpm verify
pnpm exec playwright install chromium firefox webkit
pnpm test:browser
```

Browser tests cover keyboard, mouse, touch, tours, context recovery, replay and export. The development hook `window.__hoof` is absent from production. Reports and screenshots go to `output/playwright/`.

With the production preview open, `HOOF_PREVIEW_URL` can override discovery. The home profile defaults to three fresh visits per viewport at 4× CPU throttling. The round check drives public controls and reports frame timing, requests and GPU identity. Both distinguish transferred bytes from decoded response sizes.

```sh
node scripts/profile-home.mjs
node scripts/production-check.mjs
HOOF_MOBILE=1 HOOF_WIDTH=390 HOOF_HEIGHT=844 node scripts/production-check.mjs
```

The renderer trace uses the development server. `HOOF_PROFILE_WORLD` selects a course, `HOOF_CPU_RATE` slows the CPU and `HOOF_HEADED=1` shows the browser. The physics and balance probes run in Node. Add `--rows` to the balance run for individual outcomes.

```sh
HOOF_PROFILE_ARCADE=1 HOOF_ADAPTIVE=1 HOOF_PROFILE_FIRE=1 node scripts/profile-renderer.mjs
HOOF_PROFILE_ARCADE=1 node --import tsx scripts/profile-crash.mjs
node --import tsx scripts/play-balance.mjs starter standard 127
```
