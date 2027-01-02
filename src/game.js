// ---- Go ------------------------------------------------------------------------------------------
const SIDE_CSS = ['#' + INK.getHexString(), '#' + PALE.getHexString()];
const tallyKey = () => `${opt.size}-${opt.level}`;
const showExtra = () =>
  goodRow(
    'sizes',
    SIZES.map(n => `${n} × ${n}`),
    opt.size,
    n => choose('size', n),
  );
const extraInput = key => {
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return false;
  choose('size', clamp(opt.size + (key === 'ArrowUp' ? 1 : -1), 0, 2));
  return true;
};

const NET = ['@file net.wasm', '@file net.bin'];
const nets = {};
let calc;
// Jobs with `visits` go to the network, and the rest to the player that plays games out, which also stands in where the network can't run.
function work(job) {
  const quick = job.brief ? { ms: 120 } : {};
  const core = coreFor(job.size);
  if (job.visits)
    try {
      calc ??= netCalc(...NET);
      return (nets[job.size] ??= goNet(core, calc)).think({ ...job, ...quick }, job.seed);
    } catch (e) {
      if (!(e instanceof WebAssembly.CompileError)) throw e;
    }
  return core.think({ playouts: 1e9, ...job, ...quick }, job.seed);
}

const threadSource = () =>
  `${goCore}\n${goNet}\n${netCalc}\nconst cores = {}, coreFor = n => cores[n] ??= goCore(n), NET = ${JSON.stringify(NET)}, nets = {}; let calc;\n${work}`;
const EFFORT = [
  { playouts: 90, ms: 1500 },
  { playouts: 1500, ms: 2500 },
  { visits: 2, ms: 4000 },
  { visits: 1e9, ms: 4000 },
];
const ADVICE = { visits: 200, ms: 1500 };
let game = null;
let core;
let at = { x: 5, y: 5 };
let board = null;
let stones;
let ghost;
let ringMark;
let lands;
let hintMark;
let markBox;
let drop = null;
let gone = [];
let marks = null;
let hint = null;
let estimate = false;
let lifted = false; // the count is settled: the dead stones have left the board
let dirty = true;
let bowls = [];
const matrix = new THREE.Matrix4();
const upright = new THREE.Quaternion();
const vector = new THREE.Vector3();
const scale = new THREE.Vector3();
const last = a => a[a.length - 1];
const cell = () => 9.4 / (game.size + 0.4);
const spot = p => [((p % core.W) - (game.size + 1) / 2) * cell(), (Math.floor(p / core.W) - (game.size + 1) / 2) * cell()];
const here = () => at.y * core.W + at.x;
let stoneM;
function build() {
  buildTable(9.4);
  buildGlow(0.35, 0.8);
  candle(-6.7, -4, 1.2);
  candle(6.7, -4.2, 0.75);
  stoneM = [
    new THREE.MeshStandardMaterial({ color: mix(INK, PALETTE.muted, 0.12), roughness: 0.28 }),
    new THREE.MeshStandardMaterial({ color: PALE, roughness: 0.3 }),
  ];
  const lens = new THREE.SphereGeometry(0.48, 30, 18);
  lens.scale(1, 0.42, 1);
  stones = stoneM.map(m => {
    const s = new THREE.InstancedMesh(lens, m, 420);
    s.castShadow = s.receiveShadow = true;
    s.frustumCulled = false;
    scene.add(s);
    return s;
  });
  ghost = stoneM.map(m => {
    const k = m.clone();
    k.transparent = true;
    k.opacity = 0.55;
    const s = put(scene, lens, k, 0, 0, 0, false);
    s.visible = false;
    return s;
  });
  const land = new THREE.BoxGeometry(0.36, 0.05, 0.36);
  lands = [INK, PALE].map(c => {
    const s = new THREE.InstancedMesh(land, glowing(c), 420);
    s.count = 0;
    s.frustumCulled = false;
    scene.add(s);
    return s;
  });
  ringMark = put(scene, new THREE.RingGeometry(0.17, 0.25, 32), glowing(PALETTE.red), 0, 0, 0, false);
  hintMark = put(scene, new THREE.RingGeometry(0.34, 0.46, 32), glowing(PALETTE.green), 0, 0, 0, false);
  markBox = put(scene, new THREE.RingGeometry(0.62, 0.72, 4, 1, Math.PI / 4), glowing(PALETTE.accent), 0, 0, 0, false);
  for (const m of [ringMark, hintMark, markBox]) {
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
  }
  const bowl = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.6, 0],
      [0.95, 0.3],
      [1, 0.62],
      [0.86, 0.86],
      [0.78, 0.84],
      [0.86, 0.6],
      [0.8, 0.5],
      [0, 0.5],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    48,
  );
  const wood = matte(mix(WOOD, '#000000', 0.42), 0.45);
  for (const side of [0, 1]) {
    const x = side ? -6.4 : 6.4;
    const z = side ? -0.9 : 1.9;
    put(scene, bowl, wood, x, -0.5, z);
    for (let i = 0; i < 16; i++) {
      const s = put(
        scene,
        lens,
        stoneM[side],
        x + Math.cos(i * 2.4) * 0.16 * Math.sqrt(i),
        0.12 + (16 - i) * 0.012,
        z + Math.sin(i * 2.4) * 0.16 * Math.sqrt(i),
      );
      s.scale.setScalar(0.62);
    }
    const lid = put(scene, new THREE.CylinderGeometry(0.85, 0.7, 0.12, 40), wood, x + (side ? -0.1 : 0.1), -0.44, z + 2.1);
    lid.receiveShadow = true;
    bowls.push([lid.position.x, lid.position.z]);
  }
}

