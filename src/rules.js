// The rules of Go and its computer player. No drawing in here, so all of it can be tested.
// build.mjs puts this file into index.html without the word `export`.

// Self-contained: the page also hands this function's own text to the thread the computer thinks in.
// A board is a grid with a border: 0 empty, 1 black, 2 white, 3 outside. Points are indexes into it,
// and 0, which is never on the board, stands for a pass.
export function goCore(N, now = Date.now, longest = N * N * 3) {
  const W = N + 2;
  const SIZE = W * W;
  const each = f => Array.from({ length: SIZE }, (_, p) => f(p));
  const POINTS = each(p => p).filter(p => (p % W) % (N + 1) && Math.floor(p / W) % (N + 1)); // not in the first or last column or row
  const NEAR = each(p => [p - W, p + W, p - 1, p + 1]);
  const CORNERS = each(p => [p + W + 1, p + W - 1, p - W + 1, p - W - 1]); // the points beside each point, and diagonal to it
  // Where speed matters, loops count k down over the four in NEAR: that is half again as fast as for...of.
  function empty() {
    const board = new Uint8Array(SIZE).fill(3);
    for (const point of POINTS) board[point] = 0;
    return board;
  }

  // Counts the liberties of the group at p, stopping at `most`. Leaves the group's stones in `group`
  // and the last liberty found in `liberty`.
  const stamp = new Int32Array(SIZE);
  const stack = new Int32Array(SIZE);
  const group = new Int32Array(SIZE);
  let tick = 0;
  let groupSize = 0;
  let liberty = 0;
  function liberties(board, point, most) {
    const color = board[point];
    let found = 0;
    let top = 1;
    // Stryker disable UpdateOperator: any number not used before will do, so counting down is the same
    tick++;
    // Stryker restore UpdateOperator
    groupSize = 0;
    stack[0] = point;
    stamp[point] = tick;
    while (top) {
      const q = stack[--top];
      group[groupSize++] = q;
      const near = NEAR[q];
      for (let k = 4; k--;) {
        const o = near[k];
        if (stamp[o] === tick) continue;
        if (board[o] === 0) {
          stamp[o] = tick;
          liberty = o;
          if (++found === most) return found;
        } else if (board[o] === color) {
          stamp[o] = tick;
          stack[top++] = o;
        }
      }
    }
    return found;
  }
  function groupAt(board, point) {
    liberties(board, point, SIZE);
    return [...group.slice(0, groupSize)];
  }

  // Puts a stone down in place. Returns how many it took, or -1 (and changes nothing) if it isn't
  // allowed. state.ko is the point that can't be played because it would undo the last move.
  function put(board, point, color, state) {
    if (board[point] !== 0 || point === state.ko) return -1;
    board[point] = color;
    let taken = 0;
    let last = 0;
    const near = NEAR[point];
    for (let k = 4; k--;) {
      const o = near[k];
      if (board[o] !== 3 - color || liberties(board, o, 1)) continue;
      for (const q of group.subarray(0, groupSize)) board[q] = 0;
      taken += groupSize;
      last = o;
    }
    if (!liberties(board, point, 1)) {
      board[point] = 0;
      return -1;
    }
    state.ko = taken === 1 && liberties(board, point, 2) === 1 && groupSize === 1 ? last : 0;
    return taken;
  }

  // A point surrounded by one colour that the other could never take, so filling it only hurts.
  function isEye(board, point, color) {
    const near = NEAR[point];
    for (let k = 4; k--;) {
      const c = board[near[k]];
      if (c !== color && c !== 3) return false;
    }
    let edge = 0;
    let lost = 0;
    for (const o of CORNERS[point]) {
      if (board[o] === 3) edge = 1;
      else if (board[o] !== 0 && board[o] !== color) lost++;
    }
    return edge + lost < 2;
  }

  // The score by area, black minus white, before White's bonus: stones, and empty regions that touch one
  // colour only. own: who has each point, 1 black, -1 white, 0 neither.
  function area(board) {
    const own = new Int8Array(SIZE);
    const seen = new Uint8Array(SIZE);
    let sum = 0;
    for (const point of POINTS) {
      if (seen[point]) continue;
      const region = [point];
      let touch = board[point];
      seen[point] = 1;
      if (!board[point])
        for (const q of region)
          for (const o of NEAR[q]) {
            if (board[o] === 0) {
              if (!seen[o]) {
                seen[o] = 1;
                region.push(o);
              }
            } else if (board[o] !== 3) touch |= board[o];
          }
      const whose = [0, 1, -1, 0][touch];
      for (const q of region) own[q] = whose;
      sum += whose * region.length;
    }
    return { sum, own };
  }

  // A copy of the board without the dead stones, ready to be counted.
  function lift(board, dead) {
    const b = board.slice();
    for (const p of dead) b[p] = 0;
    return b;
  }

  // Random numbers from a seed, so the same seed always thinks the same thoughts.
  let dice = 1;
  const rnd = n => {
    dice ^= dice << 13;
    dice ^= dice >>> 17;
    dice ^= dice << 5;
    return (dice >>> 0) % n;
  };

  // Plays a position out with quick moves: save what can be saved, take what hangs, else anywhere but
  // an eye. Ends after two passes, or `longest` turns. first: which colour was first to play each point.
  const free = new Int32Array(SIZE);
  let frees = 0;
  function refill(board) {
    frees = 0;
    for (const point of POINTS) if (!board[point]) free[frees++] = point;
  }
  function reply(board, last, color, state) {
    const near = NEAR[last];
    for (let k = 4; k--;)
      if (board[near[k]] === color && liberties(board, near[k], 2) === 1) {
        const save = liberty;
        if (put(board, save, color, state) !== -1) return save;
      }
    if (board[last] === 3 - color && liberties(board, last, 2) === 1) {
      const take = liberty;
      if (put(board, take, color, state) !== -1) return take;
    }
    return 0;
  }
  function anywhere(board, color, state) {
    while (frees) {
      const j = rnd(frees);
      const point = free[j];
      free[j] = free[--frees];
      if (!isEye(board, point, color) && put(board, point, color, state) !== -1) return point;
    }
    refill(board); // a pass, after which every empty point is worth another look
    return 0;
  }
  function playout(board, color, state, last, first) {
    refill(board);
    for (let turn = 0, passes = 0; turn < longest && passes < 2; turn++) {
      const point = (rnd(10) && reply(board, last, color, state)) || anywhere(board, color, state);
      if (point) {
        passes = 0;
        first[point] ||= color;
      } else {
        passes++;
        state.ko = 0;
      }
      last = point;
      color = 3 - color;
    }
  }

  // The moves worth trying from a position, each with a first guess at how good it is.
  const spare = new Uint8Array(SIZE);
  const GUESS = 12;
  function candidates(board, color, ko, last, banned) {
    const kids = [];
    const stones = POINTS.filter(point => board[point]).length;
    for (const point of POINTS) {
      if (isEye(board, point, color) || banned?.includes(point)) continue;
      spare.set(board);
      const took = put(spare, point, color, { ko });
      if (took === -1) continue;
      const x = point % W;
      const y = Math.floor(point / W);
      const line = Math.min(x, y, N + 1 - x, N + 1 - y);
      let prior = 0.5;
      if (![...NEAR[point], ...CORNERS[point]].some(o => board[o] === 1 || board[o] === 2))
        prior += line === 1 ? -0.35 : line === 2 ? -0.15 : line < 5 && stones < N * 2 ? 0.12 : 0;
      if (last) {
        const far = Math.abs(x - (last % W)) + Math.abs(y - Math.floor(last / W));
        prior += far < 3 ? 0.1 : far < 5 ? 0.04 : 0;
      }
      if (took) prior += 0.25;
      if (liberties(spare, point, 2) === 1) prior -= 0.3;
      kids.push({ p: point, n: 0, w: 0, an: GUESS, aw: GUESS * Math.max(0.05, prior), kids: null });
    }
    return kids;
  }

  // The computer's move, by Monte Carlo tree search: it plays the game out thousands of times and keeps
  // to the moves that win most. Stops after `playouts` games or `ms` milliseconds.
  //   banned: points that would repeat an earlier position. passed: the other side has just passed.
  // own: who tends to end up with each point, from -1 white to 1 black. dead: stones that won't survive.
  function think({ board, color, ko, last, passed, komi, banned, moves, playouts, ms }, seed) {
    dice = seed;
    const end = now() + ms;
    const own = new Float32Array(SIZE);
    const playing = new Uint8Array(SIZE);
    const first = new Uint8Array(SIZE);
    const root = { n: 0, kids: candidates(board, color, ko, last, banned) };
    let runs = 0;
    while (runs < playouts && (runs % 16 || now() < end)) {
      playing.set(board);
      first.fill(0);
      const state = {};
      const line = [root];
      let node = root;
      let side = color;
      let prev = last;
      while (node.kids?.length) {
        const parent = node;
        const eager = 0.12 * Math.sqrt(Math.log(parent.n + 1));
        let top = -1;
        node = parent.kids[0];
        for (const k of parent.kids) {
          const trust = Math.sqrt(500 / (3 * k.n + 500));
          const v = (k.n && ((1 - trust) * k.w) / k.n) + (trust * k.aw) / k.an + eager / Math.sqrt(k.n + 1);
          if (v > top) {
            top = v;
            node = k;
          }
        }
        put(playing, node.p, side, state);
        first[node.p] ||= side;
        line.push(node);
        prev = node.p;
        side = 3 - side;
        if (node.n === 6) node.kids = candidates(playing, side, state.ko, prev);
      }
      playout(playing, side, state, prev, first);
      const { sum, own: whose } = area(playing);
      const winner = Math.sign(sum - komi) === 1 ? 1 : 2;
      for (const p of POINTS) own[p] += whose[p];
      runs++;
      side = color;
      for (const at of line) {
        at.n++;
        if (winner !== side) at.w++; // counted for whoever moved here, the side before
        if (at.kids)
          for (const k of at.kids)
            if (first[k.p] === side) {
              k.an++;
              if (winner === side) k.aw++;
            }
        side = 3 - side;
      }
    }
    for (const p of POINTS) own[p] /= runs || 1;
    const best = root.kids.reduce((a, k) => (k.n > a.n ? k : a), { p: 0, n: 0, w: 0 });
    const rate = best.w / (best.n || 1);
    const dead = deadStones(board, own);
    const ahead = Math.sign(area(lift(board, dead)).sum - komi) === 1 ? 1 : 2;
    const open = new Set(root.kids.map(k => k.p));
    // Pass when nothing is left to play for, or when the other side has passed and the count is already won.
    const settled = moves > N * 2 && POINTS.every(p => !open.has(p) || Math.trunc(own[p] * 1.25));
    const won = passed && moves > N && ahead === color;
    return {
      move: settled || won ? 0 : best.p,
      rate,
      own: [...own],
      runs,
      dead,
      resign: best.n > 0 && Math.floor(rate * 25) === 0 && runs > 300 && moves > Math.floor(N * N * 0.35),
    };
  }
  // Whole groups the playouts nearly always lose.
  function deadStones(board, own) {
    const groups = POINTS.filter(p => board[p])
      .map(p => groupAt(board, p))
      .filter((stones, i, all) => all.findIndex(o => o.includes(stones[0])) === i);
    return groups.filter(stones => stones.reduce((sum, q) => sum + (board[q] === 1 ? own[q] : -own[q]), 0) / stones.length < -0.35).flat();
  }
  const key = b => POINTS.map(p => b[p]).join('');
  return { N, W, POINTS, longest, empty, put, liberties, groupAt, isEye, area, lift, playout, candidates, think, deadStones, key };
}

