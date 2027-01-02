// Every sound of this game, for the page that page.mjs makes. Runs inside the game's page: see render.js.
const forgetSounds = () => {};
const before = (noises, tones) => () => {
  for (const given of noises) noise(...given);
  for (const given of tones) sound(...given);
};
const oldTune = (notes, gap, length, type, volume) => () =>
  notes.forEach((f, i) => setTimeout(() => sound(f, length, type, f, volume), i * gap));

// A board of 19 lines for the sounds that depend on where a stone falls.
const onNineteen = play => () => {
  core = coreFor(19);
  game = { size: 19 };
  play();
};
const onNineteen_ = (size, play) => () => {
  game = { size };
  play();
};
const point = (x, y) => y * 21 + x;
const SOUND_LIST = [
  { name: 'Black stone', says: 'Slate, in the middle', play: onNineteen(() => clack(point(10, 10), 0)) },
  { name: 'White stone', says: 'Shell, in the middle', play: onNineteen(() => clack(point(10, 10), 1)) },
  { name: 'White stone at the edge', says: 'Higher, on the right', play: onNineteen(() => clack(point(19, 4), 1)) },
  {
    name: 'Before: a stone',
    says: 'Version 1.1.0, every stone the same',
    play: before([[0.045, 0.45, 2600]], [[900, 0.035, 'triangle', 500, 0.16]]),
  },
  { name: 'Five stones captured', says: 'Into the lid', play: () => intoLid(5, 0) },
  { name: 'Before: five captured', says: 'Version 1.1.0', play: oldTune([420, 490, 560, 630, 700], 45, 0.09, 'triangle', 0.1) },
  { name: 'Pass', says: 'A stone on the rim of the bowl', play: () => onRim(0) },
  { name: 'Before: pass', says: 'Version 1.1.0', play: before([], [[300, 0.18, 'triangle', 240, 0.12]]) },
  { name: 'The count', says: 'A stone for every ten points', play: () => inTens({ black: 44, white: 43.5 }), seconds: 3 },
  {
    name: 'Won',
    play: () => {
      knockOn('stone', { volume: 0.15, pitch: 0.6 });
      oldTune([523, 659, 784, 1047], 110, 0.3, 'triangle', 0.13)();
    },
  },
  {
    name: 'Lost',
    play: () => {
      knockOn('stone', { volume: 0.15, pitch: 0.45 });
      sound(330, 0.5, 'triangle', 220, 0.14);
    },
  },
  { name: 'Before: lost', says: 'Version 1.1.0', play: before([], [[330, 0.5, 'triangle', 220, 0.14]]) },
  { name: 'Garden', says: 'Surroundings, all the time', each: () => ambience('garden', GARDEN, 1), seconds: 12 },
  { name: 'Music', says: '9 and 13 lines', each: onNineteen_(9, () => goMusic(true)), seconds: 20 },
  { name: 'Music on 19 lines', says: 'Thinner', each: onNineteen_(19, () => goMusic(true)), seconds: 20 },
  {
    name: 'Music and garden together',
    each: onNineteen_(9, () => {
      ambience('garden', GARDEN, 1);
      goMusic(true);
    }),
    seconds: 14,
  },
];
