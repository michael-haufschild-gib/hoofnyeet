# Asset provenance and use

The game serves local art, fonts and sound. Checked-in derivatives support play and `pnpm build` without provider access. The commands below rebuild derivatives from retained files.

## Original paintings

The original game commissioned the pony, countryside, six initial settings, dark slapstick atlas, equipment and crash props with OpenAI’s built-in image generator. The September 2026 receipts point to a separate archive at `../hoof-and-yeet-assets/art/` for early originals, including `materials-atlas.png` and its nine-object map `materials-crops.json`. [Expansion prompts](../assets/source-art/expansion-prompts.json), the [carnage manifest](../public/art/carnage/manifest.json) and [wardrobe manifest](../public/art/costumes/manifest.json) preserve the later individual illustrations and their source records.

The September additions include the sausage pony, bouquet, discarded hide, heart, brain, spectator props, turnstile, droplet, splat, gold tooth and mushroom cloud. The [three hats](../assets/source-art/costumes.json) and [three encore machines](../assets/source-art/encores.json) have separate receipts. Working masters live in `assets/source-art/masters/`. Texture size can change independently of the contact geometry in [art metrics](../lib/game/art-metrics.json).

Later production used the OpenAI Images API with credentials from the authoring machine’s ignored `.env`. The references include this game’s pony, expressions, crew and course sheets. The prompt files identify models and settings where recorded, including `gpt-image-2` edits. Keys stay out of the browser and the build.

| Source under `assets/source-art/`                                                                               | What ships                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Arcade prompt catalogue](../assets/source-art/arcade/prompts.json)                                             | 119 named PNG sources. Nine adjacent text prompts cover the fourth circuit’s six kits and three paired boss paintings. The remaining reaction sheet comes from the sibling project below.                                                                                       |
| [Marquee](../assets/source-art/marquee/prompts.json)                                                            | Separate pony, eyelid and lettering pieces, four result costumes and the practice egg. The title combines new parts with glints and details from the earlier paintings.                                                                                                         |
| [Controls](../assets/source-art/controls/) and [Spine cutouts](../assets/source-art/spine/)                     | Painted button caps, passengers, eyelids and surrender poses. The game draws live labels separately. The menu combines the spring and running hoof from `performers.png` with the star from `pads.png`.                                                                         |
| [Stunts](../assets/source-art/special/)                                                                         | One prop sheet per venue, air and ground encores, retakes and five Gentle replacement sheets. Text files alongside the images preserve the prompts.                                                                                                                             |
| [Footwear](../assets/source-art/footwear/prompts.json) and [offcuts](../assets/source-art/offcuts/prompts.json) | Shoes and loose props for 24 local stomps and five rare guests, hand gestures, the flattened pony and 24 hinged souvenirs. The packer measures the heel, ball and toe against the alpha silhouette.                                                                             |
| [Wipeouts](../assets/source-art/wipeouts/)                                                                      | Fifteen nine-cell paintings, [flattened poses](../assets/source-art/wipeouts/pressed/), [late reactions](../assets/source-art/wipeouts/retorts/) and [impact bursts](../assets/source-art/wipeouts/kicks/). One 504 × 968 sheet per injury. The skull is the sixteenth outcome. |

Twelve paired boss paintings yield one three-pose strip per world. The [postage packer](../scripts/art/postage.mjs) cuts the first 54 stamps from nine sheets and the final 18 from new course and boss paintings. The [original](../scripts/art/trackside.mjs) and [touring](../scripts/art/tour-rails.mjs) rails use hand-authored vector paths. Small portraits, gutters, matte removal and atlas placement come from the [art scripts](../scripts/art/). Buttercup’s 30 facial expressions and eyelids share an atlas. A small Eggatha cut in the menu sheet defers loading the [full crew](../assets/source-art/arcade/crew.png). The [blood spray](../assets/source-art/arcade/kit-pulp.png), [launch](../assets/source-art/arcade/kit-dental.png), [judges](../assets/source-art/arcade/kit-jury.png) and [heckler](../assets/source-art/arcade/kit-heckle.png) used OpenAI edits with references from this game.

