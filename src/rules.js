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
    const b = new Uint8Array(SIZE).fill(3);
    for (const p of POINTS) b[p] = 0;
    return b;
  }

  // Counts the liberties of the group at p, stopping at `most`. Leaves the group's stones in `group`
  // and the last liberty found in `liberty`.
  const stamp = new Int32Array(SIZE);
  const stack = new Int32Array(SIZE);
  const group = new Int32Array(SIZE);
  let tick = 0;
  let groupSize = 0;
  let liberty = 0;
  function liberties(b, p, most) {
    const color = b[p];
    let found = 0;
    let top = 1;
    // Stryker disable UpdateOperator: any number not used before will do, so counting down is the same
    tick++;
    // Stryker restore UpdateOperator
    groupSize = 0;
    stack[0] = p;
    stamp[p] = tick;
    while (top) {
      const q = stack[--top];
      group[groupSize++] = q;
      const near = NEAR[q];
      for (let k = 4; k--;) {
        const o = near[k];
        if (stamp[o] === tick) continue;
        if (b[o] === 0) {
          stamp[o] = tick;
          liberty = o;
          if (++found === most) return found;
        } else if (b[o] === color) {
          stamp[o] = tick;
          stack[top++] = o;
        }
      }
    }
    return found;
  }
  function groupAt(b, p) {
    liberties(b, p, SIZE);
    return [...group.slice(0, groupSize)];
  }

  // Puts a stone down in place. Returns how many it took, or -1 (and changes nothing) if it isn't
  // allowed. st.ko is the point that can't be played because it would undo the last move.
  function put(b, p, color, st) {
    if (b[p] !== 0 || p === st.ko) return -1;
    b[p] = color;
    let taken = 0;
    let last = 0;
    const near = NEAR[p];
    for (let k = 4; k--;) {
      const o = near[k];
      if (b[o] !== 3 - color || liberties(b, o, 1)) continue;
      for (const q of group.subarray(0, groupSize)) b[q] = 0;
      taken += groupSize;
      last = o;
    }
    if (!liberties(b, p, 1)) {
      b[p] = 0;
      return -1;
    }
    st.ko = taken === 1 && liberties(b, p, 2) === 1 && groupSize === 1 ? last : 0;
    return taken;
  }

  // A point surrounded by one colour that the other could never take, so filling it only hurts.
  function isEye(b, p, color) {
    const near = NEAR[p];
    for (let k = 4; k--;) {
      const c = b[near[k]];
      if (c !== color && c !== 3) return false;
    }
    let edge = 0;
    let lost = 0;
    for (const o of CORNERS[p]) {
      if (b[o] === 3) edge = 1;
      else if (b[o] !== 0 && b[o] !== color) lost++;
    }
    return edge + lost < 2;
  }

  // The score by area, black minus white, before White's bonus: stones, and empty regions that touch one
  // colour only. own: who has each point, 1 black, -1 white, 0 neither.
  function area(b) {
    const own = new Int8Array(SIZE);
    const seen = new Uint8Array(SIZE);
    let sum = 0;
    for (const p of POINTS) {
      if (seen[p]) continue;
      const region = [p];
      let touch = b[p];
      seen[p] = 1;
      if (!b[p])
        for (const q of region)
          for (const o of NEAR[q]) {
            if (b[o] === 0) {
              if (!seen[o]) {
                seen[o] = 1;
                region.push(o);
              }
            } else if (b[o] !== 3) touch |= b[o];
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
  let s = 1;
  const rnd = n => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) % n;
  };

  // Plays a position out with quick moves: save what can be saved, take what hangs, else anywhere but
  // an eye. Ends after two passes, or `longest` turns. first: which colour was first to play each point.
  const free = new Int32Array(SIZE);
  let frees = 0;
  function refill(b) {
    frees = 0;
    for (const p of POINTS) if (!b[p]) free[frees++] = p;
  }
  function reply(b, last, color, st) {
    const near = NEAR[last];
    for (let k = 4; k--;)
      if (b[near[k]] === color && liberties(b, near[k], 2) === 1) {
        const save = liberty;
        if (put(b, save, color, st) !== -1) return save;
      }
    if (b[last] === 3 - color && liberties(b, last, 2) === 1) {
      const take = liberty;
      if (put(b, take, color, st) !== -1) return take;
    }
    return 0;
  }
  function anywhere(b, color, st) {
    while (frees) {
      const j = rnd(frees);
      const p = free[j];
      free[j] = free[--frees];
      if (!isEye(b, p, color) && put(b, p, color, st) !== -1) return p;
    }
    refill(b); // a pass, after which every empty point is worth another look
    return 0;
  }
  function playout(b, color, st, last, first) {
    refill(b);
    for (let turn = 0, passes = 0; turn < longest && passes < 2; turn++) {
      const p = (rnd(10) && reply(b, last, color, st)) || anywhere(b, color, st);
      if (p) {
        passes = 0;
        first[p] ||= color;
      } else {
        passes++;
        st.ko = 0;
      }
      last = p;
      color = 3 - color;
    }
  }

  // The moves worth trying from a position, each with a first guess at how good it is.
  const spare = new Uint8Array(SIZE);
  const GUESS = 12;
  function candidates(b, color, ko, last, banned) {
    const kids = [];
    const stones = POINTS.filter(p => b[p]).length;
    for (const p of POINTS) {
      if (isEye(b, p, color) || banned?.includes(p)) continue;
      spare.set(b);
      const took = put(spare, p, color, { ko });
      if (took === -1) continue;
      const x = p % W;
      const y = Math.floor(p / W);
      const line = Math.min(x, y, N + 1 - x, N + 1 - y);
      let prior = 0.5;
      if (![...NEAR[p], ...CORNERS[p]].some(o => b[o] === 1 || b[o] === 2))
        prior += line === 1 ? -0.35 : line === 2 ? -0.15 : line < 5 && stones < N * 2 ? 0.12 : 0;
      if (last) {
        const far = Math.abs(x - (last % W)) + Math.abs(y - Math.floor(last / W));
        prior += far < 3 ? 0.1 : far < 5 ? 0.04 : 0;
      }
      if (took) prior += 0.25;
      if (liberties(spare, p, 2) === 1) prior -= 0.3;
      kids.push({ p, n: 0, w: 0, an: GUESS, aw: GUESS * Math.max(0.05, prior), kids: null });
    }
    return kids;
  }

  // The computer's move, by Monte Carlo tree search: it plays the game out thousands of times and keeps
  // to the moves that win most. Stops after `playouts` games or `ms` milliseconds.
  //   banned: points that would repeat an earlier position. passed: the other side has just passed.
  // own: who tends to end up with each point, from -1 white to 1 black. dead: stones that won't survive.
  function think({ board, color, ko, last, passed, komi, banned, moves, playouts, ms }, seed) {
    s = seed;
    const end = now() + ms;
    const own = new Float32Array(SIZE);
    const b = new Uint8Array(SIZE);
    const first = new Uint8Array(SIZE);
    const root = { n: 0, kids: candidates(board, color, ko, last, banned) };
    let runs = 0;
    while (runs < playouts && (runs % 16 || now() < end)) {
      b.set(board);
      first.fill(0);
      const st = {};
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
        put(b, node.p, side, st);
        first[node.p] ||= side;
        line.push(node);
        prev = node.p;
        side = 3 - side;
        if (node.n === 6) node.kids = candidates(b, side, st.ko, prev);
      }
      playout(b, side, st, prev, first);
      const { sum, own: whose } = area(b);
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
export function trial(n, p, turn = n.turn) {
  const core = coreFor(n.size);
  const b = n.b.slice();
  const st = { ko: n.st.ko };
  if (b[p]) return { why: 'taken' };
  if (p === st.ko) return { why: 'ko' };
  const took = core.put(b, p, turn + 1, st);
  const key = core.key(b);
  if (took < 0) return { why: 'suicide' };
  return n.seen.has(key) ? { why: 'repeat' } : { b, st, took, key };
}

// Plays p, or passes if it is 0. False, with nothing changed, if it isn't allowed.
export function advance(n, p) {
  if (p === 0) {
    n.passes++;
    n.st = { ko: 0 };
  } else {
    const t = trial(n, p);
    if (t.why) return false;
    n.b = t.b;
    n.st = t.st;
    n.took[n.turn] += t.took;
    n.seen.add(t.key);
    n.passes = 0;
  }
  n.list.push(p);
  n.turn = 1 - n.turn;
  return true;
}

export function replay(list, meta) {
  const n = begin(meta);
  return list.every(p => advance(n, p)) ? n : null;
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
export function undoTo(n) {
  const back = n.list.length - 1;
  return n.two || back % 2 === n.me ? back : back - 1 < 0 ? -1 : back - 1;
}

// Everything the computer needs to think about a game.
export const jobFor = n => ({
  size: n.size,
  board: n.b,
  color: n.turn + 1,
  ko: n.st.ko,
  last: n.list.at(-1) ?? 0,
  before: n.list.slice(-5).reverse(),
  passed: n.passes > 0,
  komi: komiFor(n.size),
  moves: n.list.length,
  banned: coreFor(n.size).POINTS.filter(p => trial(n, p).why === 'repeat'),
});

// The count at the end: points for each side, whose each point is, who won, and by how much.
export function countUp(n, dead) {
  const core = coreFor(n.size);
  const { own } = core.area(core.lift(n.b, dead));
  const black = own.filter(o => o === 1).length;
  const white = own.filter(o => o === -1).length + komiFor(n.size);
  return { own, black, white, winner: Math.sign(black - white) === 1 ? 0 : 1, by: Math.abs(black - white) };
}
