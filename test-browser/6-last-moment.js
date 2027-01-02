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
    out[`${name}: time`] = skips === T.sinceEnd < T.heldSince + 2.5;
  }
  await start(); // a slow computer: the moment waits for the marks, and then lasts as long as ever
  T.end();
  await until(() => T.answered);
  T.late(3000);
  const since = Date.now();
  await until(() => T.held > 60 || page());
  out.slowShown = T.state === 'ending' && Date.now() - since > 2900;
  out.slowPage = (await until(page)) && T.sinceEnd >= T.heldSince + 2.5;
  T.opt.two = 0; // White, the computer, has passed at every turn, and resigns
  T.opt.level = 1;
  key('n', 'KeyN');
  await until(() => T.state === 'playing' && !T.g.list.length);
  const black = [2, 4, 6, 8].flatMap(y => [2, 4, 6, 8].map(x => at(x, y))).concat([3, 5, 7].flatMap(y => [1, 3, 5, 7].map(x => at(x, y))));
  const moves = black.flatMap((p, i) => (i ? [0, p] : [p]));
  T.set(T.replay(moves, { size: 9, two: 0, level: 1, me: 0 }));
  out.computerResigns = (await until(() => T.state === 'ending')) && shut() && (await until(() => T.held > 60)) && T.state === 'ending';
  out.computerResignsPage = (await until(() => T.state === 'won')) && !shut();
  T.opt.two = 1;
  await start();
  for (let i = 0; i < 2; i++) {
    T.commit(0);
    T.tick(200);
  }
  // The button can be pressed from the first picture after the count, not before.
  out.canAgree = await until(() => {
    T.tick(5);
    return T.g.counting?.score && !document.getElementById('pass').disabled;
  });
  document.getElementById('pass').click();
  out.counted = (await until(() => T.state === 'ending')) && shut() && T.held > 60;
  out.countedPage = await until(page);
  key('n', 'KeyN');
  out.clean = (await until(() => T.state === 'playing')) && T.held === 0;
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, errs });
}
