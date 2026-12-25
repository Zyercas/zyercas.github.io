const calm = matchMedia('(prefers-reduced-motion: reduce)');
const pause = (ms, calmMs) => new Promise(done => setTimeout(done, calm.matches ? calmMs : ms));

// Brings a scene fully into view when a button changes it and part of it is off screen,
// and waits for the scrolling so the change isn't missed.
const reveal = async scene => {
  const { top, bottom } = scene.getBoundingClientRect();
  if (top >= 0 && bottom <= innerHeight) return;
  scene.scrollIntoView({ block: 'nearest' });
  await pause(420, 0);
};

// Row of buttons where one is pressed: marks it, shows the scene and runs the change of the last one pressed.
const choice = (selector, scene, change) => {
  const buttons = [...document.querySelectorAll(selector)];
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      await reveal(scene);
      if (button.getAttribute('aria-pressed') === 'true') change(button.dataset);
    });
  }
};

// After the boss: friends vanish with the usual summoning and stay with Kindred.
const parting = document.getElementById('parting');
const outcome = document.getElementById('outcome');
let told = calm.matches; // the scene plays once by itself, unless the visitor is quicker
document.querySelector('.versus').addEventListener('click', e => { if (e.target.closest('button')) told = true; }, true);
choice('.versus button', parting, ({ way }) => {
  parting.dataset.way = way;
  outcome.textContent = way === 'usual'
    ? 'In the picture, your friends vanish and you walk on alone.'
    : 'In the picture, all six of you cross the bridges together.';
});

const seenParting = new IntersectionObserver(async ([e]) => {
  if (!e.isIntersecting || told) return;
  const show = way => {
    parting.dataset.way = way;
    for (const b of document.querySelectorAll('.versus button')) b.setAttribute('aria-pressed', String(b.dataset.way === way));
  };
  await pause(900);
  const { top, bottom } = parting.getBoundingClientRect();
  if (told || bottom < innerHeight * .3 || top > innerHeight * .6) return;
  seenParting.disconnect();
  show('usual');
  await pause(2700);
  if (!told) show('kindred');
  told = true;
}, { threshold: .6 });
seenParting.observe(parting);

// The game's notice line, with the messages Kindred really shows.
const notify = (line, text) => {
  if (text) line.textContent = text;
  line.classList.toggle('on', Boolean(text));
};
const stageNotice = document.getElementById('stage-notice');
const stageMessages = {
  fallen: 'You are dead. You get up when the boss is beaten, or at the bonfire when everyone is dead.',
  win: 'The boss is beaten. You get its souls too.'
};

// Boss fight: the buttons choose which moment the scene and the text show.
const stage = document.getElementById('stage');
const tales = [...document.querySelectorAll('#tale > div')];
choice('.castle .steps button', stage, ({ step }) => {
  stage.dataset.state = step;
  for (const t of tales) t.hidden = t.dataset.for !== step;
  notify(stageNotice, stageMessages[step] ?? '');
});

// Dying: one knight falls off the bridge, wakes at the bonfire and walks back to the group.
const fall = document.getElementById('fall');
const status = document.getElementById('fall-status');
const splash = document.querySelector('.splash');
const HOME = 690, STEP = 62, FIRE = 560; // positions in the drawing
let next = 5, falls = 0;

const play = (el, frames, duration, easing = 'linear') =>
  el.animate(frames, { duration: calm.matches ? 1 : duration, easing, fill: 'forwards' }).finished;

fall.addEventListener('click', async () => {
  if (fall.getAttribute('aria-disabled') === 'true') return;
  fall.setAttribute('aria-disabled', 'true');
  const knight = document.querySelector('.d' + next);
  const x = HOME + next * STEP;
  next = (next + 5) % 6;

  await reveal(document.querySelector('.sea .scene'));
  status.textContent = 'One of you is down.';
  const falling = play(knight, [{ transform: 'none' }, { transform: 'translate(14px,-30px) rotate(40deg)', offset: .3 }, { transform: 'translate(26px,190px) rotate(170deg)' }], 700, 'ease-in');
  await pause(540, 0);
  const at = `translate(${x + 26}px,520px)`;
  play(splash, [{ opacity: 1, transform: at + ' scaleY(.2)' }, { opacity: 1, transform: at + ' scaleY(1)', offset: .3 }, { opacity: 0, transform: at + ' scaleY(.8)' }], 500, 'ease-out');
  await falling;
  await play(knight, [{ opacity: 1 }, { opacity: 0 }], 80);
  await pause(150, 500);

  status.textContent = 'Awake at the bonfire. No loading screen.';
  const back = `translateX(${FIRE - x}px)`;
  await play(knight, [{ opacity: 0, transform: back + ' translateY(16px)' }, { opacity: 1, transform: back }], 450, 'ease-out');
  await pause(350, 800);
  const distance = x - FIRE, strides = Math.round(distance / 34);
  const walk = Array.from({ length: strides * 2 + 1 }, (_, i) => ({
    transform: `translate(${-distance * (1 - i / (strides * 2))}px, ${i % 2 ? -5 : 0}px)`
  }));
  await play(knight, walk, distance * 3.6);
  knight.getAnimations().forEach(a => a.cancel());
  falls += 1;
  status.textContent = falls % 6 ? 'Back with the group. The session never stopped.' : 'That’s all six of you. Not one was sent home.';
  fall.removeAttribute('aria-disabled');
});

