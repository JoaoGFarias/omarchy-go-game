// The end of a game is seen before the words cover it, with who holds what: after the count, and when somebody resigns.
async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  const errs = [];
  const out = {};
  const key = (k, c = k) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: c, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: c, bubbles: true }));
  };
  addEventListener('error', e => errs.push(e.message));
  const until = async f => {
    for (let i = 0; i < 400 && !f(); i++) await wait(25);
    return !!f();
  };
  const page = () => ['over', 'won'].includes(T.state);
  const shut = () => !document.getElementById('over').classList.contains('show');
  const at = (x, y) => y * 11 + x;
  T.opt.two = 1;
  T.opt.size = 0;
  // Black has the left side, White the right.
  const start = async () => {
    key('n', 'KeyN');
    await until(() => T.state === 'playing' && !T.g.list.length);
    for (let y = 1; y < 10; y++) {
      for (const x of [5, 6]) {
        T.commit(at(x, y));
        T.tick(120);
      }
    }
  };
  for (const skips of [false, true]) {
    const name = skips ? 'skipped' : 'whole';
    await start();
    T.end();
    out[`${name}: shown`] = T.state === 'ending' && shut();
    out[`${name}: held`] = (await until(() => T.held > 60 || page())) && T.state === 'ending';
    if (skips) {
      await until(() => T.sinceEnd > 0.65);
      key(' ', 'Space');
    }
    out[`${name}: page`] = (await until(page)) && !shut();
    out[`${name}: time`] = skips === T.sinceEnd < 3.1;
  }
  await start();
  for (let i = 0; i < 2; i++) {
    T.commit(0);
    T.tick(200);
  }
  await until(() => {
    T.tick(5);
    return T.g.counting?.score;
  });
  document.getElementById('pass').click();
  out.counted = (await until(() => T.state === 'ending')) && shut() && T.held > 60;
  out.countedPage = await until(page);
  key('n', 'KeyN');
  out.clean = (await until(() => T.state === 'playing')) && T.held === 0;
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, errs });
}
