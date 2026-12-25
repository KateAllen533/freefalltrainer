// Picks between the realistic 3D view and the simple drawn one, and draws the risers over either.
import { $, load, save } from './util.js';
import { cam, draw as drawSimple, resize as resizeSimple, overlay } from './simple.js';
import { createWorld } from './world.js';

export { cam, setCam } from './simple.js';

const forced = new URLSearchParams(location.search).get('view');
export let realistic = (forced || load('ff-view', 'real')) !== 'simple';
let world = null;
const stage = $('stage');
const gl = $('gl');

function begin() {
  if (world || !realistic) return;
  try {
    world = createWorld(gl, {
      onProgress(n, of) {
        $('loading').textContent = n < of ? `Loading the ground: ${n} of ${of}` : '';
        $('loading').hidden = n >= of;
      },
      onLost: () => setRealistic(false),
    });
    world.loading.catch(() => {
      $('loading').textContent = 'Some ground photos did not load. Check your connection and reload.';
    });
  } catch {
    // No WebGL here: fall back to the drawn scene.
    realistic = false;
    world = null;
  }
}

export function setRealistic(on) {
  realistic = on;
  if (!forced) save('ff-view', on ? 'real' : 'simple');
  if (on) begin();
  stage.classList.toggle('real', !!world && realistic);
  if (!realistic) $('loading').hidden = true;
  resize();
}

export function resize() {
  resizeSimple();
  const r = stage.getBoundingClientRect();
  if (world && realistic) world.resize(Math.max(1, r.width), Math.max(1, r.height));
}

/** jet is the plane, when it should be seen: { pose, open, since }. */
export function draw(h, v, dt, warn, run, jet) {
  if (world && realistic) {
    world.render(cam, h, dt, jet);
    overlay(run, warn);
  } else drawSimple(h, v, dt, warn, run);
}