## Material from Hoof & Yeet 2

The sibling checkout `../hoofnyeet2` supplied material from Hind Legs of Fury. Normal builds use the transferred files in this repository.

- The six [reaction heads](../assets/source-art/arcade/reactions.png) came from the sibling’s `../hoofnyeet2/assets/source-art/arcade/cast/reactions.png` and `../hoofnyeet2/scripts/art/cast-cells.mjs` at `b97a157`. [Reaction timing](../lib/game/crew/reactions.ts) gives injuries priority.
- The [cast map](../assets/source-art/fury/cast.json) identifies the 24 roadside performers and their sheets. The [importer](../scripts/art/rivals/import.mjs) converts the sibling’s `../hoofnyeet2/games/fury/src/rigs/` joints, curves, slot changes and draw order into Spine 4.2 JSON, adds release and impact sockets, and copies the sheets from `../hoofnyeet2/public/arcade/acts/`. The game stages the return shot locally.
- The six [fourth-circuit backgrounds](../assets/source-art/fury/places/) are copies from the sibling’s `../hoofnyeet2/public/arcade/places/`. Files `place-16.webp`, `place-17.webp`, `place-18.webp`, `place-22.webp`, `place-23.webp` and `place-24.webp` correspond to morgue, nebula, flume, aviary, crypt and noon respectively. The cast importer handles the actors separately.
- The [sound transfer](../scripts/audio/roadshow.mjs) copies 24 rival calls and six boss effects, including the ElevenLabs originals, prompts and checked mono mixes.

These optional refresh commands require the sibling checkout and replace the local cast or recording transfers.

```sh
pnpm exec tsx scripts/art/rivals/import.mjs ../hoofnyeet2
pnpm exec tsx scripts/audio/roadshow.mjs ../hoofnyeet2
```

## Rigging and animation

Bone hierarchies, mesh weights, prop pivots, keyframes, hit timing, camera cues and physics responses are authored in the game or converted from the credited rigs. [Buttercup’s Spine 4.2 skeleton](../lib/game/art/spine/buttercup.json) has 15 bones and 24 motions. The flyby, stampede, paw taunt, Buck and Bite adapt Fury poses to Buttercup’s pivots. The rig also carries the four-beat gallop, vault, flap, honk, spit and seven named power gestures. The [gait controller](../lib/game/art/spine/gait.ts) samples the [timelines](../lib/game/art/spine/timelines.ts) by jump progress for the vault and rotation for the roll. The game applies hats, coats, facial expressions and collision reactions.

[Stage choreography](../scripts/art/special/) generates 26 rig files with 78 performances. Each venue owns a spring, air and ground move. Three travelling air moves and three ground moves round out the roster. The same `hit` and `kick` marks guide animation and sound. [Injury tracks](../scripts/art/wipeouts/) follow four damage stages. The first eligible press on each outside control after the reveal can play its own short follow-up. All 30 performances use the same collision clock as the wreck. Each alternate ending drives the [flattened pony](../lib/game/effects/viscera/press-rig.ts) and [both impact jets](../lib/game/effects/viscera/shoes/splash-rig.ts) with its own timing. The jets and the two largest flying pieces match the injury. They use the existing pressure wave and debris budget. The [shoe rigs](../lib/game/effects/viscera/foot-rig.ts) and [souvenir rigs](../lib/game/effects/viscera/offcut-rig.ts) assemble local attachments from shared definitions.

The official `@esotericsoftware/spine-core` 4.2 reader is a development dependency. It compiles the title pony, wordmark, practice chicken and results into browser animation tracks offline. Gameplay uses an independent [pose sampler](../lib/game/art/spine/skeleton.ts), [region renderer](../lib/game/art/spine/regions.ts) and [weighted meshes](../lib/game/art/spine/skin.ts) on PixiJS. The [import tests](../tests/spine-import.test.ts) compare joints and vertices against the official reader, including reverse seeks. The browser ships no Spine library.

