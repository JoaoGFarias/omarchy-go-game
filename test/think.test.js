import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { goCore } from '../src/rules.js';
import { at, board, ticking } from '../testlib/helpers.js';

const PLAIN = { color: 1, ko: 0, last: 0, passed: false, banned: [], moves: 0, komi: 0.5, playouts: 300, ms: 20 }; // and a clock that soon runs out, whatever goes wrong
const five = goCore(5, ticking(1));
const p5 = (x, y) => at(five, x, y);
const ask = (rows, job, seed = 1) => five.think({ board: board(five, ...rows), ...PLAIN, ...job }, seed);
const SPLIT = ['.x.xo', 'xxxxo', 'xxooo', 'oooo.', 'o.o.o'];

test('it takes three stones that hang', () => assert.equal(ask(['.xx..', 'xoox.', '.xo..', '..x..'], {}).move, p5(4, 3)));
test('it opens in the middle of a small board', () => assert.equal(ask([], {}).move, p5(3, 3)));

test('it passes when nothing is left to play for, but not early in the game', () => {
  const rows = ['.x..x', 'xxxxx', 'ooooo', 'ooooo', '.o..o'];
  assert.equal(ask(rows, { moves: 11 }).move, 0);
  assert.notEqual(ask(rows, { moves: 10 }).move, 0);
  assert.notEqual(ask(['.x..x', 'xxxxx', '.....', 'ooooo', '.o..o'], { moves: 20 }).move, 0); // the row between is still open
});

test('it passes after you do when the count is already won, and plays on when it is not', () => {
  const rows = ['.x.o.', '.xoo.', '.xo..', '.xo..', '.xo..'];
  assert.equal(ask(rows, { color: 2, passed: true, moves: 6 }).move, 0);
  assert.notEqual(ask(rows, { color: 2, passed: true, moves: 5 }).move, 0);
  assert.notEqual(ask(rows, { color: 2, passed: false, moves: 6 }).move, 0);
  assert.notEqual(ask(rows, { color: 1, passed: true, moves: 6 }).move, 0);
  assert.equal(ask(['.xxo.', '.xxo.', '.xxo.', '.xxo.', '.xxo.'], { color: 2, passed: true, moves: 6, komi: 6.5 }).move, 0); // five behind, but the bonus wins it
  const mine = rows.map(row => row.replaceAll('x', '?').replaceAll('o', 'x').replaceAll('?', 'o'));
  assert.deepEqual(
    [ask(mine, { color: 1, passed: true, moves: 6 }).move, ask(mine, { color: 2, passed: true, moves: 6 }).move !== 0],
    [0, true],
  );
});

test('it never plays a point that is barred', () => {
  const only = ask(['.xx..', 'xoox.', '.xo..', '..x..'], { banned: [p5(4, 3)] });
  assert.notEqual(only.move, p5(4, 3));
  assert.notEqual(ask(['.xx..', 'xoox.', '.xo..', '..x..'], { ko: p5(4, 3) }).move, p5(4, 3));
});

test('with no time to think it passes', () => {
  const r = five.think({ ...PLAIN, board: board(five, ...SPLIT), playouts: 0 }, 1);
  assert.deepEqual([r.move, r.runs, r.resign, r.rate], [0, 0, false, 0]);
  assert.deepEqual([...new Set(r.own)], [0]);
});

test('it finds the stones that will not live', () => {
  const nine = goCore(9, ticking(1));
  const rows = Array(9).fill('..xo');
  rows[1] = '.oxo';
  assert.deepEqual(nine.think({ ...PLAIN, board: board(nine, ...rows), komi: 6.5 }, 3).dead, [at(nine, 2, 2)]);
});

test('it gives up only when it is late, sure and well read', () => {
  const lost = ['xoooo', 'ooooo', 'ooo.o', 'ooooo', '.....'];
  const says = job => ask(lost, { playouts: 301, moves: 9, ...job }).resign;
  assert.equal(says({}), true);
  assert.equal(says({ playouts: 300 }), false);
  assert.equal(says({ moves: 8 }), false);
  assert.equal(says({ color: 2 }), false);
  assert.deepEqual([ask(SPLIT, { playouts: 301, moves: 20 }).runs, ask(SPLIT, { playouts: 301, moves: 20 }).resign], [301, false]); // no move to make is not the same as losing
});

test('it stops when its time is up, looking at the clock every sixteen games', () => {
  const runs = ms => goCore(5, ticking(10)).think({ ...PLAIN, board: five.empty(), playouts: 1e9, ms }, 1).runs;
  assert.deepEqual([runs(10), runs(11), runs(30)], [0, 16, 32]);
});

// Recorded thoughts: moves, win rates and who holds what, from fixed seeds. They pin the player down
// exactly, so any change to how it thinks shows up. Meant it? Run `npm run record`.
const file = new URL('./recorded.json', import.meta.url);
function games() {
  const out = [];
  for (const [size, playouts, seed, turns] of [
    [5, 40, 1, 24],
    [7, 24, 2, 20],
    [9, 16, 3, 10],
  ]) {
    const core = goCore(size, ticking(1));
    const b = core.empty();
    const st = { ko: 0 };
    let last = 0;
    for (let n = 0; n < turns; n++) {
      const color = 1 + (n % 2);
      const r = core.think({ ...PLAIN, board: b, color, ko: st.ko, last, komi: 2.5, playouts, moves: n }, seed * 100 + n);
      out.push(`${size}x${size} move ${n + 1}: ${r.move}/${r.rate.toFixed(4)}/${r.own.reduce((sum, v, p) => sum + v * p, 0).toFixed(3)}`);
      last = r.move;
      if (last) core.put(b, last, color, st);
      else st.ko = 0;
    }
  }
  return out;
}

if (process.env.RECORD) fs.writeFileSync(file, JSON.stringify(games(), null, 1) + '\n');
test('the computer plays the recorded games move for move', () => {
  const was = JSON.parse(fs.readFileSync(file, 'utf8'));
  const now = games();
  const k = now.findIndex((line, i) => line !== was[i]);
  assert.deepEqual([now[k], now.length], [k < 0 ? undefined : was[k], was.length]); // only the first difference: printing them all takes too long
});
