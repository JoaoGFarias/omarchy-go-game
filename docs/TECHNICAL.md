# How it is built

`npm run build` puts the parts named in `src/page.html` together into one `index.html`, without `import` lines and the word `export`. `'@file name'` in the source is replaced by that file as base64, which is how the network gets in. The page loads three.js from the folder above. All names share one scope, and the build fails if two parts use the same one.

## The parts

| File | What it does |
| --- | --- |
| `src/rules.js` | The rules, scoring, the random game player with its tree search, saved games |
| `src/net.js` | The network player: what the network is shown (ladders too), the search, unpacking |
| `src/net.rs` | The network's arithmetic, built to WebAssembly |
| `src/net.wasm` | The built program |
| `src/net.bin` | The network's packed numbers |
| `src/table.js` | The table and candles in 3D, the computer's thread, scene steps, the title, giving up, the end of a game |
| `src/game.js` | The board and stones in 3D, input, turns, counting, hints and the panels |
| `src/words.js` | All texts of this game |
| `src/page.html` | The page and its styles |

`rules.js` and `net.js` draw nothing and are tested.

## The shared frame

`src/shared/` holds what the Game Vibes games by this author have in common.

| File | What it does |
| --- | --- |
| `kit.js` | What can be tested without a page: picking the language, joining sentences, colour contrast, the log book, lowering sharpness on a slow computer, lines for a screen reader, the gamepad |
| `binds.js` | Changing keys and gamepad buttons |
| `mixer.js` | Volumes, the sound of places and of things that are knocked on. Works without a page |
| `base.js` | The 3D renderer and camera, theme colours, saves, language, keys, gamepad, pointer and sound |
| `aid.js` | Options, the controls screen, screen readers, and what happens when something breaks |
| `effects.js` | Glow, music, surroundings, knocks and slow motion |
| `loop.js` | Screens, rounds and the loop: keys, then the game's steps, then the picture |
| `log.js`, `words.js` | The log, and the texts every game shares |

## The computer players

`goCore`, `goNet` and `netCalc` are self-contained. The page hands their text to a worker, so they must not use anything outside themselves. A job with `visits` goes to the network and the rest to the random game player, which also stands in if the WebAssembly cannot be compiled.

## The network

It is a small KataGo network in the public domain (see `LICENSE-network`). `scripts/pack-net.mjs` packs it into `net.bin` and `scripts/build-net.sh` builds `net.wasm` (needs Rust). `test/katago.json` holds KataGo's own judgement of some positions, which ours has to match.

## Sound

Everything is made by code while it plays. Nothing that matters is told by sound alone.

**The way of a sound.** Each kind (`effects`, `surroundings`, `voices`, `music`) has an input with its own volume. They meet in a compressor, which keeps many sounds at once together. Then comes a curve that leaves everything below 0.8 as it is and bends what is louder, so that nothing passes 1 and crackles. Last comes the volume of everything. At full volume a sound is the same as before there were volumes; `test-browser/7-sound.js` compares the two sample by sample.

**Volumes** are steps from 0 (off) to 5. The gain is (step / 5)², since ears hear that as even. They are saved as `volumes`. `muted` is as it always was.

What a game writes:

| Name | What it does |
| --- | --- |
| `SOUND_KINDS` | The kinds this game has, and the step each starts at: `{ effects: 5, surroundings: 5, music: 5 }`. Only these show in the options. Left out, it is effects and music |
| `SOUND_SAMPLES` | What is played when a volume is changed, by kind. Left out, a sample of the frame's own |
| `sound(…, kind)`, `noise(…, kind)` | As before; the last argument is the kind, effects if left out |
| `speakers(kind, context)` | The node where a game's own audio nodes connect. A second audio context gets volumes and the curve, but no compressor |
| `ambience(name, layers, on)` | The sound of a place. Call it from `draw()`. It goes over when the name changes, and fades with pause, round end, `M` and a hidden window |
| `knockOn(body, { volume, pitch, pan, wait, kind })` | A knock on one of `BODIES` in `mixer.js`, or on a thing described the same way |
| `setMuted(on)`, `setVolume(kind, step)` | For a game with controls of its own |

Here `SOUND_KINDS`, the garden (`GARDEN`) and the sounds of the stones stand in `src/game.js` under "Sound". On 19 lines `goMusic` lets the shared music rest after every other beat.

A stone that puts your group in atari makes no sound of its own, on purpose: it would be a hint.

**To judge them:** `npm run build && node measure/page.mjs` makes `sounds.html`, a page with a play button for every sound, its picture and its numbers. `npm run sounds` also prints the numbers, and fails if a sound clips or is silent. The sounds are listed in `measure/list.js`. For another game, copy `measure/` and write its own list. The numbers can't say whether a sound is good: that takes ears.

## State and saves

A game is its size and list of moves. Restoring plays the list again and refuses a move that is not legal.

Saves are in the browser's storage under `omarchy-game:go:`. `state` is the game, removed when it ends. `options` holds the title choices and `tally` the results. The shared frame keeps language, comfort, sound, volumes, keys and a log.

## Adding a level

A level is an entry in `EFFORT` in `game.js`, with a button, its texts in six languages and the range check in `restore`.

## Tests

- `npm test`: checks that `index.html` is up to date, then unit tests. Some results are compared with recordings; `npm run record` makes new ones.
- `npm run coverage`: 100% of lines, branches and functions of `rules.js`, `net.js` and two shared files.
- `npm run mutation`: fails if a change to them goes unnoticed. Needs Node 24 or newer.
- `npm run browser`: plays in a headless browser. Needs `playwright-cli`.

## Known limits

- The network is packed small, so it plays almost, but not exactly, like the original.
- The computer thinks against a clock, so its strength depends on the computer's speed.
- Dead stones are a guess. Check them before you agree.
- The translations were made by an AI and no native speaker has checked them.
- Screen reader support has been checked only by automated tests.
