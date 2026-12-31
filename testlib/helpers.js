// Builds a board from rows of text: x is black, o is white, . is empty.
export function board(core, ...rows) {
  const b = core.empty();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      b[at(core, x + 1, y + 1)] = { x: 1, o: 2 }[ch] ?? 0;
    }),
  );
  return b;
}

export const at = (core, x, y) => y * core.W + x;
export const drawn = (core, b) =>
  Array.from({ length: core.N }, (_, y) => Array.from({ length: core.N }, (_, x) => '.xo#'[b[at(core, x + 1, y + 1)]]).join(''));
// A clock that moves on by `tick` milliseconds each time it is read.
export const ticking = tick => {
  let t = 0;
  return () => (t += tick);
};
