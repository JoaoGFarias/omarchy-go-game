import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goCore } from '../src/rules.js';
import { at, board, drawn } from '../testlib/helpers.js';

const five = goCore(5);
const four = goCore(4);
const p5 = (x, y) => at(five, x, y);
const played = (rows, x, y, color, ko = 0) => {
  const b = board(five, ...rows);
  const st = { ko };
  return { took: five.put(b, p5(x, y), color, st), rows: drawn(five, b), ko: st.ko };
};

test('a board is its points inside a border', () => {
  assert.deepEqual([...goCore(2).empty()], [3, 3, 3, 3, 3, 0, 0, 3, 3, 0, 0, 3, 3, 3, 3, 3]);
  assert.deepEqual([goCore(2).POINTS, goCore(2).W, goCore(2).N], [[5, 6, 9, 10], 4, 2]);
});

test('liberties are counted once each for a whole group, and no further than asked', () => {
  const b = board(five, '.x...', 'xx.o.', '..xo.', '.....', '....x');
  assert.equal(five.liberties(b, p5(2, 1), 99), 5);
  assert.equal(five.liberties(b, p5(2, 1), 2), 2);
  assert.equal(five.liberties(b, p5(4, 2), 99), 5);
  assert.equal(five.liberties(b, p5(5, 5), 99), 2);
  assert.deepEqual(
    five.groupAt(b, p5(2, 1)).sort((a, z) => a - z),
    [p5(2, 1), p5(1, 2), p5(2, 2)],
  );
  assert.deepEqual(five.groupAt(b, p5(3, 3)), [p5(3, 3)]);
});

test('a stone goes down on an empty point, and nowhere else', () => {
  assert.deepEqual(played(['.....'], 3, 3, 1), { took: 0, rows: ['.....', '.....', '..x..', '.....', '.....'], ko: 0 });
  assert.deepEqual(played(['x....'], 1, 1, 2), { took: -1, rows: ['x....', '.....', '.....', '.....', '.....'], ko: 0 });
  assert.equal(five.put(five.empty(), 0, 1, { ko: 9 }), -1);
});

test('stones with no liberties left are taken, every group of them', () => {
  assert.deepEqual(played(['.x...', 'xo...', '.x...'], 3, 2, 1), { took: 1, rows: ['.x...', 'x.x..', '.x...', '.....', '.....'], ko: 0 });
  assert.deepEqual(played(['oo.oo', 'xx.xx'], 3, 1, 1), { took: 4, rows: ['..x..', 'xx.xx', '.....', '.....', '.....'], ko: 0 });
  assert.deepEqual(played(['xx.', 'oo.'], 3, 1, 2), { took: 2, rows: ['..o..', 'oo...', '.....', '.....', '.....'], ko: 0 });
});

test('a stone that would have no liberties is refused, unless it takes something', () => {
  assert.deepEqual(played(['.x...', 'x....'], 1, 1, 2), { took: -1, rows: ['.x...', 'x....', '.....', '.....', '.....'], ko: 0 });
  assert.deepEqual(played(['o.x..', 'xx...'], 2, 1, 2), { took: -1, rows: ['o.x..', 'xx...', '.....', '.....', '.....'], ko: 0 });
  assert.deepEqual(played(['.ox..', 'ox...', 'x....'], 1, 1, 1), { took: 2, rows: ['x.x..', '.x...', 'x....', '.....', '.....'], ko: 0 });
});

test('retaking a single stone at once is ko', () => {
  const ko = played(['.xo..', 'xo.o.', '.xo..'], 3, 2, 1);
  assert.deepEqual([ko.took, ko.ko, ko.rows[1]], [1, p5(2, 2), 'x.xo.']);
  assert.equal(played(ko.rows, 2, 2, 2, ko.ko).took, -1);
  assert.deepEqual(played(ko.rows, 5, 5, 2, ko.ko), { took: 0, rows: [...ko.rows.slice(0, 4), '....o'], ko: 0 });
  assert.equal(played(ko.rows, 2, 2, 2).took, 1);
});

test('it is not ko when the stone that took has company, more liberties, or took more than one', () => {
  assert.equal(played(['.xo..', 'xo.x.', '.xo..'], 3, 2, 1).ko, 0);
  assert.equal(played(['.xo..', 'xo...', '.xo..'], 3, 2, 1).ko, 0);
  assert.equal(played(['xxo..', 'oo.o.', 'xxo..'], 3, 2, 1).took, 2);
  assert.equal(played(['xxo..', 'oo.o.', 'xxo..'], 3, 2, 1).ko, 0);
});

test('an eye is closed on every side, and by enough corners', () => {
  const eye = (rows, x, y, color = 1) => five.isEye(board(five, ...rows), p5(x, y), color);
  assert.equal(eye(['.....', '.xxx.', '.x.x.', '.xxx.'], 3, 3), true);
  assert.equal(eye(['.....', '.xxx.', '.x.x.', '.xxx.'], 3, 3, 2), false);
  assert.equal(eye(['.....', '.xxx.', '.x...', '.xxx.'], 3, 3), false);
  assert.equal(eye(['.....', '.oxx.', '.x.x.', '.xxx.'], 3, 3), true);
  assert.equal(eye(['.....', '.oxx.', '.x.x.', '.xxo.'], 3, 3), false);
  assert.equal(eye(['.x', 'xx'], 1, 1), true);
  assert.equal(eye(['.x', 'xo'], 1, 1), false);
  assert.equal(eye(['x.x', 'oxx'], 2, 1), false);
  assert.equal(eye(['o.o', 'ooo'], 2, 1, 2), true);
});