// The keys: open a world, let friends join at the fire one by one, and leave again.
const camp = document.getElementById('camp');
const campNotice = document.getElementById('camp-notice');
const friends = [...camp.querySelectorAll('.kn:not(.host)')];
const caps = [...document.querySelectorAll('.cap')];
const away = f => f.classList.contains('away');
const warm = () => {
  const here = friends.filter(f => !away(f)).length;
  camp.style.setProperty('--here', here);
  camp.classList.toggle('missing', here < friends.length);
};
let round = 0; // a new world or a leave cancels joins still on their way
const keys = {
  host() {
    round++;
    friends.forEach(f => { f.classList.add('away'); f.joining = false; });
    warm();
    notify(campNotice, 'Your session is open. Friends can join now.');
  },
  async join() {
    if (!friends.some(away)) keys.host();
    const friend = friends.find(f => away(f) && !f.joining);
    if (!friend) return;
    const mine = round;
    friend.joining = true;
    notify(campNotice, 'Looking for the host.');
    await pause(750, 750);
    if (mine !== round) return;
    friend.joining = false;
    friend.classList.remove('away');
    warm();
    notify(campNotice, 'Connected to the host.');
  },
  leave() {
    round++;
    friends.forEach(f => { f.joining = false; });
    const friend = friends.findLast(f => !away(f));
    friend?.classList.add('away');
    warm();
    notify(campNotice, friend ? 'You left the session.' : 'You’re not in a session.');
  }
};
let presses = Promise.resolve();
for (const cap of caps) {
  cap.addEventListener('click', () => {
    presses = presses.then(() => reveal(camp)).then(() => { keys[cap.dataset.key](); });
  });
}

// A broken connection: one friend is gone, then comes back without anyone pressing a key.
const cut = document.getElementById('cut');
const cutStatus = document.getElementById('cut-status');
const gate = document.getElementById('gate');
const gateNotice = document.getElementById('gate-notice');
let cuts = 0;

cut.addEventListener('click', async () => {
  if (cut.getAttribute('aria-disabled') === 'true') return;
  cut.setAttribute('aria-disabled', 'true');
  notify(gateNotice, '');
  const guest = gate.querySelector(`[href="#k${5 - cuts % 5}"]`).parentElement;
  await reveal(gate);
  cutStatus.textContent = 'One connection is gone. The others play on.';
  await play(guest, [{ opacity: 1, filter: 'none' }, { opacity: 1, filter: 'brightness(2.6) saturate(.1)', offset: .35 }, { opacity: 0, filter: 'brightness(2.6) saturate(.1)', transform: 'translateY(-26px)' }], 800, 'ease-in');
  await pause(500, 0);
  notify(gateNotice, 'Going back to the host. F7 stops this.');
  await pause(2300, 1500);
  notify(gateNotice, 'Connected to the host.');
  await play(guest, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 700, 'ease-out');
  guest.getAnimations().forEach(a => a.cancel());
  cuts += 1;
  cutStatus.textContent = cuts % 5 ? 'Back again. Nobody pressed a key.' : 'All five have come back. Nobody pressed a key.';
  cut.removeAttribute('aria-disabled');
  await pause(1600, 1600);
  if (cut.getAttribute('aria-disabled') !== 'true') notify(gateNotice, '');
});

// The crash record lights up version by version, once.
const record = document.querySelector('.builds svg');
if (!calm.matches && record.getBoundingClientRect().top > innerHeight) {
  record.classList.add('wait');
  const lit = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    record.classList.replace('wait', 'go');
    lit.disconnect();
  }, { rootMargin: '0px 0px -8% 0px' });
  lit.observe(record.parentElement);
}

// Scenes only move while they are on screen.
const seen = new IntersectionObserver(entries => {
  for (const e of entries) e.target.style.setProperty('--play', e.isIntersecting ? 'running' : 'paused');
});
document.querySelectorAll('.scene, .ledger').forEach(scene => seen.observe(scene));

// The section links come back when you scroll up, and mark where you are.
const trail = document.getElementById('trail');
const links = [...trail.querySelectorAll('li a')];
const places = links.map(a => document.querySelector(a.hash));
let last = scrollY, turn = { up: false, y: scrollY };
addEventListener('scroll', () => {
  const y = scrollY, up = y < last;
  if (up !== turn.up) turn = { up, y: last };
  last = y;
  let on = trail.classList.contains('on');
  if (y < innerHeight) on = false;
  else if (Math.abs(y - turn.y) > 24) on = up;
  if (on !== trail.classList.contains('on')) {
    trail.classList.toggle('on', on);
    trail.inert = !on;
  }
  if (!on) return;
  const here = places.findLastIndex(p => p.getBoundingClientRect().top < innerHeight * .4);
  links.forEach((a, i) => {
    if ((i === here) === a.hasAttribute('aria-current')) return;
    i === here ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    if (i === here) a.parentElement.parentElement.scrollTo({ left: a.offsetLeft - 80 });
  });
}, { passive: true });
