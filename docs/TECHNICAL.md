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
| `base.js` | The 3D renderer and camera, theme colours, saves, language, keys, gamepad, pointer and sound |
| `aid.js` | Options, the controls screen, screen readers, and what happens when something breaks |
| `effects.js` | Glow, music and slow motion |
| `loop.js` | Screens, rounds and the loop: keys, then the game's steps, then the picture |
| `log.js`, `words.js` | The log, and the texts every game shares |

## The computer players

`goCore`, `goNet` and `netCalc` are self-contained. The page hands their text to a worker, so they must not use anything outside themselves. A job with `visits` goes to the network and the rest to the random game player, which also stands in if the WebAssembly cannot be compiled.

## The network

It is a small KataGo network in the public domain (see `LICENSE-network`). `scripts/pack-net.mjs` packs it into `net.bin` and `scripts/build-net.sh` builds `net.wasm` (needs Rust). `test/katago.json` holds KataGo's own judgement of some positions, which ours has to match.

## State and saves

A game is its size and list of moves. Restoring plays the list again and refuses a move that is not legal.

Saves are in the browser's storage under `omarchy-game:go:`. `state` is the game, removed when it ends. `options` holds the title choices and `tally` the results. The shared frame keeps language, comfort, sound, keys and a log.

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
