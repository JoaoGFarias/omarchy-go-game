// The network player: what it is shown, whether it answers as KataGo itself does, and how it searches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { goCore } from '../src/rules.js';
import { goNet, netCalc } from '../src/net.js';
import { at, board, ticking } from '../testlib/helpers.js';

const file = name => fs.readFileSync(new URL(name, import.meta.url));
const calc = netCalc(...['../src/net.wasm', '../src/net.bin'].map(f => file(f).toString('base64')));
const nine = goCore(9);
const real = goNet(nine, calc, ticking(1));
const point = (core, name) => (name === 'pass' ? 0 : at(core, 'ABCDEFGHJKLMNOPQRST'.indexOf(name[0]) + 1, core.N + 1 - name.slice(1)));
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

// Plays moves out and keeps what the network is shown: the last five moves and the ladders one and two moves ago.
function reach(core, net, names) {
  let b = core.empty();
  let side = 1;
  let before = [];
  let was = [];
  const st = { ko: 0 };
  for (const p of names.map(name => point(core, name))) {
    was = [net.ladders(b, st.ko, side), ...was].slice(0, 2);
    if (p) core.put(b, p, side, st);
    else st.ko = 0;
    before = [p, ...before].slice(0, 5);
    side = 3 - side;
  }
  return { b, side, ko: st.ko, before, was, banned: [] };
}

test('it judges as KataGo itself does', () => {
  for (const { size, komi, moves, whiteWins, whiteLead, best } of JSON.parse(file('katago.json'))) {
    const core = goCore(size);
    const net = goNet(core, calc);
    const here = reach(core, net, moves.split(' ').filter(Boolean));
    const o = net.look(here, komi);
    const [win, loss] = [Math.exp(o[723]), Math.exp(o[724])];
    const sign = here.side === 2 ? 1 : -1;
    near(sign === 1 ? win / (win + loss) : loss / (win + loss), whiteWins, 0.04, `White's chances after ${moves}`);
    near(sign * o[728] * 20, whiteLead, 0.7, `White's lead after ${moves}`);
    const { moves: likes } = net.judge(here, komi);
    for (const [name, prior] of best) near(likes.find(m => m.p === point(core, name)).prior, prior, 0.09, `${name} after ${moves}`);
  }
});

// What a five-line board looks like to the network, one plane at a time.
const five = goCore(5);
const p5 = (x, y) => at(five, x, y);
let shown;
const blank = goNet(five, (size, inputs, globals) => {
  shown = { size, inputs: inputs.slice(), globals: [...globals] };
  return new Float32Array(730);
});

const plane = n =>
  five.POINTS.filter(p => shown.inputs[blank.index(p) * 22 + n])
    .map(p => `${p % 7}${Math.floor(p / 7)}`)
    .join(' ');
const view = (rows, more = {}, komi = 6.5) => {
  blank.look({ b: board(five, ...rows), side: 1, ko: 0, before: [], was: [], banned: [], ...more }, komi);
  return plane;
};

test('the network is shown whose stones are whose, and how many liberties they have', () => {
  const rows = ['xo...', '.....', '..x..', '.....', '...ox'];
  view(rows);
  assert.equal(shown.size, 5);
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map(n => plane(n).split(' ').length),
    [25, 3, 2, 2, 2, 0 + 1],
  );
  assert.deepEqual([1, 2, 3, 4, 5].map(plane), ['11 33 55', '21 45', '11 55', '21 45', '']);
  view(rows, { side: 2 });
  assert.deepEqual([1, 2].map(plane), ['21 45', '11 33 55']);
  view(['x....', 'x....', '.....', '..oo.']);
  assert.deepEqual([3, 4, 5].map(plane), ['', '', '11 12']);
});

test('it is shown the points that may not be played, and the last five moves', () => {
  view([], { ko: p5(2, 2), banned: [p5(4, 4)], before: [p5(1, 1), p5(2, 1), p5(3, 1), p5(4, 1), p5(5, 1)] });
  assert.deepEqual([6, 9, 10, 11, 12, 13].map(plane), ['22 44', '11', '21', '31', '41', '51']);
  assert.deepEqual(shown.globals.slice(0, 5), [0, 0, 0, 0, 0]);
  view([], { before: [0, p5(2, 1), 0] });
  assert.deepEqual([shown.globals.slice(0, 5), shown.globals[14], plane(9), plane(10), plane(6)], [[1, 0, 1, 0, 0], 1, '', '21', '']);
  view([], { before: [p5(2, 1), 0] });
  assert.deepEqual([shown.globals.slice(0, 5), shown.globals[14]], [[0, 1, 0, 0, 0], 0]);
});

