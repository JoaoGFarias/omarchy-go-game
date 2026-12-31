// The strong computer player: a small KataGo network judges each position, and a search follows the moves it likes.
// Self-contained, like goCore: the page hands this function's own text to the thread the computer thinks in.
// calc(size, inputs, globals) runs the network and returns its outputs: see netCalc, below, and net.rs.
export function goNet(core, calc, now = Date.now) {
  const { N, W, POINTS, put, liberties, groupAt, area, lift, deadStones } = core;
  const PLANES = 22;
  const AREA = 361;
  const NEAR = p => [p - W, p + W, p - 1, p + 1];

  // Whether the group at p can be chased down in a ladder. escaping: its own side is to move.
  function caught(board, point, ko, escaping) {
    const libs = liberties(board, point, 3);
    const own = board[point];
    if (!escaping) return libs < 2 || (libs < 3 && chases(board, point, ko, true).length > 0);
    if (ko) return false; // chased, it has one liberty left
    const ways = new Set();
    // Stryker disable ConditionalExpression,LogicalOperator: moves that don't help it are tried in vain, which only takes longer
    for (const q of groupAt(board, point))
      for (const o of NEAR(q))
        if (board[o] === 0) ways.add(o);
        else if (board[o] === 3 - own && liberties(board, o, 2) === 1)
          ways.add(
            groupAt(board, o)
              .flatMap(NEAR)
              .find(e => board[e] === 0),
          );
    // Stryker restore ConditionalExpression,LogicalOperator
    return [...ways].every(m => {
      const next = board.slice();
      const state = {};
      return put(next, m, own, state) < 0 || caught(next, point, state.ko, false);
    });
  }
  // The moves that start such a chase on a group with two liberties. Further on in one, a ko lets the group get away.
  function chases(board, point, ko, further) {
    const ways = new Set();
    for (const q of groupAt(board, point)) for (const o of NEAR(q)) ways.add(o); // a point that is taken can't be played, which put() sees to
    return [...ways].filter(m => {
      const next = board.slice();
      const state = { ko };
      return put(next, m, 3 - board[point], state) >= 0 && caught(next, point, further ? state.ko : 0, true);
    });
  }
  // Every stone that can be chased down, and the moves that do it to `side`'s enemies.
  function ladders(board, ko, side) {
    const stones = [];
    const moves = [];
    const done = new Set();
    for (const point of POINTS) {
      if (!board[point] || done.has(point)) continue;
      const group = groupAt(board, point);
      const libs = liberties(board, point, 3);
      // Stryker disable CallExpression: looking at a group once for each of its stones only takes longer
      for (const q of group) done.add(q);
      // Stryker restore CallExpression
      const ways = libs === 2 ? chases(board, point, ko) : [];
      if (ways.length || (libs === 1 && caught(board, point, 0, true))) {
        stones.push(...group);
        if (board[point] !== side) moves.push(...ways);
      }
    }
    return { stones, moves };
  }

  // The network's view of a position. before: up to five moves, latest first. was: the ladders one and two moves ago.
  const inputs = new Float32Array(N * N * PLANES);
  const globals = new Float32Array(19);
  const index = p => (Math.floor(p / W) - 1) * N + (p % W) - 1;
  function look(at, komi) {
    const { b, side, ko, before, was, banned } = at;
    const set = (p, plane) => {
      inputs[index(p) * PLANES + plane] = 1;
    };
    const bonus = side === 1 ? -komi : komi;
    inputs.fill(0);
    globals.fill(0);
    const { own } = area(b);
    for (const p of POINTS) {
      set(p, 0);
      if (b[p]) {
        set(p, b[p] === side ? 1 : 2);
        const libs = liberties(b, p, 4);
        if (libs < 4) set(p, 2 + libs);
      }
      if (own[p]) set(p, (own[p] === 1) === (side === 1) ? 18 : 19);
    }
    for (const p of [ko, ...banned]) set(p, 6); // a ko of 0, none, falls outside the inputs
    before.forEach((p, k) => {
      if (p) set(p, 9 + k);
      else globals[k] = 1;
    });
    at.ladders ??= ladders(b, ko, side);
    for (const p of at.ladders.stones) set(p, 14);
    for (const p of at.ladders.moves) set(p, 17);
    [0, 1].forEach(k => {
      for (const p of (was[k] ?? was[0] ?? at.ladders).stones) set(p, 15 + k);
    });
    globals[5] = bonus / 20;
    globals[6] = 1;
    globals[7] = 0.5;
    globals[14] = before[0] === 0 ? 1 : 0;
    globals[18] = Math.abs(((((bonus + 0.5) % 2) + 2) % 2) - 1) - 0.5; // a wave: up to a half, down to minus a half, and back
    return calc(N, inputs, globals);
  }
  // What the network says, for the side to move: how likely each legal move is, 0 being a pass; how good the
  // position is, from -1 lost to 1 won; how many points ahead; and who will own each point, 1 for black.
  function judge(at, komi) {
    const o = look(at, komi);
    const [win, loss] = [Math.exp(o[723]), Math.exp(o[724])];
    const own = new Float32Array(W * W);
    const lead = o[728] * 20;
    const moves = [{ p: 0, prior: Math.exp(o[722]) }];
    const mine = v => (at.side === 1 ? v : -v);
    for (const p of POINTS) {
      own[p] = mine(Math.tanh(o[AREA + index(p)]));
      if (at.banned.includes(p)) continue;
      const b = at.b.slice();
      const st = { ko: at.ko };
      if (put(b, p, at.side, st) >= 0) moves.push({ p, prior: Math.exp(o[index(p)]), b, ko: st.ko });
    }
    const sum = moves.reduce((all, m) => all + m.prior, 0);
    for (const m of moves) m.prior /= sum;
    return { moves, own, lead, value: worth((win - loss) / (win + loss), lead) };
  }
  // Mostly about winning, and a little about by how much, so that it plays on properly when all is won or lost.
  const worth = (win, lead) => 0.9 * win + 0.1 * Math.tanh(lead / N);

  // Two passes end the game: the dead stones come off and the points are counted.
  function counted(at, own, komi) {
    const black = area(lift(at.b, deadStones(at.b, own))).sum - komi;
    const lead = at.side === 1 ? black : -black;
    return worth(Math.sign(lead), lead);
  }

  // Looks at a position and adds its moves to the tree. Returns how good it is for the side to move.
  function open(node, komi) {
    const { moves, own, value, lead } = judge(node.at, komi);
    node.own = own;
    node.lead = lead;
    if (node.at.before[0] === 0 && node.at.before[1] === 0) return counted(node.at, own, komi);
    node.kids = moves.map(({ p, prior, b, ko }) => ({ p, prior, n: 0, w: 0, b, ko }));
    return value;
  }
  // Stryker disable ArrayDeclaration: only points on the board are looked up in banned
  const follow = (at, { p, b, ko }) => ({
    b: b ?? at.b,
    side: 3 - at.side,
    ko: ko ?? 0,
    before: [p, ...at.before].slice(0, 5),
    was: [at.ladders, ...at.was],
    banned: [],
  });

  // Stryker restore ArrayDeclaration
  // The computer's move. Each round follows the most promising moves down to a new position and has the network judge it.
  // Stops after `visits` rounds, two or more, or `ms` milliseconds. before: the moves so far, latest first, up to five;
  // none, to have a finished game looked at for dead stones.
  function think({ board, color, ko, before, komi, banned, moves, visits, ms }, seed) {
    const end = now() + ms;
    const root = { at: { b: board, side: color, ko, before, was: [], banned }, n: 0, w: 0 };
    const own = new Float32Array(W * W);
    let runs = 0;
    let lead = 0;
    while (runs < visits && (runs < 2 || now() < end)) {
      const line = [root];
      let node = root;
      while (node.kids) {
        const reach = 1.1 * Math.sqrt(node.n);
        const seen = node.kids.reduce((sum, k) => (k.n ? sum + k.prior : sum), 0);
        const hope = -node.w / node.n - 0.2 * Math.sqrt(seen);
        let top = -Infinity;
        let next;
        for (const k of node.kids) {
          const v = (k.n ? k.w / k.n : hope) + (reach * k.prior) / (1 + k.n);
          if (v > top) {
            top = v;
            next = k;
          }
        }
        next.at ??= follow(node.at, next);
        line.push(next);
        node = next;
      }
      let value = (node.at.done ??= open(node, komi)); // only a finished game is come back to
      for (const p of POINTS) own[p] += node.own[p];
      lead += node.at.side === color ? node.lead : -node.lead;
      runs++;
      for (const at of line.reverse()) {
        at.n++;
        at.w -= value;
        value = -value;
      } // w is from the view of whoever moved here
    }
    for (const p of POINTS) own[p] /= runs;
    // Early on, any move it likes nearly as much will do, so that games differ.
    const most = Math.max(...root.kids.map(k => k.n));
    const fine = root.kids.filter(k => k.n >= most * (moves < N ? 0.6 : 1));
    const best = fine[seed % fine.length];
    const rate = (1 + best.w / best.n) / 2;
    return {
      move: best.p,
      rate,
      own: [...own],
      runs,
      lead: lead / runs,
      dead: deadStones(board, own),
      resign: Math.floor(rate * 25) === 0 && moves > Math.floor(N * N * 0.35),
    };
  }
  return { ladders, look, judge, index, think };
}

