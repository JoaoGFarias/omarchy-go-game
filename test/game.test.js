import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, advance, begin, coreFor, jobFor, komiFor, replay, restore, countUp, trial, undoTo } from '../src/rules.js';
import { at, board } from '../testlib/helpers.js';

const core = coreFor(9);
const P = (x, y) => at(core, x, y);
const META = { size: 9, two: 1, level: 2, me: 0 };
const set = (n, ...rows) => {
  n.b = board(core, ...rows);
  n.seen = new Set([core.key(n.b)]);
  return n;
};

test('there are three boards, and White gets a bonus on each', () => {
  assert.deepEqual(
    [SIZES, SIZES.map(komiFor)],
    [
      [9, 13, 19],
      [6.5, 7.5, 7.5],
    ],
  );
  assert.equal(coreFor(13), coreFor(13));
  assert.equal(coreFor(13).N, 13);
});

test('a new game is an empty board with black to play', () => {
  assert.deepEqual(begin(META), {
    ...META,
    list: [],
    b: core.empty(),
    st: { ko: 0 },
    turn: 0,
    took: [0, 0],
    passes: 0,
    seen: new Set(['0'.repeat(81)]),
    counting: null,
  });
});

test('a move puts a stone down, and the turn passes', () => {
  const n = begin(META);
  assert.equal(advance(n, P(3, 3)), true);
  assert.equal(advance(n, P(4, 3)), true);
  assert.deepEqual([n.b[P(3, 3)], n.b[P(4, 3)], n.turn, n.list, n.seen.size], [1, 2, 0, [P(3, 3), P(4, 3)], 3]);
});

test('stones taken are counted for the side that took them', () => {
  const n = replay([P(1, 1), P(2, 1), P(9, 9), P(1, 2)], META);
  assert.deepEqual([n.took, n.b[P(1, 1)]], [[0, 1], 0]);
  n.took = [3, 1];
  n.b = board(core, 'o');
  n.b[P(2, 1)] = 1;
  advance(n, P(1, 2));
  assert.deepEqual(n.took, [4, 1]);
});

test('a refused move says why, and changes nothing', () => {
  const n = set(begin(META), '.o.', 'o..');
  const before = structuredClone(n);
  assert.deepEqual([trial(n, P(2, 1)), trial(n, P(1, 1)), trial(n, P(1, 1), 1).why], [{ why: 'taken' }, { why: 'suicide' }, undefined]);
  assert.equal(advance(n, P(1, 1)), false);
  assert.equal(advance(n, 'nonsense'), false);
  assert.deepEqual(n, before);
});

test('ko is barred until something else is played', () => {
  const n = set(begin(META), '.xo..', 'xo.o.', '.xo..');
  advance(n, P(3, 2));
  assert.deepEqual([n.st.ko, trial(n, P(2, 2))], [P(2, 2), { why: 'ko' }]);
  advance(n, 0);
  assert.equal(n.st.ko, 0);
});

test('no position may come up again, even after passes', () => {
  const n = set(begin(META), '.xo..', 'xo.o.', '.xo..');
  advance(n, P(3, 2));
  advance(n, 0);
  advance(n, 0);
  assert.equal(n.passes, 2);
  assert.deepEqual(trial(n, P(2, 2), 1), { why: 'repeat' });
  assert.deepEqual(jobFor({ ...n, turn: 1 }).banned, [P(2, 2)]);
  advance(n, P(9, 9));
  assert.equal(n.passes, 0);
});

test('the computer is told all it needs', () => {
  const n = replay([P(3, 3), 0], META);
  assert.deepEqual(jobFor(n), {
    size: 9,
    board: n.b,
    color: 1,
    ko: 0,
    last: 0,
    before: [0, P(3, 3)],
    passed: true,
    komi: 6.5,
    moves: 2,
    banned: [],
  });
  assert.deepEqual(
    jobFor(
      replay(
        [1, 2, 3, 4, 5, 6].map(x => P(x, 1)),
        META,
      ),
    ).before,
    [6, 5, 4, 3, 2].map(x => P(x, 1)),
  );
  const m = replay([P(3, 3)], META);
  assert.deepEqual([jobFor(m).last, jobFor(m).passed, jobFor(m).color, jobFor(begin(META)).last], [P(3, 3), false, 2, 0]);
  const k = set(begin(META), '.xo..', 'xo.o.', '.xo..');
  advance(k, P(3, 2));
  assert.equal(jobFor(k).ko, P(2, 2));
});

test('a saved game comes back as it was', () => {
  const list = [P(3, 3), P(4, 4), 0, P(5, 5)];
  const saved = JSON.parse(JSON.stringify({ list, ...META }));
  assert.deepEqual(restore(saved), replay(list, META));
  assert.deepEqual(
    [{ two: 0, level: 9, me: 1 }, { level: 0 }, { level: 1, two: true }].map(m => {
      const { two, level, me } = restore({ size: 9, list, ...m });
      return [two, level, me];
    }),
    [
      [0, 1, 1],
      [0, 0, 0],
      [1, 1, 0],
    ],
  );
});

test('a save that is empty, damaged or not legal is refused', () => {
  for (const bad of [
    null,
    undefined,
    3,
    {},
    { size: 9 },
    { size: 9, list: [] },
    { size: 9, list: 'ab' },
    { size: 10, list: [0] },
    { size: 9, list: [P(1, 1), P(1, 1)] },
    { size: 9, list: [null] },
  ])
    assert.equal(restore(bad), null, JSON.stringify(bad));
});

test('undo goes back one move with two players, and to your own turn against the computer', () => {
  const left = (length, two, me) => undoTo({ list: Array(length), two, me });
  assert.deepEqual([left(0, 1, 0), left(1, 1, 0), left(4, 1, 0)], [-1, 0, 3]);
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(k => left(k, 0, 0)),
    [-1, 0, 0, 2, 2],
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(k => left(k, 0, 1)),
    [-1, -1, 1, 1, 3],
  );
});

test('the count adds the bonus for White and names the winner', () => {
  const wall = (x, o) => Array(9).fill('.'.repeat(x - 1) + 'x' + 'o');
  const lost = countUp(set(begin(META), ...wall(4)), []);
  const won = countUp(set(begin(META), ...wall(5)), []);
  assert.deepEqual([lost.black, lost.white, lost.winner, lost.by], [36, 51.5, 1, 15.5]);
  assert.deepEqual([won.black, won.white, won.winner, won.by], [45, 42.5, 0, 2.5]);
  assert.deepEqual([won.own[P(1, 1)], won.own[P(9, 9)]], [1, -1]);
  const held = set(begin(META), ...wall(5));
  held.b[P(1, 1)] = 2;
  assert.equal(countUp(held, [P(1, 1)]).black, 45);
});
