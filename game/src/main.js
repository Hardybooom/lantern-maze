// Boot and the one loop. The world advances in fixed 1/60 s steps; input,
// buttons and the run's events (coins, the key, shadow touches, the win)
// move the game between its screens: title, play, paused, level complete
// and game complete. Progress (unlocked levels, best full-run score) is
// kept in localStorage.
//
// ?seed=N fixes every maze. ?shot=title|play1|play3|win (with &seed=N)
// stages that scene through real play, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, LEVELS, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_COIN,
  EVENT_DOOR_LOCKED,
  EVENT_FLASK,
  EVENT_HURT,
  EVENT_KEY,
  EVENT_WIN,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_HINT,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer,
  SCREEN_COMPLETE,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

const ui = {
  screen: SCREEN_TITLE,
  message: '',
  messageTimer: 0,
  muted: false,
  unlocked: 0,
  bestTotal: 0,
};

function loadProgress() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (Number.isInteger(saved.unlocked)) ui.unlocked = Math.min(LEVELS.length - 1, Math.max(0, saved.unlocked));
    if (Number.isInteger(saved.bestTotal)) ui.bestTotal = saved.bestTotal;
  } catch {
    // Storage can be off; progress then lasts this visit only.
  }
}

function saveProgress() {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify({ unlocked: ui.unlocked, bestTotal: ui.bestTotal }));
  } catch {
    // As above: no storage, no persistence, the game still plays.
  }
}

function announce(message) {
  status.textContent = message;
}

function say(message, seconds) {
  ui.message = message;
  ui.messageTimer = seconds ?? 3;
  announce(message);
}

function startLevel(index) {
  world.loadLevel(index);
  ui.screen = SCREEN_PLAY;
  ui.message = '';
  ui.messageTimer = 0;
  announce('Level ' + (index + 1) + ', ' + LEVELS[index].name + '. Find the golden key.');
}

function handleEvents(events) {
  if (events & EVENT_COIN) audio.coin();
  if (events & EVENT_FLASK) {
    audio.flask();
    say('Oil refilled — the lantern brightens.', 2.2);
  }
  if (events & EVENT_KEY) {
    audio.key();
    say('Golden key taken! The EXIT door is open.', 3.5);
  }
  if (events & EVENT_HURT) {
    audio.hurt();
    say('A shadow touched you: +8 seconds!', 2.6);
  }
  if (events & EVENT_DOOR_LOCKED) {
    audio.locked();
    say('Locked. The golden key opens this door.', 2.4);
  }
  if (events & EVENT_WIN) {
    audio.win();
    const next = world.state.levelIndex + 1;
    if (next < LEVELS.length && next > ui.unlocked) {
      ui.unlocked = next;
      saveProgress();
    }
    ui.screen = SCREEN_WIN;
    announce(world.state.level.name + ' cleared in ' + Math.round(world.state.time) + ' seconds.');
  }
}

function useHint() {
  if (ui.screen !== SCREEN_PLAY) return;
  if (world.useHint()) {
    audio.hint();
    say('The lantern shows the way…', 2);
  } else if (world.state.hintsLeft <= 0) {
    say('No hints left this level.', 2);
  }
}

function handleButton(id) {
  audio.unlock();
  audio.click();
  if (id === 'start') startLevel(ui.unlocked);
  else if (id.startsWith('level:')) {
    const index = Number.parseInt(id.slice(6), 10);
    if (index <= ui.unlocked) startLevel(index);
  } else if (id === 'pause') ui.screen = SCREEN_PAUSED;
  else if (id === 'resume') ui.screen = SCREEN_PLAY;
  else if (id === 'restart') startLevel(world.state.levelIndex);
  else if (id === 'hint') useHint();
  else if (id === 'sound') {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
  } else if (id === 'next') {
    const next = world.state.levelIndex + 1;
    if (next >= LEVELS.length) {
      if (world.state.totalScore > ui.bestTotal) {
        ui.bestTotal = world.state.totalScore;
        saveProgress();
      }
      ui.screen = SCREEN_COMPLETE;
    } else {
      startLevel(next);
    }
  } else if (id === 'replay') startLevel(world.state.levelIndex);
  else if (id === 'again') {
    world.state.totalScore = 0;
    world.state.totalTime = 0;
    startLevel(0);
  } else if (id === 'title') {
    world.loadLevel(0);
    ui.screen = SCREEN_TITLE;
  }
}

function handleActions(actions) {
  for (const action of actions) {
    audio.unlock();
    if (action === ACTION_HINT) useHint();
    else if (action === ACTION_MUTE) {
      ui.muted = !ui.muted;
      audio.setMuted(ui.muted);
    } else if (action === ACTION_PAUSE) {
      if (ui.screen === SCREEN_PLAY) ui.screen = SCREEN_PAUSED;
      else if (ui.screen === SCREEN_PAUSED) ui.screen = SCREEN_PLAY;
    } else if (action === ACTION_RESTART) {
      if (ui.screen === SCREEN_PLAY || ui.screen === SCREEN_PAUSED) startLevel(world.state.levelIndex);
    } else if (action === ACTION_CONFIRM) {
      if (ui.screen === SCREEN_TITLE) startLevel(ui.unlocked);
      else if (ui.screen === SCREEN_WIN) handleButton('next');
      else if (ui.screen === SCREEN_PAUSED) ui.screen = SCREEN_PLAY;
      else if (ui.screen === SCREEN_COMPLETE) handleButton('again');
    }
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  ui.screen = scene.screen;
  ui.unlocked = Math.max(ui.unlocked, world.state.levelIndex);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, ui, world, 1.25);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let lastSteps = 0;
  let now = 0;

  function frame(timestamp) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (timestamp - last) / 1000);
    last = timestamp;
    now += elapsed;
    handleActions(input.takeActions());
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      const button = renderer.buttonAt(click.x, click.y);
      if (button) {
        handleButton(button);
      } else if (ui.screen === SCREEN_PLAY) {
        const cell = renderer.screenToCell(click.x, click.y);
        if (world.routeTo(cell.x, cell.y)) audio.click();
      }
    }
    if (ui.screen === SCREEN_PLAY) {
      accumulator += elapsed;
      const vector = input.vector();
      while (accumulator >= STEP) {
        const events = world.step(STEP, vector);
        if (events) handleEvents(events);
        accumulator -= STEP;
        if (ui.screen !== SCREEN_PLAY) {
          accumulator = 0;
          break;
        }
      }
      if (world.state.steps !== lastSteps) {
        lastSteps = world.state.steps;
        audio.step();
      }
    }
    if (ui.messageTimer > 0) ui.messageTimer -= elapsed;
    renderer.draw(world.state, ui, world, now);
  }
  requestAnimationFrame(frame);
}

loadProgress();
window.__lantern = { world, ui, renderer };
if (shot) runShot(shot);
else runGame();