function buildBoard() {
  if (board?.userData.size === game.size) return;
  if (board) {
    scene.remove(board);
    board.traverse(o => {
      o.geometry?.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }
  board = new THREE.Group();
  board.userData.size = game.size;
  scene.add(board);
  const lines = game.size;
  const ink = '#' + mix(INK, WOOD, 0.12).getHexString();
  const top = canvasTexture(2048, (x, s) => {
    grain(x, s, WOOD, 150);
    const u = s / 9.8;
    const gap = cell() * u;
    const edge = s / 2 - ((lines - 1) / 2) * gap;
    x.strokeStyle = x.fillStyle = ink;
    for (let i = 0; i < lines; i++) {
      x.lineWidth = i % (lines - 1) ? 3.5 : 7;
      x.beginPath();
      x.moveTo(edge + i * gap, edge);
      x.lineTo(edge + i * gap, edge + (lines - 1) * gap);
      x.moveTo(edge, edge + i * gap);
      x.lineTo(edge + (lines - 1) * gap, edge + i * gap);
      x.stroke();
    }
    const e = lines === 9 ? 2 : 3;
    const m = (lines - 1) / 2;
    const f = lines - 1 - e;
    const star =
      lines === 19
        ? [e, m, f].flatMap(a => [e, m, f].map(b => [a, b]))
        : [
            [e, e],
            [e, f],
            [f, e],
            [f, f],
            [m, m],
          ];
    for (const [a, b] of star) {
      x.beginPath();
      x.arc(edge + a * gap, edge + b * gap, lines === 19 ? 10 : 13, 0, 7);
      x.fill();
    }
  });
  put(board, new THREE.BoxGeometry(9.8, 0.5, 9.8), matte(mix(WOOD, '#000000', 0.25)), 0, -0.255, 0);
  const face = put(board, new THREE.PlaneGeometry(9.8, 9.8), new THREE.MeshStandardMaterial({ map: top, roughness: 0.6 }), 0, 0, 0);
  face.rotation.x = -Math.PI / 2;
  face.castShadow = false;
}

function resized() {
  fitCamera(14.2, 10.2, { tilt: 1.08, target: [0, 0, 0.1], margin: 0.87 });
  fitPixels();
  shadows(true);
}

const meta = () => ({ size: game.size, two: game.two, level: game.level, me: game.me });
const goodSave = restore;
const keep = () => {
  if (!FIXED_SEED) saved.set('state', { ...meta(), list: game.list });
};

function layout() {
  drop = null;
  gone = [];
  dirty = true;
}

function reset() {
  hush();
  scenes = [];
  const old = savedGame();
  const fresh_ = begin({ size: SIZES[clamp(opt.size | 0, 0, 2)], two: opt.two, level: opt.level, me: opt.side });
  game = (!fresh && old) || fresh_;
  core = coreFor(game.size);
  fresh = false;
  score = 0;
  hint = marks = null;
  estimate = lifted = false;
  at = { x: (game.size + 1) / 2, y: (game.size + 1) / 2 };
  lastPointer.copy(pointer);
  buildBoard();
  layout();
  showChoices(old);
  if (game.passes > 1) count();
}

const mine = () => game.two || game.turn === game.me || !!game.counting;

// ---- Sound: slate and shell on wood -------------------------------------------------------------
const SOUND_KINDS = { effects: 5, surroundings: 5, music: 5 };
const SOUND_SAMPLES = { effects: () => knockOn('stone', { volume: 0.36 }) };
// A garden behind a paper wall.
const GARDEN = [
  { kind: 'hiss', low: 420, high: 90, volume: 0.0045, sway: [2, 0.8] }, // a little wind
  { kind: 'hiss', low: 2800, high: 1100, volume: 0.0008, sway: [5, 0.95] }, // leaves, when it rises
  { kind: 'drops', times: 5, tone: [700, 1300], decay: 45, volume: 0.016 }, // water into a basin, now and then
];
// On 19 lines the harp rests after every other beat: long games tire of it. The shared drone then ends before the next one
// begins, so a longer one of the same notes lies under it: [low, high] in semitones, for each of the four phrases.
const DRONES = [
  [0, 9],
  [0, 9],
  [7, 16],
  [9, 19],
];
function goMusic(on) {
  const was = score_.next;
  const beat = score_.beat;
  music(98, [0, 2, 4, 7, 9], false, on);
  if (game.size !== 19 || !(score_.next > was)) return;
  if (beat % 16 === 0 && score_.beat > beat)
    DRONES[(beat >> 4) % 4].forEach((k, i) => pluck(score_.next - 0.4, 49 * 2 ** (k / 12), 11, i ? 0.02 : 0.045, 'sine'));
  if (score_.beat % 2 === 0) score_.next += 0.4;
}
// A bowl and its lid: Black's on the right, White's on the left.
const bowlSide = side => (side ? -0.6 : 0.6);

// A stone is laid: slate a little lower than shell, both lower near the middle of the board, and from their side of it.
function clack(point, color) {
  const [x, z] = spot(point);
  const out = clamp(Math.hypot(x, z) / (((game.size - 1) / 2) * cell()), 0, 1);
  knockOn('stone', { volume: 0.36, pitch: (color ? 1 : 0.88) * (0.9 + 0.12 * out), pan: x / 8 });
}

// Captured stones drop into the lid of whoever took them, one by one and never twice alike.
function intoLid(count, side) {
  let wait = 0.08;
  for (let i = 0; i < Math.min(count, 7); i++) {
    knockOn('stone', { volume: 0.15 + Math.random() * 0.12, pitch: 1.05 + Math.random() * 0.3, pan: bowlSide(side), wait });
    wait += 0.04 + Math.random() * 0.05;
  }
}

// Whoever passes lays a stone on the rim of the bowl.
function onRim(side) {
  knockOn('wood', { volume: 0.23, pitch: 1.3, pan: bowlSide(side) });
  knockOn('stone', { volume: 0.13, pitch: 0.8, pan: bowlSide(side) });
}

// The count: a stone set down for every ten points, Black's and then White's. The score says the same in figures.
function inTens({ black, white }) {
  const tens = [black, white].map(n => Math.max(1, Math.round(n / 10)));
  const gap = Math.min(0.11, 1.8 / (tens[0] + tens[1]));
  let wait = 0;
  tens.forEach((count, side) => {
    for (let i = 0; i < count; i++, wait += gap)
      knockOn('stone', { volume: 0.13, pitch: side ? 1 : 0.88, pan: bowlSide(side), wait });
    wait += 0.25;
  });
}
function commit(point) {
  const before = game.b;
  const turn = game.turn;
  if (!advance(game, point)) return false;
  hint = marks = null;
  estimate = false;
  keep();
  dirty = true;
  if (!point) {
    onRim(turn);
    herald(say('passes', { who: SIDES[turn] }));
    if (game.passes > 1) step(0.6, null, count);
    else step(0.3);
    return true;
  }
  const lost = core.POINTS.filter(q => before[q] && !game.b[q]);
  tell(say(lost.length ? 'took' : 'placed', { who: SIDES[turn], at: name(point), n: lost.length }));
  drop = { p: point, y: 1 };
  for (const q of lost) gone.push({ q, color: before[q], t: 0, wait: true });
  step(
    0.14,
    k => {
      drop.y = 1 - k * k;
      dirty = true;
    },
    () => {
      drop = null;
      dirty = true;
      clack(point, turn);
      for (const s of gone) s.wait = false;
      if (lost.length) {
        shake = Math.min(0.3, 0.08 + lost.length * 0.03);
        intoLid(lost.length, turn);
      }
    },
  );
  step(lost.length ? 0.3 : 0.04);
  return true;
}

// Two passes end the play. The computer marks the stones it thinks are dead, and the players may change its mind.
const job = effort => ({ ...jobFor(game), seed: 1 + Math.floor(random() * 1e9), ...effort });
function count() {
  game.counting = { dead: null };
  ask({ ...job(ADVICE), passed: false, before: [] }, r => {
    game.counting.dead = new Set(r.dead);
    tallyUp();
    inTens(game.counting.score);
  });
}

function tallyUp() {
  game.counting.score = countUp(game, [...game.counting.dead]);
  marks = game.counting.score.own;
  dirty = true;
}

// The board is seen before the words cover it, with who holds what: as counted, or, when somebody gives up, as it was going.
// After giving up, the look at the board begins once it is known who holds what, however slow the computer: READING at most.
const READING = 8;
let pageAfter = 'over';
let heldSince = null;
const lastMoment = won => {
  pageAfter = won ? 'won' : 'over';
  heldSince = null;
  return game.counting ? 2.2 : game.list.length ? READING : 0;
};

const holds = own => own.map(v => (v > 0.45 ? 1 : v < -0.45 ? -1 : 0));
function showHeld(own) {
  marks = holds(own);
  heldSince = sinceEnd();
  dirty = true;
  noise(0.05, 0.2, 2600);
}

function settle() {
  const { black, white, winner, by } = game.counting.score;
  lifted = true;
  dirty = true;
  if (!calm()) for (const q of game.counting.dead) gone.push({ q, color: game.b[q], t: 0 });
  finish(
    game.two || winner === game.me ? 1 : -1,
    game.two ? winsTitle(winner) : say(winner === game.me ? 'victory' : 'defeat'),
    say('result', { a: SIDES[0], x: tenth(black), b: SIDES[1], y: tenth(white), who: SIDES[winner], by: tenth(by) }),
  );
}

function press(point) {
  if (game.counting) {
    if (!game.counting.dead || !game.b[point]) return;
    const group = core.groupAt(game.b, point);
    const dead = game.counting.dead;
    const was = dead.has(point);
    for (const q of group) was ? dead.delete(q) : dead.add(q);
    tallyUp();
    sound(was ? 520 : 330, 0.08, 'triangle', was ? 640 : 260, 0.12);
    return;
  }
  const t = trial(game, point);
  if (t.why) {
    herald(say(t.why));
    urge(say(t.why));
    sound(150, 0.09, 'triangle', 110, 0.12);
    return;
  }
  commit(point);
}

function undo() {
  const n = undoTo(game);
  if (n < 0) return void sound(150, 0.09, 'triangle', 110, 0.12);
  hush();
  scenes = [];
  game = replay(game.list.slice(0, n), meta());
  hint = marks = null;
  estimate = false;
  layout();
  if (game.list.length) keep();
  else saved.remove_('state');
  sound(400, 0.1, 'triangle', 280, 0.12);
}

function askHint() {
  if (waiting || answer) return;
  ask(job(ADVICE), r => {
    hint = r.move || null;
    if (hint) at = { x: hint % core.W, y: Math.floor(hint / core.W) };
    else herald(say('nothingLeft'));
    sound(880, 0.1, 'triangle', 990, 0.1);
  });
}

function askEstimate() {
  if (estimate) {
    estimate = false;
    marks = null;
    dirty = true;
    return;
  }
  if (waiting || answer) return;
  ask(job(ADVICE), r => {
    estimate = true;
    marks = holds(r.own);
    let lead = -komiFor(game.size);
    for (const p of core.POINTS) lead += r.own[p];
    herald(say('ahead', { who: SIDES[lead > 0 ? 0 : 1], n: Math.max(1, Math.round(Math.abs(lead))) }), 2.6);
    dirty = true;
  });
}

function pass() {
  if (game.counting) {
    if (game.counting.dead) settle();
  } else commit(0);
}

function update(dt) {
  runScenes(dt);
  if (state !== 'playing') return;
  if (wasPressed('info')) return urge(standing());
  if (wasPressed('undo')) return undo();
  hear();
  if (scenes.length || state !== 'playing') return;
  if (!mine()) {
    if (!waiting && !answer)
      ask(job(EFFORT[game.level]), r => {
        if (r.resign) {
          finish(1, say('victory'), say('givesUp', { who: SIDES[game.turn], n: game.list.length }));
          showHeld(r.own);
        } else if (!commit(r.move)) commit(0);
      });
    return;
  }
  if (wasPressed('pass')) return pass();
  if (!game.counting && wasPressed('hint')) return askHint();
  if (!game.counting && wasPressed('estimate')) return askEstimate();
  const dx = (wasPressed('right') ? 1 : 0) - (wasPressed('left') ? 1 : 0);
  const dy = (wasPressed('down') ? 1 : 0) - (wasPressed('up') ? 1 : 0);
  if (dx || dy) {
    at = { x: clamp(at.x + dx, 1, game.size), y: clamp(at.y + dy, 1, game.size) };
    sound(300, 0.02, 'triangle', 300, 0.04);
  }
  const click = wasClicked(0);
  if (pointerMoved() || click) {
    const p = pickPlane(0.05);
    if (p) {
      const x = Math.round(p.x / cell() + (game.size + 1) / 2);
      const y = Math.round(p.z / cell() + (game.size + 1) / 2);
      if (x > 0 && y > 0 && x <= game.size && y <= game.size) {
        at = { x, y };
        if (click) press(here());
      }
    }
  } else if (wasPressed('action')) press(here());
}

// The points as buttons for a screen reader, named as Go players do: a letter, without I, and a number from the bottom.
let told = '';
let counts = false;
const tenth = n => new Intl.NumberFormat(LANG).format(n);
const name = p => 'ABCDEFGHJKLMNOPQRST'[(p % core.W) - 1] + (game.size + 1 - Math.floor(p / core.W));
const standing = () =>
  sentences(
    [
      $('turn').textContent,
      $('count').textContent,
      ...[1, 2].map(s =>
        say('stand', { who: SIDES[s - 1], list: listed(core.POINTS.filter(p => game.b[p] === s).map(name), LANG) || '0' }),
      ),
    ],
    LANG,
  );
// A group and its free points, with a warning when only one is left.
const groupSaid = p => {
  const libs = core.liberties(game.b, p, 999);
  return [say('group', { n: core.groupAt(game.b, p).length }), say('liberties', { n: libs }), libs === 1 ? say('atari') : ''];
};

function readOut() {
  const at_ = here();
  const label = p => {
    if (!game.b[p]) return listed([name(p), say('empty')], LANG);
    const dead = game.counting?.dead?.has(p);
    return listed([name(p), SIDES[game.b[p] - 1], ...(dead ? [say('dead')] : p === at_ ? groupSaid(p) : [])], LANG);
  };
  mirror(say('board'), core.POINTS.map(label), core.POINTS.indexOf(at_), i => {
    if (state !== 'playing' || !mine() || scenes.length) return;
    const p = core.POINTS[i];
    at = { x: p % core.W, y: Math.floor(p / core.W) };
    press(p);
  });
}

const resting = () => state === 'playing' && !dirty && !scenes.length && !gone.length;
function drawStones() {
  const placed = [0, 0];
  const gap = cell();
  const dead = game.counting?.dead;
  const place = (side, p, y, s) => {
    const [x, z] = spot(p);
    matrix.compose(vector.set(x, y + 0.2 * gap * s, z), upright, scale.setScalar(gap * s));
    stones[side].setMatrixAt(placed[side]++, matrix);
  };
  for (const p of core.POINTS)
    if (game.b[p] && !(lifted && dead?.has(p))) place(game.b[p] - 1, p, drop?.p === p ? drop.y : 0, dead?.has(p) ? 0.55 : 1);
  for (const s of gone) place(s.color - 1, s.q, s.wait ? 0 : s.t * 1.6, 1 - s.t);
  game.took.forEach((k, side) => {
    for (let i = 0; i < Math.min(k, 28); i++) {
      const [x, z] = bowls[side];
      const a = i * 2.4;
      const r = 0.13 * Math.sqrt(i);
      matrix.compose(vector.set(x + Math.cos(a) * r, -0.26 + (28 - i) * 0.005, z + Math.sin(a) * r), upright, scale.setScalar(0.5));
      stones[1 - side].setMatrixAt(placed[1 - side]++, matrix);
    }
  });
  stones.forEach((s, i) => {
    s.count = placed[i];
    s.instanceMatrix.needsUpdate = true;
  });
  const m = [0, 0];
  if (marks)
    for (const p of core.POINTS) {
      const o = marks[p];
      if (!o || (game.b[p] && !dead?.has(p) && (game.b[p] === 1) === o > 0)) continue;
      const [x, z] = spot(p);
      const side = o > 0 ? 0 : 1;
      matrix.compose(vector.set(x, game.b[p] && !lifted ? 0.45 * gap : 0.03, z), upright, scale.set(gap, 1, gap));
      lands[side].setMatrixAt(m[side]++, matrix);
    }
  lands.forEach((s, i) => {
    s.count = m[i];
    s.instanceMatrix.needsUpdate = true;
  });
}

let heard = '';
function fadeGone(dt) {
  if (state !== 'paused' && gone.length) {
    for (const s of gone) if (!s.wait) s.t = Math.min(1, s.t + dt * 3.2);
    gone = gone.filter(s => s.t < 1);
    dirty = true;
  }
}

// The stone in hand, the crossing it is over, the last move and the hint.
function drawMarks(dt, point, playing, idle, gap) {
  const [x, z] = spot(point);
  const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
  ghost.forEach((s, side) => {
    s.visible = idle && !game.counting && side === game.turn && !game.b[point];
    s.position.set(x, 0.2 * gap, z);
    s.scale.setScalar(gap);
  });
  markBox.visible = idle;
  markBox.position.set(damp(markBox.position.x, x, 32, dt), game.b[point] ? 0.42 * gap : 0.02, damp(markBox.position.z, z, 32, dt));
  markBox.scale.setScalar(gap);
  const l = last(game.list);
  ringMark.visible = !!l && !scenes.length && !game.counting;
  if (l) {
    const [a, b] = spot(l);
    ringMark.position.set(a, 0.405 * gap, b);
    ringMark.scale.setScalar(gap);
  }
  hintMark.visible = !!hint && idle;
  if (hint) {
    const [a, b] = spot(hint);
    hintMark.position.set(a, 0.43 * gap, b);
    hintMark.scale.setScalar(gap * (1 + 0.15 * pulse));
  }
}

function showTurn(counting, playing) {
  $('turn').hidden = state === 'ending';
  const whose = counting ? say('counting') : say(game.two ? 'turnOf' : mine() ? 'yourTurn' : 'thinks', { who: SIDES[game.turn] });
  put_('turn', whose);
  if (!playing) heard = '';
  else if (heard !== whose) {
    heard = whose;
    tell(whose);
  }
  $('turn').dataset.side = counting ? '' : game.turn;
}

function showTip(counting, idle, point) {
  let tip = '';
  if (state === 'ending') tip = '';
  else if (counting) tip = say(counting.dead ? 'tipDead' : 'tipCount');
  else if (waiting && mine()) tip = say('tipReads');
  else if (idle && game.b[point]) tip = listed(groupSaid(point), LANG);
  put_('tip', tip);
}

// whose turn was last read out
function draw(dt) {
  if (state !== 'playing' && state !== 'paused') hear(); // who holds what, after somebody gave up
  if (state === 'ending' && heldSince !== null && sinceEnd() > heldSince + 2.5) show(pageAfter);
  drawTable(dt);
  fadeGone(dt);
  if (dirty) {
    drawStones();
    dirty = false;
    shadows(true);
  } else shadows(false);
  const playing = state === 'playing';
  const idle = playing && mine() && !scenes.length;
  const gap = cell();
  const point = here();
  goMusic(playing || state === 'title');
  ambience('garden', GARDEN, playing || state === 'title'); // first heard, and made, on the title
  drawMarks(dt, point, playing, idle, gap);
  document.body.classList.toggle('playing', playing || state === 'ending');
  if (heraldTimer > 0 && (heraldTimer -= dt) <= 0) $('herald').classList.remove('show');
  const counting = game.counting;
  showTurn(counting, playing);
  put_(
    'count',
    counting?.score
      ? say('points', { a: SIDES[0], x: tenth(counting.score.black), b: SIDES[1], y: tenth(counting.score.white) })
      : say('taken2', { a: SIDES[0], x: game.took[0], b: SIDES[1], y: game.took[1] }),
  );
  put_('foe', game.two ? say('twoPlayers') : LEVEL_NAMES[game.level]);
  showTip(counting, idle, point);
  if (counts !== !!counting) {
    counts = !!counting;
    fill($('pass'), counting ? 'agree' : 'pass');
  }
  const now = [game.list.length, game.b.join(''), at.x, at.y, idle, counting?.dead?.size].join();
  if (now !== told) {
    told = now;
    readOut();
  }
  $('undo').disabled = state === 'ending';
  $('hint').disabled = $('estimate').disabled = !!counting || !mine() || state === 'ending';
  $('pass').disabled = !idle || (counting && !counting.dead);
}
