// A twin-turboprop jump plane at the size of a DHC-6 Twin Otter, in feet. Nose points to -z, left wing to -x.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SRGBColorSpace,
} from 'three';

// Fuselage cross-sections: z, half width, bottom, top.
const HULL = [
  [-22, 0.25, -0.9, -0.3],
  [-21, 1, -1.6, 0.3],
  [-18.5, 1.8, -2.3, 0.9],
  [-15.5, 2.4, -2.7, 1.5],
  [-12.5, 2.75, -2.8, 2.9],
  [-9, 2.9, -2.8, 3.1],
  [0, 2.9, -2.8, 3.1],
  [5.4, 2.9, -2.8, 3.1],
  [10.4, 2.8, -2.6, 3.1],
  [16, 2, -1.1, 3],
  [23, 1.1, 0.7, 2.8],
  [29.5, 0.35, 1.8, 2.6],
];
export const DOOR = { from: 5.4, to: 10.4 };
const RING = 28;
const WHEELS = 6.65; // from the wheels up to the middle of the cabin

function hull(inset, withDoor) {
  const position = [];
  const index = [];
  for (const [z, w, lo, hi] of HULL)
    for (let j = 0; j < RING; j++) {
      const a = (j / RING) * Math.PI * 2;
      const round = (v) => Math.sign(v) * Math.abs(v) ** 0.45; // rounded box
      const x = round(Math.sin(a)) * Math.max(0.1, w - inset);
      const y = (lo + hi) / 2 + round(Math.cos(a)) * Math.max(0.1, (hi - lo) / 2 - inset);
      position.push(x, y, z);
    }
  for (let i = 0; i < HULL.length - 1; i++)
    for (let j = 0; j < RING; j++) {
      const mid = ((j + 0.5) / RING) * Math.PI * 2;
      if (withDoor && HULL[i][0] === DOOR.from && Math.sin(mid) < -0.6) continue;
      const a = i * RING + j;
      const b = i * RING + ((j + 1) % RING);
      index.push(a, a + RING, b, b, a + RING, b + RING);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A tapered slab between two chords, for wings and tail. Each end is [x, y, z front, z back, thickness]. */
function slab(a, b) {
  const corner = ([x, y, f, k, t], up) => {
    const side = up ? [0, t, 0] : [t, 0, 0];
    return [
      [x - side[0] * 0.15, y - side[1] * 0.15, f],
      [x + side[0] * 0.5, y + side[1] * 0.5, f + (k - f) * 0.3],
      [x, y, k],
      [x - side[0] * 0.5, y - side[1] * 0.5, f + (k - f) * 0.3],
    ];
  };
  const flat = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]);
  const p = [...corner(a, flat), ...corner(b, flat)];
  const quads = [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [0, 3, 2, 1],
    [4, 5, 6, 7],
  ];
  const out = [];
  for (const [i, j, k, l] of quads) for (const v of [i, j, k, i, k, l]) out.push(...p[v]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

function propTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.translate(64, 64);
  for (let i = 0; i < 3; i++) {
    x.rotate((Math.PI * 2) / 3);
    const g = x.createLinearGradient(0, -14, 0, 14);
    g.addColorStop(0, 'rgba(40,44,50,0)');
    g.addColorStop(0.5, 'rgba(40,44,50,.5)');
    g.addColorStop(1, 'rgba(40,44,50,0)');
    x.fillStyle = g;
    x.fillRect(4, -14, 58, 28);
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.strokeStyle = 'rgba(230,200,60,.5)';
  x.lineWidth = 3;
  x.beginPath();
  x.arc(64, 64, 60, 0, 7);
  x.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const between = (mesh, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(
    mesh.up.clone().set(0, 1, 0),
    mesh.up
      .clone()
      .set(...d)
      .normalize(),
  );
  return mesh;
};

export function makePlane() {
  const white = new MeshLambertMaterial({ color: '#f2f4f5', side: DoubleSide });
  const blue = new MeshLambertMaterial({ color: '#1d4a8c', side: DoubleSide });
  const metal = new MeshLambertMaterial({ color: '#8d979f' });
  const dark = new MeshLambertMaterial({ color: '#1c2126', side: DoubleSide });
  const plane = new Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    plane.add(m);
    return m;
  };

  add(hull(0, true), white);
  for (const side of [-1, 1]) {
    add(slab([side * 2.6, 3.3, -7.4, -0.9, 0.9], [side * 32.5, 4.4, -7, -1.2, 0.55]), white);
    add(slab([side * 27, 4.21, -7.1, -1.15, 0.62], [side * 32.6, 4.42, -7.02, -1.18, 0.6]), blue);
    // Engine, spinner and propeller
    const pod = add(new CylinderGeometry(1.05, 0.7, 9, 18), white, side * 9.4, 3.1, -7.6);
    pod.rotation.x = -Math.PI / 2;
    const spinner = add(new CylinderGeometry(0.05, 0.62, 1.4, 16), metal, side * 9.4, 3.1, -12.8);
    spinner.rotation.x = -Math.PI / 2;
    const exhaust = add(new CylinderGeometry(0.28, 0.28, 1.6, 10), dark, side * 10.4, 2.7, -10);
    exhaust.rotation.x = -1.1;
    // Strut and landing gear
    plane.add(
      between(
        new Mesh(new CylinderGeometry(0.16, 0.16, 12.6, 8), white),
        [side * 2.8, -2.3, -4],
        [side * 13.6, 3.6, -4.3],
      ),
    );
    plane.add(
      between(
        new Mesh(new CylinderGeometry(0.2, 0.28, 5, 8), white),
        [side * 2.4, -2.4, 0.4],
        [side * 6.2, -5.2, 0.6],
      ),
    );
    const wheel = add(new CylinderGeometry(1.35, 1.35, 0.85, 20), dark, side * 6.5, -5.3, 0.6);
    wheel.rotation.z = Math.PI / 2;
    // Tailplane
    add(slab([side * 0.3, 5.2, 24.2, 28.8, 0.5], [side * 10.4, 5.2, 24.9, 28.6, 0.35]), white);
    // Windows and windscreen
    for (let i = 0; i < 7; i++) {
      const z = -9.4 + i * 2.05;
      const glass = add(new BoxGeometry(0.06, 1.05, 1.15), dark, side * 2.88, 1, z);
      glass.visible = !(side < 0 && z > DOOR.from - 0.6);
    }
    const stripe = add(new BoxGeometry(0.05, 0.5, 19), blue, side * 2.9, -0.55, -4.2);
    stripe.visible = true;
  }
  add(slab([0, 2.6, 19.5, 29.5, 0.5], [0, 13.4, 25.6, 30.2, 0.35]), blue);
  const screen = add(new BoxGeometry(4.3, 1.5, 0.12), dark, 0, 2.05, -14.25);
  screen.rotation.x = -1.05;
  const nose = add(new CylinderGeometry(1, 1, 0.7, 18), dark, 0, -5.6, -16.6);
  nose.rotation.z = Math.PI / 2;
  add(new CylinderGeometry(0.2, 0.2, 3, 8), white, 0, -4, -16.6);

  const props = [];
  const disc = new MeshBasicMaterial({
    map: propTexture(),
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
  });
  for (const side of [-1, 1]) props.push(add(new CircleGeometry(4.25, 40), disc, side * 9.4, 3.1, -12.6));

  // Cabin: lining, floor, benches and a door edge you can see from inside
  const cabin = new Group();
  const put = (geometry, color, x, y, z) => {
    const m = new Mesh(geometry, new MeshLambertMaterial({ color, side: DoubleSide }));
    m.position.set(x, y, z);
    cabin.add(m);
    return m;
  };
  cabin.add(new Mesh(hull(0.16, true), new MeshLambertMaterial({ color: '#c3cad0', side: DoubleSide })));
  put(new BoxGeometry(5.2, 0.1, 27), '#59636c', 0, -2.35, 1);
  put(new BoxGeometry(1.1, 0.25, 13), '#23405f', -1.95, -1.25, -3.6);
  put(new BoxGeometry(1.1, 0.25, 19), '#23405f', 1.95, -1.25, -0.6);
  for (const z of [DOOR.from, DOOR.to]) put(new BoxGeometry(0.3, 5.1, 0.3), '#e3b81f', -2.72, 0.1, z);
  put(new BoxGeometry(0.3, 0.3, DOOR.to - DOOR.from), '#e3b81f', -2.45, 2.72, (DOOR.from + DOOR.to) / 2);
  put(new BoxGeometry(0.12, 0.12, 4.2), '#aeb7bf', -2.3, 2.35, (DOOR.from + DOOR.to) / 2);
  const shutter = new Mesh(
    new BoxGeometry(0.06, 5, DOOR.to - DOOR.from),
    new MeshBasicMaterial({ color: '#e8f1f7', transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shutter.position.set(-2.8, 0.1, (DOOR.from + DOOR.to) / 2);
  cabin.add(shutter);
  plane.add(cabin);

  return {
    group: plane,
    /** open: 0 shut to 1 open. spin: propeller angle. */
    pose(p, open, spin) {
      plane.position.set(p.x, p.h + WHEELS, -p.y);
      plane.rotation.set(p.pitch, -p.hd, -p.bank, 'YXZ');
      shutter.position.y = 0.1 + open * 4.9;
      shutter.visible = open < 0.98;
      for (const disc of props) disc.rotation.z = spin;
    },
  };
}
