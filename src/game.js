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
let g = null;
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
let dirty = true;
let bowls = [];
const T4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const SC = new THREE.Vector3();
const last = a => a[a.length - 1];
const cell = () => 9.4 / (g.size + 0.4);
const spot = p => [((p % core.W) - (g.size + 1) / 2) * cell(), (Math.floor(p / core.W) - (g.size + 1) / 2) * cell()];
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
  if (board?.userData.size === g.size) return;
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
  board.userData.size = g.size;
  scene.add(board);
  const N = g.size;
  const ink = '#' + mix(INK, WOOD, 0.12).getHexString();
  const top = canvasTexture(2048, (x, s) => {
    grain(x, s, WOOD, 150);
    const u = s / 9.8;
    const c = cell() * u;
    const o = s / 2 - ((N - 1) / 2) * c;
    x.strokeStyle = x.fillStyle = ink;
    for (let i = 0; i < N; i++) {
      x.lineWidth = i % (N - 1) ? 3.5 : 7;
      x.beginPath();
      x.moveTo(o + i * c, o);
      x.lineTo(o + i * c, o + (N - 1) * c);
      x.moveTo(o, o + i * c);
      x.lineTo(o + (N - 1) * c, o + i * c);
      x.stroke();
    }
    const e = N === 9 ? 2 : 3;
    const m = (N - 1) / 2;
    const f = N - 1 - e;
    const star =
      N === 19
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
      x.arc(o + a * c, o + b * c, N === 19 ? 10 : 13, 0, 7);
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

const meta = () => ({ size: g.size, two: g.two, level: g.level, me: g.me });
const goodSave = restore;
const keep = () => {
  if (!FIXED_SEED) saved.set('state', { ...meta(), list: g.list });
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
  g = (!fresh && old) || fresh_;
  core = coreFor(g.size);
  fresh = false;
  score = 0;
  hint = marks = null;
  estimate = false;
  at = { x: (g.size + 1) / 2, y: (g.size + 1) / 2 };
  lastPointer.copy(pointer);
  buildBoard();
  layout();
  showChoices(old);
  if (g.passes > 1) count();
}

const mine = () => g.two || g.turn === g.me || !!g.counting;
function commit(p) {
  const before = g.b;
  const turn = g.turn;
  if (!advance(g, p)) return false;
  hint = marks = null;
  estimate = false;
  keep();
  dirty = true;
  if (!p) {
    sound(300, 0.18, 'triangle', 240, 0.12);
    herald(say('passes', { who: SIDES[turn] }));
    if (g.passes > 1) step(0.6, null, count);
    else step(0.3);
    return true;
  }
  const lost = core.POINTS.filter(q => before[q] && !g.b[q]);
  tell(say(lost.length ? 'took' : 'placed', { who: SIDES[turn], at: name(p), n: lost.length }));
  drop = { p, y: 1 };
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
      noise(0.045, 0.45, 2600);
      sound(900, 0.035, 'triangle', 500, 0.16);
      for (const s of gone) s.wait = false;
      if (lost.length) {
        shake = Math.min(0.3, 0.08 + lost.length * 0.03);
        lost.slice(0, 7).forEach((_, i) => setTimeout(() => sound(420 + i * 70, 0.09, 'triangle', 420 + i * 70, 0.1), 50 + i * 45));
      }
    },
  );
  step(lost.length ? 0.3 : 0.04);
  return true;
}

// Two passes end the play. The computer marks the stones it thinks are dead, and the players may change its mind.
const job = effort => ({ ...jobFor(g), seed: 1 + Math.floor(random() * 1e9), ...effort });
function count() {
  g.counting = { dead: null };
  ask({ ...job(ADVICE), passed: false, before: [] }, r => {
    g.counting.dead = new Set(r.dead);
    tallyUp();
  });
}

function tallyUp() {
  g.counting.score = countUp(g, [...g.counting.dead]);
  marks = g.counting.score.own;
  dirty = true;
}

function settle() {
  const { black, white, winner, by } = g.counting.score;
  finish(
    g.two || winner === g.me ? 1 : -1,
    g.two ? winsTitle(winner) : say(winner === g.me ? 'victory' : 'defeat'),
    say('result', { a: SIDES[0], x: tenth(black), b: SIDES[1], y: tenth(white), who: SIDES[winner], by: tenth(by) }),
  );
}

