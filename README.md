# Go

The game of Go for [Omarchy](https://omarchy.org) Game Vibes, against the computer or a friend at the same keyboard.

![A game under way](screenshot.png)

- Boards of 9, 13 and 19 lines, and three levels. The computer plays best on the small board and is weak on the full one.
- Area scoring, with 6.5 points for White on the small board and 7.5 on the others. No position may repeat.
- When both players pass, the computer marks the dead stones and you can correct it.
- Hints, a who-is-ahead view, undo, and a saved game that waits for you.

## Play

| Key | What it does |
| --- | --- |
| Arrows or WASD | Move the cursor |
| Space | Place a stone |
| E | Pass, or agree to the count |
| H | Suggest a move |
| T | Show who holds what |
| U | Take back your last move |
| G | Give up, when paused |
| I | Read out where things stand |
| O | Options, when paused or on the title |
| Esc or P | Pause, resume, or go back to the list |
| M | Sound on or off |

One HTML file drawn with three.js, with nothing to download. It follows your Omarchy theme.

## For everyone

- English, Portuguese, Spanish, French and German. It follows your system, or choose in the options. The translations were made by an AI and no native speaker has checked them yet, so corrections are welcome.
- Playable by keyboard alone, with a gamepad, or with a mouse. The board, the turns and the results are also there for screen readers, though this has been checked only by automated tests so far.
- Options (O) for less movement and no glow. Less movement is the default if your system asks for it. Text colours are adjusted where a theme would make them hard to read.
- If something goes wrong, the options have a log to look at or save. It stays on your computer, and leaves out file paths.

## Working on it

Change the parts in `src/`, then run `npm run build` to put them together into `index.html`. There is nothing to install.

- `npm test` runs the unit tests and checks that `index.html` is up to date.
- `npm run coverage` and `npm run mutation` hold the rules and the computer player in `src/rules.js`, and what all these games share in `src/shared/kit.js`, to 100% coverage and a 100% mutation score.
- All texts are in `src/words.js` and `src/shared/words.js`, one block for each language.
- `npm run browser` plays the game in a headless browser.
