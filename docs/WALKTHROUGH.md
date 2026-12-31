# Walkthrough

## Starting

On the title choose: against the computer or two players, the board (9, 13 or 19 lines, up and down arrows), the level and your colour (`C`). Start on the small board.

## Rules

As the game plays them:

- Black moves first. Put a stone on an empty point, or pass (`E`).
- Stones of one colour side by side form a group. The empty points beside it are its liberties. A group with none is taken.
- You may not play a stone that would have no liberties, unless it takes stones.
- Ko: you may not take back at once. No earlier position may be repeated.
- Two passes end play.

## The count

The computer marks the stones it thinks are dead. Pick a group to change it between dead and alive. Then agree (`E`). Each side gets one point for every stone on the board and for every empty point that touches only its colour. White adds 6.5 points on the 9 board and 7.5 on the others. There are no draws.

## Help

- `T` shows who holds what.
- `H` suggests a move.
- `U` takes back your last move and the reply.
- Point at a stone to see its group size and liberties.

## The opponents

| Level | How it plays |
| --- | --- |
| Gentle | Up to 90 random games a move, in up to 1.5 s. Misses a lot |
| Even | Up to 1,500 random games, in up to 2.5 s |
| Hard | A small neural network, mostly its first impression |
| Master | The same network, searching for 4 seconds |

The hint and the count use the network too.

## Advice

- Take corners first, then sides, then the middle. A corner is the easiest place to surround.
- Stay off the first line early, and be careful on the second.
- A group needs two separate eyes to live for good.
- Watch for groups with one liberty, yours and theirs.
- Keep your stones connected, and cut theirs apart.
- Do not fill your own territory. Under area scoring it gains nothing, and it can cost you the group.
- Before you pass, fill any points between the two sides.

The game keeps a tally of wins and losses for each board size and level.