function press(p) {
  if (g.counting) {
    if (!g.counting.dead || !g.b[p]) return;
    const group = core.groupAt(g.b, p);
    const dead = g.counting.dead;
    const was = dead.has(p);
    for (const q of group) was ? dead.delete(q) : dead.add(q);
    tallyUp();
    sound(was ? 520 : 330, 0.08, 'triangle', was ? 640 : 260, 0.12);
    return;
  }
  const t = trial(g, p);
  if (t.why) {
    herald(say(t.why));
    urge(say(t.why));
    sound(150, 0.09, 'triangle', 110, 0.12);
    return;
  }
  commit(p);
}

function undo() {
  const n = undoTo(g);
  if (n < 0) return void sound(150, 0.09, 'triangle', 110, 0.12);
  hush();
  scenes = [];
  g = replay(g.list.slice(0, n), meta());
  hint = marks = null;
  estimate = false;
  layout();
  if (g.list.length) keep();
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
    marks = r.own.map((v, p) => (v > 0.45 ? 1 : v < -0.45 ? -1 : 0));
    let lead = -komiFor(g.size);
    for (const p of core.POINTS) lead += r.own[p];
    herald(say('ahead', { who: SIDES[lead > 0 ? 0 : 1], n: Math.max(1, Math.round(Math.abs(lead))) }), 2.6);
    dirty = true;
  });
}