// A game is its size and its list of moves; everything else follows from playing them through.
// turn is 0 for black, 1 for white.
export const SIZES = [9, 13, 19];
export const komiFor = size => (size === 9 ? 6.5 : 7.5);
const cores = {};
export const coreFor = size => (cores[size] ??= goCore(size));

export function begin({ size, two, level, me }) {
  const b = coreFor(size).empty();
  return {
    size,
    two,
    level,
    me,
    list: [],
    b,
    st: { ko: 0 },
    turn: 0,
    took: [0, 0],
    passes: 0,
    seen: new Set([coreFor(size).key(b)]),
    counting: null,
  };
}

// What a stone at p would do, or why it can't go there: taken, ko, suicide or repeat.
export function trial(game, point, turn = game.turn) {
  const core = coreFor(game.size);
  const board = game.b.slice();
  const state = { ko: game.st.ko };
  if (board[point]) return { why: 'taken' };
  if (point === state.ko) return { why: 'ko' };
  const took = core.put(board, point, turn + 1, state);
  const key = core.key(board);
  if (took < 0) return { why: 'suicide' };
  return game.seen.has(key) ? { why: 'repeat' } : { b: board, st: state, took, key };
}

// Plays p, or passes if it is 0. False, with nothing changed, if it isn't allowed.
export function advance(game, point) {
  if (point === 0) {
    game.passes++;
    game.st = { ko: 0 };
  } else {
    const t = trial(game, point);
    if (t.why) return false;
    game.b = t.b;
    game.st = t.st;
    game.took[game.turn] += t.took;
    game.seen.add(t.key);
    game.passes = 0;
  }
  game.list.push(point);
  game.turn = 1 - game.turn;
  return true;
}