// Unpacks the network (scripts/pack-net.mjs packs it) and starts the program that runs it. Both come as base64 text.
export function netCalc(program, numbers) {
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const run = new WebAssembly.Instance(new WebAssembly.Module(bytes(program))).exports;
  const from = bytes(numbers);
  const view = new DataView(from.buffer);
  const floats = (at, n) => new Float32Array(run.memory.buffer, at, n);
  const to = floats(run.weights(), 1100000);
  let at = 0;
  let i = 0;
  while (at < from.length) {
    // A part is a count and that many numbers; or, if the count is negative, filters: eight scales, then a byte a number.
    const count = view.getInt32(at, true);
    at += 4;
    // Stryker disable EqualityOperator: no part is empty
    if (count > 0) for (let k = 0; k < count; k++, at += 4) to[i++] = view.getFloat32(at, true);
    else {
      // Stryker restore EqualityOperator
      const scales = Array.from({ length: 8 }, (_, k) => view.getFloat32(at + 4 * k, true));
      at += 32;
      for (let k = 0; k < -count; k++) to[i++] = view.getInt8(at++) * scales[k % 8];
    }
  }
  return (size, inputs, globals) => {
    floats(run.input(), inputs.length).set(inputs);
    floats(run.global(), 19).set(globals);
    run.eval(size);
    return floats(run.output(), 730);
  };
}
