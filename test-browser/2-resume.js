async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  const errs = [];
  addEventListener('error', e => errs.push(e.message));
  const key = (k, c) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: c ?? k, bubbles: true }));
  const txt = i => document.getElementById(i).textContent;
  const until = async (f, ms = 9000) => {
    const e = Date.now() + ms;
    while (!f() && Date.now() < e) {
      T.tick(8);
      await wait(15);
    }
    return f();
  };
  const settle = () => {
    for (let i = 0; i < 60 && T.state === 'playing' && T.g; i++) T.tick(10);
  };
  const out = {};
  const ended = () => until(() => ['over', 'won'].includes(T.state)); // the last moment is over, the page is there
  out.offered = !document.getElementById('resume').hidden;
  key(' ', 'Space');
  await wait(300);
  out.resumed = T.g.list.join() === localStorage.getItem('probe');
  key('Escape', 'Escape');
  await wait(150);
  const before = txt('yield');
  key('g', 'KeyG');
  key('g', 'KeyG');
  await wait(450);
  out.asks = T.state === 'paused' && txt('yield') !== before;
  key('g', 'KeyG');
  await ended();
  out.resign = txt('over-title');
  T.opt.two = 1;
  key('n', 'KeyN');
  await wait(200);
  const at = (x, y) => y * 11 + x;
  const play = p => {
    T.press(p);
    T.tick(120);
  };
  for (const p of [at(5, 4), at(5, 5), at(4, 5), at(1, 1), at(6, 5), at(9, 9), at(5, 6)]) play(p);
  out.captured = T.g.took[0] === 1 && T.g.b[at(5, 5)] === 0;
  play(at(5, 5));
  out.suicide = txt('herald');
  key('u', 'KeyU');
  await wait(100);
  T.tick(5);
  await until(() => T.g.list.length === 6);
  out.undoCapture = T.g.b[at(5, 5)] === 2 && T.g.took[0] === 0;
  key('Escape', 'Escape');
  await wait(100);
  key('g', 'KeyG');
  await wait(450);
  key('g', 'KeyG');
  await ended();
  key('n', 'KeyN');
  await wait(200);
  let n = 0;
  const t0 = Date.now();
  while (T.state === 'playing' && !T.g.counting && n++ < 200 && Date.now() - t0 < 15000) {
    const r = T.core().think({ ...T.jobFor(T.g), playouts: 60, ms: 300 }, n * 7 + 1);
    T.commit(r.move) || errs.push('refused ' + r.move);
    T.tick(200);
    if (n % 8 === 0) await wait(0);
  }
  out.moves = n;
  if (!T.g.counting) {
    T.pass();
    T.tick(200);
    T.pass();
    T.tick(200);
  }
  out.counted = !!(await until(() => T.g.counting?.score));
  const s0 = JSON.stringify([T.g.counting.score.black, T.g.counting.score.white]);
  const stone = T.core().POINTS.find(p => T.g.b[p]);
  T.press(stone);
  const s1 = JSON.stringify([T.g.counting.score.black, T.g.counting.score.white]);
  T.press(stone);
  out.toggle = [s0, s1, JSON.stringify([T.g.counting.score.black, T.g.counting.score.white])];
  T.tick(5);
  await wait(100);
  document.getElementById('pass').click();
  await ended();
  out.end = [T.state, txt('over-title'), txt('over-detail')];
  return JSON.stringify({
    ok:
      !errs.length &&
      out.offered &&
      out.resumed &&
      out.asks &&
      out.captured &&
      out.undoCapture &&
      /liberties/.test(out.suicide) &&
      out.counted &&
      out.toggle[0] === out.toggle[2] &&
      out.toggle[0] !== out.toggle[1] &&
      out.end[0] === 'won',
    out,
    errs: errs.slice(0, 5),
  });
}