function pass() {
  if (g.counting) {
    if (g.counting.dead) settle();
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
      ask(job(EFFORT[g.level]), r => {
        if (r.resign) finish(1, say('victory'), say('givesUp', { who: SIDES[g.turn], n: g.list.length }));
        else if (!commit(r.move)) commit(0);
      });
    return;
  }
  if (wasPressed('pass')) return pass();
  if (!g.counting && wasPressed('hint')) return askHint();
  if (!g.counting && wasPressed('estimate')) return askEstimate();
  const dx = (wasPressed('right') ? 1 : 0) - (wasPressed('left') ? 1 : 0);
  const dy = (wasPressed('down') ? 1 : 0) - (wasPressed('up') ? 1 : 0);
  if (dx || dy) {
    at = { x: clamp(at.x + dx, 1, g.size), y: clamp(at.y + dy, 1, g.size) };
    sound(300, 0.02, 'triangle', 300, 0.04);
  }
  const click = wasClicked(0);
  if (pointerMoved() || click) {
    const p = pickPlane(0.05);
    if (p) {
      const x = Math.round(p.x / cell() + (g.size + 1) / 2);
      const y = Math.round(p.z / cell() + (g.size + 1) / 2);
      if (x > 0 && y > 0 && x <= g.size && y <= g.size) {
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
const name = p => 'ABCDEFGHJKLMNOPQRST'[(p % core.W) - 1] + (g.size + 1 - Math.floor(p / core.W));
const standing = () =>
  sentences(
    [
      $('turn').textContent,
      $('count').textContent,
      ...[1, 2].map(s => say('stand', { who: SIDES[s - 1], list: listed(core.POINTS.filter(p => g.b[p] === s).map(name), LANG) || '0' })),
    ],
    LANG,
  );
// A group and its free points, with a warning when only one is left.
const groupSaid = p => {
  const libs = core.liberties(g.b, p, 999);
  return [say('group', { n: core.groupAt(g.b, p).length }), say('liberties', { n: libs }), libs === 1 ? say('atari') : ''];
};

function readOut() {
  const at_ = here();
  const label = p => {
    if (!g.b[p]) return listed([name(p), say('empty')], LANG);
    const dead = g.counting?.dead?.has(p);
    return listed([name(p), SIDES[g.b[p] - 1], ...(dead ? [say('dead')] : p === at_ ? groupSaid(p) : [])], LANG);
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
  const n = [0, 0];
  const c = cell();
  const dead = g.counting?.dead;
  const place = (side, p, y, s) => {
    const [x, z] = spot(p);
    T4.compose(V.set(x, y + 0.2 * c * s, z), Q, SC.setScalar(c * s));
    stones[side].setMatrixAt(n[side]++, T4);
  };
  for (const p of core.POINTS) if (g.b[p]) place(g.b[p] - 1, p, drop?.p === p ? drop.y : 0, dead?.has(p) ? 0.55 : 1);
  for (const s of gone) place(s.color - 1, s.q, s.wait ? 0 : s.t * 1.6, 1 - s.t);
  g.took.forEach((k, side) => {
    for (let i = 0; i < Math.min(k, 28); i++) {
      const [x, z] = bowls[side];
      const a = i * 2.4;
      const r = 0.13 * Math.sqrt(i);
      T4.compose(V.set(x + Math.cos(a) * r, -0.26 + (28 - i) * 0.005, z + Math.sin(a) * r), Q, SC.setScalar(0.5));
      stones[1 - side].setMatrixAt(n[1 - side]++, T4);
    }
  });
  stones.forEach((s, i) => {
    s.count = n[i];
    s.instanceMatrix.needsUpdate = true;
  });
  const m = [0, 0];
  if (marks)
    for (const p of core.POINTS) {
      const o = marks[p];
      if (!o || (g.b[p] && !dead?.has(p) && (g.b[p] === 1) === o > 0)) continue;
      const [x, z] = spot(p);
      const side = o > 0 ? 0 : 1;
      T4.compose(V.set(x, g.b[p] ? 0.45 * c : 0.03, z), Q, SC.set(c, 1, c));
      lands[side].setMatrixAt(m[side]++, T4);
    }
  lands.forEach((s, i) => {
    s.count = m[i];
    s.instanceMatrix.needsUpdate = true;
  });
}

let heard = ''; // whose turn was last read out
function draw(dt) {
  drawTable(dt);
  if (state !== 'paused' && gone.length) {
    for (const s of gone) if (!s.wait) s.t = Math.min(1, s.t + dt * 3.2);
    gone = gone.filter(s => s.t < 1);
    dirty = true;
  }
  if (dirty) {
    drawStones();
    dirty = false;
    shadows(true);
  } else shadows(false);
  const playing = state === 'playing';
  const idle = playing && mine() && !scenes.length;
  const c = cell();
  const p = here();
  const [x, z] = spot(p);
  const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
  music(98, [0, 2, 4, 7, 9], false, playing || state === 'title');
  ghost.forEach((s, side) => {
    s.visible = idle && !g.counting && side === g.turn && !g.b[p];
    s.position.set(x, 0.2 * c, z);
    s.scale.setScalar(c);
  });
  markBox.visible = idle;
  markBox.position.set(damp(markBox.position.x, x, 32, dt), g.b[p] ? 0.42 * c : 0.02, damp(markBox.position.z, z, 32, dt));
  markBox.scale.setScalar(c);
  const l = last(g.list);
  ringMark.visible = !!l && !scenes.length && !g.counting;
  if (l) {
    const [a, b] = spot(l);
    ringMark.position.set(a, 0.405 * c, b);
    ringMark.scale.setScalar(c);
  }
  hintMark.visible = !!hint && idle;
  if (hint) {
    const [a, b] = spot(hint);
    hintMark.position.set(a, 0.43 * c, b);
    hintMark.scale.setScalar(c * (1 + 0.15 * pulse));
  }
  document.body.classList.toggle('playing', playing);
  if (heraldTimer > 0 && (heraldTimer -= dt) <= 0) $('herald').classList.remove('show');
  const ct = g.counting;
  const whose = ct ? say('counting') : say(g.two ? 'turnOf' : mine() ? 'yourTurn' : 'thinks', { who: SIDES[g.turn] });
  put_('turn', whose);
  if (!playing) heard = '';
  else if (heard !== whose) {
    heard = whose;
    tell(whose);
  }
  $('turn').dataset.side = ct ? '' : g.turn;
  put_(
    'count',
    ct?.score
      ? say('points', { a: SIDES[0], x: tenth(ct.score.black), b: SIDES[1], y: tenth(ct.score.white) })
      : say('taken2', { a: SIDES[0], x: g.took[0], b: SIDES[1], y: g.took[1] }),
  );
  put_('foe', g.two ? say('twoPlayers') : LEVEL_NAMES[g.level]);
  let tip = '';
  if (ct) tip = say(ct.dead ? 'tipDead' : 'tipCount');
  else if (waiting && mine()) tip = say('tipReads');
  else if (idle && g.b[p]) tip = listed(groupSaid(p), LANG);
  put_('tip', tip);
  if (counts !== !!ct) {
    counts = !!ct;
    fill($('pass'), ct ? 'agree' : 'pass');
  }
  const now = [g.list.length, g.b.join(''), at.x, at.y, idle, ct?.dead?.size].join();
  if (now !== told) {
    told = now;
    readOut();
  }
  $('hint').disabled = $('estimate').disabled = !!ct || !mine();
  $('pass').disabled = !idle || (ct && !ct.dead);
}