test('it is shown whose the land is', () => {
  const rows = ['.x.o.', '.x.o.', '.x.o.', '.x.o.', '.x.o.'];
  view(rows);
  assert.deepEqual(
    [18, 19].map(n =>
      plane(n)
        .split(' ')
        .map(p => p[0])
        .join(''),
    ),
    ['1212121212', '4545454545'],
  );
  view(rows, { side: 2 });
  assert.deepEqual(
    [18, 19].map(n =>
      plane(n)
        .split(' ')
        .map(p => p[0])
        .join(''),
    ),
    ['4545454545', '1212121212'],
  );
});

test('it is told the bonus for its side, and whether half a point more would matter', () => {
  const told = (komi, side) => {
    view([], { side }, komi);
    return [5, 6, 7, 8, 18].map(n => +shown.globals[n].toFixed(4));
  };
  assert.deepEqual(
    [told(6.5, 1), told(6.5, 2), told(7.5, 1), told(7.5, 2)],
    [
      [-0.325, 1, 0.5, 0, 0.5],
      [0.325, 1, 0.5, 0, -0.5],
      [-0.375, 1, 0.5, 0, -0.5],
      [0.375, 1, 0.5, 0, 0.5],
    ],
  );
  assert.deepEqual(
    [told(0, 2), told(1, 2), told(0.75, 2), told(1.25, 2), told(2.75, 2)].map(g => g[4]),
    [0, 0, -0.25, 0.25, -0.25],
  );
});

const chased = (core, rows, side, ko = 0) => {
  const l = goNet(core, calc).ladders(board(core, ...rows), ko, side);
  const name = p => `${p % core.W}${Math.floor(p / core.W)}`;
  return [l.stones.map(name).sort().join(' '), l.moves.map(name).sort().join(' ')];
};

test('it sees which stones can be chased down in a ladder, and how', () => {
  const ladder = ['.........', '..xx.....', '.xo......'];
  assert.deepEqual(chased(nine, ladder, 1), ['33', '34']);
  assert.deepEqual(chased(nine, ladder, 2), ['33', ''], 'the moves are only shown to the chaser');
  assert.deepEqual(chased(nine, [...ladder, '.........', '.........', '.....o...'], 1), ['', ''], 'a friend in the way saves it');
  assert.deepEqual(chased(nine, [...ladder, '..x......'], 1), ['33', ''], 'one liberty left, and running is no use');
  assert.deepEqual(
    chased(nine, ['.........', '..x......', '.xo......', '..x......', '.....o...'], 1),
    ['', ''],
    'one liberty left, but running helps',
  );
  assert.deepEqual(chased(nine, ['ox.......'], 1), ['11', '']);
  assert.deepEqual(chased(nine, ['.........', '..x......', '.xo......'], 1), ['', ''], 'three liberties are too many');
});

test('a chased group may save itself by taking one of the chasers', () => {
  assert.deepEqual(chased(nine, ['...o.....', '..xxo....', '.xo......'], 1), ['', '']);
  const held = above => chased(nine, ['.........', above, '.xox.....', '.x.x.....', '..x......'], 1)[0].split(' ').includes('33');
  assert.deepEqual([held('..x......'), held('.oxo.....')], [true, false], 'it can take the one above only when that has one liberty left');
});

// Networks made up for the tests: likes is what each move gets, good is the value for the side to move.
const made = (core, likes, good = () => 0, lead = () => 0, owner = () => 0) =>
  goNet(
    core,
    (size, inputs, globals) => {
      const o = new Float32Array(730).fill(-20);
      const stone = (p, n) => inputs[(Math.floor(p / core.W) - 1) * size * 22 + ((p % core.W) - 1) * 22 + n];
      const info = { mine: p => stone(p, 1), theirs: p => stone(p, 2), passed: globals[0], black: globals[5] < 0 };
      for (const [p, v] of Object.entries(likes(info))) o[+p ? (Math.floor(p / core.W) - 1) * size + (p % core.W) - 1 : 722] = v;
      for (const p of core.POINTS) o[361 + (Math.floor(p / core.W) - 1) * size + (p % core.W) - 1] = owner(p, info);
      o[723] = good(info);
      o[724] = -good(info);
      o[728] = lead(info);
      return o;
    },
    ticking(1),
  );
const JOB = { color: 1, ko: 0, before: [], komi: 6.5, banned: [], moves: 20, visits: 60, ms: 1e6 };