test('the score counts stones and the empty points only one side touches', () => {
  assert.deepEqual([five.area(board(five, '.x.o.', '.x.o.', '.x.o.', '.x.o.', '.x.o.')).sum, five.area(five.empty()).sum], [0, 0]);
  const { sum, own } = five.area(board(five, '.x.o.', '.xo..', '.xo..', '.xo..', '.xo..'));
  assert.equal(sum, 10 - 14);
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(x => own[p5(x, 1)]),
    [1, 1, 0, -1, -1],
  );
  assert.equal(five.area(board(five, 'x')).sum, 25);
});

test('dead stones are lifted before the count, and the board is left as it was', () => {
  const b = board(five, '.xo..', 'oxo..', '.xo..', '.xo..', '.xo..');
  const before = [...b];
  assert.equal(five.area(b).sum, 5 - 1 - 15); // black holds nothing at the edge while the white stone lives
  assert.equal(five.area(five.lift(b, [p5(1, 2)])).sum, 10 - 15);
  assert.deepEqual([...b], before);
});

test('a board is known by its points', () =>
  assert.equal(four.key(board(four, 'xo', '...x')), 'xo.....x........'.replaceAll('x', 1).replaceAll('o', 2).replaceAll('.', 0)));

test('a group is dead when the playouts nearly always lose it', () => {
  const b = board(five, 'xx.o.');
  const own = Array(49).fill(0);
  const set = (x, v) => {
    own[p5(x, 1)] = v;
  };
  set(1, -0.4);
  set(2, -0.32);
  set(4, 0.36);
  assert.deepEqual(five.deadStones(b, own), [p5(1, 1), p5(2, 1), p5(4, 1)]);
  set(1, -0.5);
  set(2, -0.2);
  set(4, 0.35); // exactly on the line is alive
  assert.deepEqual(five.deadStones(b, own), []);
  set(4, -1);
  assert.deepEqual(five.deadStones(b, own), []);
});

test('a playout fills the board and stops: after two passes, or at its longest', () => {
  assert.deepEqual([five.longest, goCore(9).longest], [75, 243]);
  const play = core => {
    const b = core.empty();
    const first = new Uint8Array(core.W ** 2);
    core.playout(b, 1, {}, 0, first);
    return [first.filter(Boolean).length, core.POINTS.filter(p => b[p]).length];
  };
  assert.deepEqual(
    [play(goCore(5, Date.now, 0)), play(goCore(5, Date.now, 1)), play(goCore(5, Date.now, 4))],
    [
      [0, 0],
      [1, 1],
      [4, 4],
    ],
  );
  const [touched, left] = play(five);
  assert.ok(touched > 20 && left > 12, `${touched} points played, ${left} stones left`);
});

test('the first guess prefers open points off the edge, near the last move, that take and stay free', () => {
  const nine = goCore(9);
  const p = (x, y) => at(nine, x, y);
  const guess = (rows, x, y, last = 0, banned) => {
    const k = nine.candidates(board(nine, ...rows), 1, 0, last, banned).find(k => k.p === p(x, y));
    return k && Math.round((k.aw / k.an) * 100) / 100;
  };
  assert.deepEqual(
    [
      [1, 5],
      [2, 5],
      [3, 5],
      [4, 5],
      [5, 5],
    ].map(([x, y]) => guess([], x, y)),
    [0.15, 0.35, 0.62, 0.62, 0.5],
  );
  assert.deepEqual(
    [
      [5, 9],
      [5, 8],
      [9, 5],
      [5, 1],
    ].map(([x, y]) => guess([], x, y)),
    [0.15, 0.35, 0.15, 0.15],
  );
  const crowd = last => guess(['xxxxxxxxx', 'x.x.x.x.x', '', '', '', '', '', '', last], 4, 5);
  assert.deepEqual([crowd('ooo......'), crowd('oooo.....')], [0.62, 0.5]); // open points matter less once 18 stones are down
  assert.deepEqual(
    [
      [6, 6],
      [7, 6],
      [8, 6],
      [9, 6],
      [6, 5],
    ].map(([x, y]) => guess(['', '', '', '', '....o'], x, y, p(5, 5))),
    [0.6, 0.66, 0.39, 0.15, 0.6],
  );
  assert.equal(guess(['.x', 'xo', '.x'], 3, 2), 0.75);
  assert.equal(guess(['.o'], 1, 1), 0.2);
  assert.deepEqual(
    [guess([], 5, 5, 0, [p(5, 5)]), guess(['ox'], 1, 1), guess(['.x', 'xx'], 1, 1), guess(['.o', 'o.'], 1, 1)],
    [undefined, undefined, undefined, undefined],
  );
});
