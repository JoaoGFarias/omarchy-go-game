window.T = {
  tick(n) {
    for (let i = 0; i < n && state === 'playing'; i++) update(1 / 120);
  },
  get g() {
    return g;
  },
  get state() {
    return state;
  },
  get busy() {
    return scenes.length + (answer ? 1 : 0) + (waiting ? 1 : 0);
  },
  get thread() {
    return !!thread;
  },
  press,
  commit,
  pass,
  trial,
  jobFor,
  mine,
  core: () => core,
  opt,
  at: () => at,
  set: s => {
    g = s;
    layout();
  },
  replay,
  show,
  calm,
  name: NAME,
  words: WORDS[LANG],
  end: resign,
};
