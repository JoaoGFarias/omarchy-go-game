# Go

The game of Go for [Omarchy](https://omarchy.org) Game Vibes, against the computer or a friend at the same keyboard.

![A game under way](screenshot.png)

- Boards of 9, 13 and 19 lines, and four levels. Gentle and Even play games out at random to find a move. Hard and Master use a small neural network from [KataGo](https://github.com/lightvector/KataGo), a strong open source Go program: Hard mostly trusts its first impression, and Master thinks for four seconds.
- Area scoring, with 6.5 points for White on the small board and 7.5 on the others. No position may repeat.
- When both players pass, the computer marks the dead stones and you can correct it.
- Hints, a who-is-ahead view, undo, and a saved game that waits for you.

The [story](docs/STORY.md) and the [walkthrough](docs/WALKTHROUGH.md) give everything away. [TECHNICAL.md](docs/TECHNICAL.md) says how it is built.

**[Play in the browser](https://lantern-row-games.github.io/go/)**, with nothing to install. It needs a keyboard, a mouse or a gamepad.

## Install

```bash
omarchy games vibes install https://github.com/lantern-row-games/omarchy-go-game.git
```

It then appears in Game Vibes as **Go**. To remove it: `omarchy games vibes remove go`.

## Play

| Key | What it does |
| --- | --- |
| Arrows or WASD | Move the cursor |
| Space | Place a stone |
| E | Pass, or agree to the count |
| H | Suggest a move |
| T | Show who holds what |
| U | Take back your last move |
| G | Give up, when paused (press twice) |
| I | Read out where things stand |
| O | Options, when paused or on the title |
| Esc or P | Pause, resume, or go back to the list |
| M | Sound on or off. The volumes are in the options |

Every key and every gamepad button can be changed, in the options (`O`) under Controls: two keys and one button for each action. If something else already had the key, the two swap. Button names follow the gamepad: PlayStation, Xbox, Nintendo, or numbers for any other. `Esc` always pauses.

With a gamepad, the stick or the cross stands for the arrows. A places a stone, X suggests, Y takes back, the left bumper shows who holds what, the right bumper passes, the left trigger reads out, Start pauses. On the title, pause, end and options screens the stick or the cross goes from button to button, A presses and B goes back.

One HTML file drawn with three.js, network and all, with nothing to download. It follows your Omarchy theme.

## For everyone

- English, Portuguese, Spanish, French, German and Chinese (Simplified). It follows your system, or choose in the options. The translations were made by an AI and no native speaker has checked them yet, so corrections are welcome.
- Playable by keyboard alone, with a gamepad, or with a mouse. The board, the turns and the results are also there for screen readers, though this has been checked only by automated tests so far.
- Options (O) for less movement and no glow. Less movement is the default if your system asks for it. Text colours are adjusted where a theme would make them hard to read.
- If something goes wrong, the options have a log to look at or save. It stays on your computer, and leaves out file paths.

## Working on it

Change the parts in `src/`, then run `npm run build` to put them together into `index.html`. There is nothing to install.

- `npm test` runs the unit tests and checks that `index.html` is up to date.
- `npm run coverage` and `npm run mutation` hold the rules and the computer players in `src/rules.js` and `src/net.js`, and what all these games share in `src/shared/kit.js`, to 100% coverage and a 100% mutation score.
- All texts are in `src/words.js` and `src/shared/words.js`, one block for each language.
- `src/net.bin` holds the network's numbers and `src/net.wasm` the program that runs it, made from `src/net.rs`. You need them again only to change them: `scripts/build-net.sh` (needs Rust) and `scripts/pack-net.mjs` say how. `test/katago.json` holds KataGo's own judgement of some positions, which ours has to match.
- `npm run browser` plays the game in a headless browser.

## Credits

The network is `g170-b6c96-s175395328-d26788732`, trained for KataGo by David J. Wu (lightvector) with computers lent by Jane Street, who both gave it to the public domain under CC0 (see `LICENSE-network`). It is packed here to one byte for most numbers, so it plays almost, but not exactly, like the original. The code around it was written for this game.

## Notes

It makes no network requests. Built with Claude Code.

Help is welcome, also without writing code: see [CONTRIBUTING.md](CONTRIBUTING.md).

Licensed under the [MIT licence](LICENSE), except the network, which is in the public domain. The frame around the game (menus, input, loop) grew out of Omarchy's game template, also under the MIT licence, with its own notice in `LICENSE-omarchy`.