test('a move is as likely as the network says, among those that are allowed', () => {
  const net = made(five, () => ({ [p5(1, 1)]: 1, [p5(3, 3)]: 1, [p5(2, 1)]: 1, 0: 0 }));
  const b = board(five, '..o', 'oo.');
  const at0 = { b, side: 1, ko: 0, before: [], was: [], banned: [] };
  const likely = more =>
    Object.fromEntries(
      net
        .judge({ ...at0, ...more }, 6.5)
        .moves.filter(m => m.prior > 0.01)
        .map(m => [m.p, +m.prior.toFixed(3)]),
    );
  assert.deepEqual(
    likely(),
    { 0: 0.155, [p5(1, 1)]: 0.422, [p5(2, 1)]: 0.422 }.constructor === Object
      ? { 0: 0.109, [p5(1, 1)]: 0.297, [p5(2, 1)]: 0.297, [p5(3, 3)]: 0.297 }
      : 0,
  );
  assert.deepEqual(Object.keys(likely({ ko: p5(1, 1), banned: [p5(3, 3)] })), ['0', String(p5(2, 1))]);
});

test('it says who is ahead and who owns what, from both sides', () => {
  const net = made(
    five,
    () => ({ 0: 0 }),
    () => 0.5,
    () => 0.25,
    p => (p === p5(1, 1) ? 2 : -1),
  );
  const see = side => net.judge({ b: five.empty(), side, ko: 0, before: [], was: [], banned: [] }, 6.5);
  assert.equal(see(1).lead, 5);
  near(see(1).value, 0.9 * Math.tanh(0.5) + 0.1 * Math.tanh(1), 1e-6, 'value');
  assert.deepEqual(
    [see(1), see(2)].map(({ own }) => [own[p5(1, 1)], own[p5(2, 1)], own[0]].map(v => +v.toFixed(3))),
    [
      [0.964, -0.762, 0],
      [-0.964, 0.762, 0],
    ],
  );
});

test('it finds a good move the network thought little of', () => {
  const good = p5(4, 4);
  const poor = p5(2, 2);
  const net = made(
    five,
    () => ({ ...Object.fromEntries(five.POINTS.map(p => [p, -2])), [good]: 0, [poor]: 1.5 }),
    i => (i.theirs(good) ? -1.5 : i.mine(good) ? 1.5 : 0),
  );
  const r = net.think({ ...JOB, board: five.empty() }, 0);
  assert.deepEqual([r.move, r.runs, r.resign], [good, 60, false]);
  assert.ok(r.rate > 0.75, r.rate);
  assert.equal(net.think({ ...JOB, board: five.empty(), visits: 2 }, 0).move, poor, 'at a glance it trusts the network');
});

test('it stops when time is up, but looks at one move at least', () => {
  const net = made(five, () => ({ [p5(3, 3)]: 1 }));
  assert.equal(net.think({ ...JOB, board: five.empty(), ms: 9 }, 0).runs, 10);
  assert.deepEqual(
    [net.think({ ...JOB, board: five.empty(), ms: 0 }, 0)].map(r => [r.runs, r.move]),
    [[2, p5(3, 3)]],
  );
});

test('early in a game it varies between moves it likes about as much', () => {
  const [a, b] = [p5(2, 2), p5(4, 4)];
  const net = made(five, () => ({ [a]: 1, [b]: 1 }));
  const moves = n => [0, 1, 2, 3].map(seed => net.think({ ...JOB, board: five.empty(), moves: n, visits: 40 }, seed).move);
  assert.deepEqual([new Set(moves(4)), new Set(moves(5)).size], [new Set([a, b]), 1]);
});

test('it gives up a lost game, but not early on', () => {
  const lost = made(
    five,
    () => ({ [p5(3, 3)]: 1 }),
    i => (i.black ? -4 : 4),
    i => (i.black ? -2 : 2),
  );
  const won = made(
    five,
    () => ({ [p5(3, 3)]: 1 }),
    i => (i.black ? 4 : -4),
  );
  assert.deepEqual(
    [8, 9].map(moves => lost.think({ ...JOB, board: five.empty(), moves }, 0).resign),
    [false, true],
  );
  assert.equal(won.think({ ...JOB, board: five.empty() }, 0).resign, false);
});

test('after a pass it passes too if the count is won, and plays on if it is not', () => {
  const rows = ['.x.o.', '.x.o.', '.x.o.', '.x.o.', '.x.o.'];
  const net = made(five, () => ({ 0: 0.5, [p5(3, 3)]: 0 }));
  const after = (color, before) => net.think({ ...JOB, board: board(five, ...rows), color, before }, 0).move;
  assert.deepEqual([after(2, [0]), after(1, [0])], [0, p5(3, 3)], 'ten each, so the bonus decides');
});