export function replay(list, meta) {
  const game = begin(meta);
  return list.every(p => advance(game, p)) ? game : null;
}

// A saved game, checked move by move, or null if it isn't one worth going back to.
export function restore(saved) {
  if (!SIZES.includes(saved?.size) || !Array.isArray(saved.list) || !saved.list.length) return null;
  return replay(saved.list, {
    size: saved.size,
    two: saved.two ? 1 : 0,
    level: [0, 1, 2, 3].includes(saved.level) ? saved.level : 1,
    me: saved.me ? 1 : 0,
  });
}

// How many moves are left after taking one back: against the computer, back to the player's own turn. -1 if there is nothing to take back.
export function undoTo(game) {
  const back = game.list.length - 1;
  return game.two || back % 2 === game.me ? back : back - 1 < 0 ? -1 : back - 1;
}

// Everything the computer needs to think about a game.
export const jobFor = game => ({
  size: game.size,
  board: game.b,
  color: game.turn + 1,
  ko: game.st.ko,
  last: game.list.at(-1) ?? 0,
  before: game.list.slice(-5).reverse(),
  passed: game.passes > 0,
  komi: komiFor(game.size),
  moves: game.list.length,
  banned: coreFor(game.size).POINTS.filter(p => trial(game, p).why === 'repeat'),
});

// The count at the end: points for each side, whose each point is, who won, and by how much.
export function countUp(game, dead) {
  const core = coreFor(game.size);
  const { own } = core.area(core.lift(game.b, dead));
  const black = own.filter(o => o === 1).length;
  const white = own.filter(o => o === -1).length + komiFor(game.size);
  return { own, black, white, winner: Math.sign(black - white) === 1 ? 0 : 1, by: Math.abs(black - white) };
}
