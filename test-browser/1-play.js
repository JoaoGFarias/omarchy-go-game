async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  const errs = [];
  addEventListener('error', e => errs.push(e.message));
  const key = (k, c) => {
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: k, code: c ?? k, bubbles: true }));
  };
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
  key(' ', 'Space');
  await wait(300);
  T.press(3 * 11 + 3);
  out.replied = await until(() => T.g.list.length === 2 && !T.busy);
  out.thread = T.thread;
  key('h', 'KeyH');
  await wait(50);
  out.hint = await until(() => !T.busy);
  await wait(100);
  key('t', 'KeyT');
  await wait(50);
  await until(() => !T.busy);
  await wait(200);
  out.lead = /looks about/.test(txt('herald'));
  key('u', 'KeyU');
  await until(() => T.g.list.length === 0);
  out.undo = T.g.list.length === 0;
  await wait(200);
  T.press(5 * 11 + 5);
  await until(() => T.g.list.length === 2 && !T.busy);
  out.saved = T.g.list.length === 2;
  localStorage.setItem('probe', T.g.list.join());
  return JSON.stringify({ ok: !errs.length && out.replied && out.thread && out.hint && out.lead && out.undo && out.saved, out, errs });
};