test('it marks the stones that will not live, and says who owns what', () => {
  const b = board(five, 'xo...', '.....');
  const net = made(
    five,
    () => ({ 0: 0 }),
    () => 0,
    i => (i.black ? 0.1 : -0.1),
    (p, i) => (p === p5(3, 5) ? 1 : -1) * (i.black ? 2 : -2),
  );
  const r = net.think({ ...JOB, board: b, visits: 6 }, 0);
  assert.deepEqual(r.dead, [p5(1, 1)]);
  assert.deepEqual([r.own.length, +r.own[p5(3, 5)].toFixed(3), +r.own[p5(1, 1)].toFixed(3), +r.lead.toFixed(3)], [49, 0.964, -0.964, 2]);
});

test('with the real network it saves four stones, and plays a whole game against itself', () => {
  const hangs = ['.........', '..xxxx...', '.xoooox..', '..xxx....', '.........', '...ooooo.', '.o.....o.', '..o..o...'];
  assert.equal(real.think({ ...JOB, board: board(nine, ...hangs), color: 2, visits: 30 }, 0).move, at(nine, 6, 4));
  const b = nine.empty();
  const st = { ko: 0 };
  const list = [];
  while (list.length < 160 && !(list.at(-1) === 0 && list.at(-2) === 0)) {
    const { move } = real.think(
      { ...JOB, board: b, color: (list.length % 2) + 1, ko: st.ko, before: list.slice(-5).reverse(), moves: list.length, visits: 3 },
      1,
    );
    if (move) assert.ok(nine.put(b, move, (list.length % 2) + 1, st) >= 0);
    else st.ko = 0;
    list.push(move);
  }
  assert.ok(list.length > 30 && list.length < 160, `${list.length} moves`);
});

test('it is shown the moves that start a ladder, for the side to move only', () => {
  const ladder = ['.....', '..xx.', '.xo..'];
  view(ladder);
  assert.deepEqual(
    [plane(14), plane(17)].map(s => s.split(' ').length),
    [1, 1],
  );
  assert.equal(plane(14), '33');
  const start = plane(17);
  assert.ok(start);
  view(ladder, { side: 2 });
  assert.deepEqual([plane(14), plane(17)], ['33', '']);
});

test('of moves it likes equally it tries the first, a pass', () => {
  const net = made(five, () => Object.fromEntries([0, ...five.POINTS].map(p => [p, 0])));
  assert.equal(net.think({ ...JOB, board: five.empty(), visits: 2 }, 0).move, 0);
});

// Games of moves drawn by lot, kos and passes among them. The recording pins down what the network is shown and what
// the search makes of it, so any change there shows up. Meant it? Run `npm run record`.
function wander(game) {
  let s = game * 7919 + 11;
  let shown = 0;
  let b = nine.empty();
  let st = { ko: 0 };
  let before = [];
  let was = [];
  let side = 1;
  const draw = n => (s = (s * 48271) % 2147483647) % n;
  const hash = createHash('sha256');
  const marks = [];
  const net = goNet(
    nine,
    (size, inputs, globals) => {
      shown++;
      hash.update(inputs).update(String([...globals].map(g => g.toFixed(4))));
      return calc(size, inputs, globals);
    },
    ticking(1),
  );
  for (let k = 0; k < 110; k++) {
    const l = net.ladders(b, st.ko, side);
    hash.update(JSON.stringify([[...new Set(l.stones)].sort(), l.moves.sort()]));
    if ((k % 9 === 0 || st.ko) && (before[0] || before[1] || !k)) {
      const r = net.think({ ...JOB, board: b, color: side, ko: st.ko, before, moves: k, visits: 7 }, game);
      marks.push(
        `${r.move} ${r.rate.toFixed(3)} ${r.lead.toFixed(2)} ${r.resign ? 'gives up ' : ''}${hash.copy().digest('hex').slice(0, 8)}`,
      );
    }
    was = [l, ...was].slice(0, 2);
    let p = 0;
    for (let q = 0; q < 20 && !p && k % 17 !== 16; q++) {
      const m = nine.POINTS[draw(81)];
      const n = b.slice();
      const u = { ko: st.ko };
      if (nine.put(n, m, side, u) >= 0) {
        p = m;
        b = n;
        st = u;
      }
    }
    if (!p) st = { ko: 0 };
    before = [p, ...before].slice(0, 5);
    side = 3 - side;
  }
  return [shown, ...marks];
}

const kept = new URL('./recorded-net.json', import.meta.url);
const games = () => [1, 2, 3].map(wander);
if (process.env.RECORD) fs.writeFileSync(kept, JSON.stringify(games(), null, 1) + '\n');
test('in the recorded games it sees and thinks what it did', () => assert.deepEqual(games(), JSON.parse(fs.readFileSync(kept, 'utf8'))));
