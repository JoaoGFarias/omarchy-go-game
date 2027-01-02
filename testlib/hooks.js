window.T = {
  tick(n) {
    for (let i = 0; i < n && state === 'playing'; i++) update(1 / 120);
  },
  get g() {
    return game;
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
    game = s;
    layout();
  },
  replay,
  show,
  calm,
  get held() {
    return marks ? marks.filter(Boolean).length : 0;
  },
  get answered() {
    return !!answer;
  },
  // As if the computer had needed so much longer for its answer.
  late(ms) {
    answer.at += ms;
  },
  get heldSince() {
    return heldSince;
  },
  get sinceEnd() {
    return sinceEnd();
  },
  set audio(context) {
    _audio = context;
    _places = null;
    score_.bus = null;
  },
  get muted() {
    return _muted;
  },
  speakers,
  sound,
  noise,
  volumes,
  name: NAME,
  words: WORDS[LANG],
  end: resign,
};
