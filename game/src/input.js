// Input: WASD and arrow keys form the movement vector, H spends a hint, P or
// Escape pauses, M toggles sound, Enter confirms. The mouse clicks HUD
// buttons and, during play, any maze tile to walk there by shortest path.

export const ACTION_HINT = 'hint';
export const ACTION_PAUSE = 'pause';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const KEY_DIRS = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export function createInput(canvas) {
  const held = new Set();
  const pressedActions = [];
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyH') pressedActions.push(ACTION_HINT);
    else if (event.code === 'KeyP' || event.code === 'Escape') pressedActions.push(ACTION_PAUSE);
    else if (event.code === 'Enter' || event.code === 'Space') pressedActions.push(ACTION_CONFIRM);
    else if (event.code === 'KeyM') pressedActions.push(ACTION_MUTE);
    else if (event.code === 'KeyR') pressedActions.push(ACTION_RESTART);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    click = { x: event.clientX, y: event.clientY };
  });

  return {
    /** Current movement vector from held keys, components in -1..1. */
    vector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += KEY_DIRS[code].x;
        y += KEY_DIRS[code].y;
      }
      return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
    },
    /** One-shot actions pressed since the last call. */
    takeActions() {
      const actions = pressedActions.slice();
      pressedActions.length = 0;
      return actions;
    },
    /** The latest canvas click, consumed once. */
    takeClick() {
      const value = click;
      click = null;
      return value;
    },
  };
}