Run `pnpm export:spine` to rebuild the Spine 4.2 JSON files and their PNG attachments under `output/spine/`. Each skeleton uses its adjacent `images/` folder. The export leaves the game's artwork and browser animation tracks unchanged.

## Reused Slot effects

The owner authorized reuse from `monetisation/projects/slot/packages/pixi-runtime/src` on September 7, 2026. No remote Slot sprite frames are bundled. The source and local adaptations are listed below.

| Slot source                                                                                                                           | Local adaptation                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shaders/symbol/impact/kapowBurstFilter.ts`, `shaders/core/filterVertex.ts`, `particles/presets.ts` and `particles/presetsAmbient.ts` | [Comic burst](../lib/game/effects/comic-burst.ts), [impact particles](../lib/game/effects/impact-effects.ts) and [contact refraction](../lib/game/effects/impact-lens.ts)                 |
| `featurePortalVortexFilter` and `shaders/anticipation/fireShaderFilter.ts`                                                            | [Black-hole and ghost spirals](../lib/game/effects/shaders/portal-vortex.ts), [rocket flame](../lib/game/effects/shaders/flame-mesh.ts) and [ignition](../lib/game/effects/combustion.ts) |
| `shaders/anticipation/nebulaStarfallVeilFilter.ts` and `shaders/target/celebration/spotlightSweepFilter.ts`                           | [World atmosphere](../lib/game/effects/shaders/world-atmosphere.ts)                                                                                                                       |

## ElevenLabs and the local score

The [audio manifest](../public/audio/manifest.json) records 257 MP3s, comprising ten music tracks, 244 effects and three stings. Use `filename` under `public/audio/` to locate a bundled copy. Older `path` fields can point to the original production archive in `../hoof-and-yeet-assets/audio/`. The manifest’s September date belongs to the first session. Later entries have their own receipts, mix recipes and model details where available.

Original sessions used ElevenLabs Music and sound effects, including the 16 escalation cues, nuclear blast and [four combination effects](../assets/audio/polish-20260910.json). Later sessions include ElevenLabs CLI and Sound Effects takes using `eleven_text_to_sound_v2`. The streetlight’s French line, `lovelight`, is an ElevenLabs `eleven_v3` speech take. Some earlier MCP receipts omit the model. September’s escalation receipts refer to `../hoof-and-yeet-assets/audio/escalation-receipts.json`.

- [Pit](../assets/audio/pit/) and [mobile](../assets/audio/mobile/) contain source takes, the [custard boot receipt](../assets/audio/pit/custard-boot.json), [freestyle session](../assets/audio/pit/freestyle.json) and [overdub records](../assets/audio/mobile/recordings.json). One take can contribute to several mixes.
- [Footsteps](../assets/audio/footsteps/recordings.json) supply 16 sources for nine attacks and responses. [Stunts](../assets/audio/special/recordings.json) and [wipeouts](../assets/audio/wipeouts/recordings.json) supply 78 and 15 original takes. Each move gets its own mix timed to the impact and follow-through in the rig. The live mix dips the wind under a stunt and restores it as the recording ends. Each injury’s fourth stage gets a double accent. Thirty more [ElevenLabs recordings](../assets/audio/retorts/recordings.json) accompany the outside buttons after the reveal. Each prop has a second accent [timed to a keyed pose](../scripts/audio/retorts.mjs).
- Six [percussion](../assets/audio/percussion/recordings.json) and six [soloist](../assets/audio/soloists/recordings.json) recordings become compact instrument samples. Hand-written arrangements, pitch changes, synthesized voices, filtering and the live Web Audio mix determine the performance. The quartet’s mouth curves come from the released audio and can play on mute.
- Production cuts nine verified songs at MP3 packet boundaries using the [loop grid](../scripts/vite/song-prints.ts). Carnival uses its complete recording. A changed master plays in full until reviewed. [Sound banks](../scripts/vite/sound-banks.ts) concatenate complete effects without re-encoding. The build produces six shared banks, 25 stunt banks and 15 injury banks. On a cold Quick Play launch, two of the six shared banks can wait until the first playable frame. The decoder reserves all 16 late effects together. The piano, saucer and baler load up front because a missed jump can reach them early. Only the selected injury loads its bank of three cues. Gentle skips it. A cold v11 course can request two stunt banks, one for its three local cues and one reusable bank of six encores. [The loader](../lib/game/audio/recordings.ts) falls back to individual files for partial caches and failed banks.

The September 7, 2026 review covered the [music terms](https://elevenlabs.io/eleven-music-model-specific-terms), [sound effects documentation](https://elevenlabs.io/docs/overview/capabilities/sound-effects), [use policy](https://elevenlabs.io/use-policy) and [publication guidance](https://help.elevenlabs.io/hc/en-us/articles/13313564601361-Can-I-publish-the-content-I-generate-on-the-platform). The stated use was a free, unmonetized browser game with integrated audiovisual gameplay clips. It excludes standalone sample distribution, resale, streaming catalogues and music identification submissions. The review could not verify account-specific entitlements. Recheck the applicable agreement before monetization, separate licensing or release on additional platforms.

## Rebuilding from retained sources

Run the relevant recipes from the repository root after `pnpm install --frozen-lockfile`. Image work uses Sharp. The original extraction scripts `scripts/prepare-sprites.mjs` and `scripts/prepare-headwear.mjs` accept `HOOF_ASSET_DIR` for the separate source archive. The historical `scripts/prepare-encores.mjs` and `scripts/prepare-polish-audio.mjs` refer to that sibling archive directly. The polish audio script expects FFmpeg and ffprobe under `/opt/homebrew/bin/`.

```sh
pnpm optimize:images
node scripts/art/course-sheets.mjs
node --import tsx scripts/prepare-arcade.mjs
node --import tsx scripts/measure-art.mjs
```

The first two commands optimize original sprites and pack 61 prop frames and eight small strokes into two sheets. The original memo, straw, syrup and magnet paths are rasterized at build time. The [drop dimensions](../lib/game/effects/syrup.json) fix the same contact point for all three syrup shapes. Each has a 4:4:4 AVIF and a WebP fallback built from the same masters. The sheet name follows the WebP digest and the AVIF has its own production revision. The arcade pass rebuilds the sheets, title and practice tracks, stamps, stage rigs, shoes and wipeouts. Refresh contact metrics after silhouette changes. For editor inspection, `pnpm exec tsx scripts/art/spine/export.mjs` writes JSON and PNG attachments to `output/spine/`. Use scale 1 for [Spine Import Data](https://esotericsoftware.com/spine-import). The arcade pass writes the separate marquee and results exports. To isolate a wipeout change, run `node scripts/art/wipeouts/pack.mjs` then `node scripts/art/wipeouts/stage.mjs` before the editor export.

`uv run scripts/prepare-fonts.py` uses Python 3.10 or newer with pinned FontTools and Brotli. It checks outlines, metrics and shaping data against the TrueType masters in `assets/source-fonts/`. Vite embeds [Lilita One](../public/fonts/lilitaone-OFL.txt) from `assets/lettering/`. [Nunito](../public/fonts/nunito-OFL.txt) loads from `public/fonts/`. Both ship under the SIL Open Font License.

Current audio recipes use FFmpeg with libmp3lame. `FFMPEG` overrides the executable. Run the recipes serially because several update the same manifest. Rebuild stunts after changing animation marks or footwear. The footsteps pass writes `prints.json` and the stunt pass incorporates it into the manifest.

```sh
node scripts/audio/print.mjs
node scripts/audio/footsteps.mjs
node scripts/audio/special.mjs
node scripts/audio/wipeouts.mjs
node scripts/audio/orchestra.mjs
node scripts/audio/envelopes.mjs
```

`print.mjs` also accepts `--mobile` or `--freestyle` and an optional audition directory. It rebuilds the pit and mobile mixes. Original songs and archived recordings with their own recipes stay intact. Check the decoded tails when replacing `rebound` or `splat`. [Cue bounds](../lib/game/catalogue/audio-assets.ts) and [edge fades](../lib/game/audio/envelope.ts) trim the matched originals at 720 and 880 ms. Replacements receive the standard fades.
