// The realistic view: aerial photos of the drop zone on the ground, sky, clouds, trees and the jump plane.
// Units are feet. East is +x, up is +y, north is -z, and the landing target is at 0,0.
import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import { makePlane } from './plane.js';
import { winds, WV } from './wind.js';
import { pat } from './canopy.js';

// Each photo covers a square this many feet across, centred on the target.
const LEVELS = [360000, 120000, 44000, 13500, 4500, 1500];
const HAZE = new Color('#c3d6e4');
const SUN = new Vector3(0.55, 0.72, 0.42).normalize();
const source = (name) => globalThis.FREEFALL_GROUND?.[name] || `ground/${name}`;

const NOISE = `
  float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ return .5*noise(p)+.25*noise(p*2.03+7.)+.125*noise(p*4.1+3.)+.0625*noise(p*8.2); }`;

function groundMaterial() {
  const uniforms = { haze: { value: HAZE }, eye: { value: new Vector3() } };
  LEVELS.forEach((width, i) => {
    uniforms['photo' + i] = { value: null };
    uniforms['ready' + i] = { value: 0 };
  });
  const blank = new Texture();
  LEVELS.forEach((_, i) => (uniforms['photo' + i].value = blank));
  return new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec3 at; void main(){ vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      precision highp float; varying vec3 at; uniform vec3 haze, eye;
      ${LEVELS.map((_, i) => `uniform sampler2D photo${i}; uniform float ready${i};`).join('\n')}
      ${NOISE}
      void main(){
        vec2 p=vec2(at.x,-at.z); float side=max(abs(p.x),abs(p.y)); vec3 c=vec3(.13,.2,.08);
        ${LEVELS.map(
          (w, i) =>
            `c=mix(c, texture2D(photo${i}, p/${w.toFixed(1)}+.5).rgb, ready${i}*(1.-smoothstep(.84,.98,side/${(w / 2).toFixed(1)})));`,
        ).join('\n        ')}
        float d=distance(at,eye);
        // Bring back the contrast that aerial haze and compression take out
        c=pow(c,vec3(1.12))*1.42; float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,1.22);
        // Texture finer than the photo, close to you
        float fine=1.-smoothstep(60.,420.,d), mid=1.-smoothstep(300.,2200.,d);
        c*=1.+mid*.34*(fbm(p*.09)-.47)+fine*.75*(fbm(p*.9)-.47);
        // Drifting cloud shadows
        c*=1.-.34*smoothstep(.52,.66,fbm(p*.00011+3.));
        float f=1.-exp(-pow(d/105000.,1.25)); f=max(f,smoothstep(120000.,176000.,side));
        gl_FragColor=vec4(mix(c,haze,f),1.);
        #include <colorspace_fragment>
      }`,
  });
}

function skyMaterial() {
  return new ShaderMaterial({
    uniforms: { haze: { value: HAZE }, sun: { value: SUN }, high: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: `varying vec3 dir; void main(){ dir=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }`,
    fragmentShader: `
      varying vec3 dir; uniform vec3 haze, sun; uniform float high;
      void main(){ vec3 v=normalize(dir); float y=max(v.y,0.);
        vec3 top=mix(vec3(.09,.27,.62),vec3(.035,.13,.42),high), low=vec3(.32,.55,.82);
        vec3 c=mix(haze,low,smoothstep(0.,.16,y)); c=mix(c,top,smoothstep(.1,.75,y));
        float s=max(dot(v,sun),0.); c+=vec3(1.,.9,.72)*(pow(s,900.)*3.+pow(s,60.)*.22+pow(s,8.)*.07);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  let seed = 9;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.28;
    const q = Math.sqrt(r()) * 38;
    const s = 9 + r() * 17 * (1 - q / 60);
    const px = 64 + Math.cos(a) * q;
    const py = 64 + Math.sin(a) * q;
    const g = x.createRadialGradient(px, py, 0, px, py, s);
    g.addColorStop(0, 'rgba(255,255,255,.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

/** Fair-weather cumulus. They thin out near you, because jumpers stay clear of cloud. */
function makeClouds() {
  let seed = 4242;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const puffs = [];
  for (let i = 0; i < 64; i++) {
    const a = r() * Math.PI * 2;
    const d = 7000 + r() ** 0.7 * 88000;
    const size = 900 + r() * 1700;
    const n = 7 + ((r() * 8) | 0);
    for (let j = 0; j < n; j++) {
      const up = r() ** 1.7;
      const spread = size * (1.35 - up * 0.8);
      puffs.push([
        Math.sin(a) * d + (r() - 0.5) * 2 * spread,
        4700 + (i % 3) * 180 + up * size * 0.85,
        Math.cos(a) * d + (r() - 0.5) * 1.3 * spread,
        size * (0.62 + r() * 0.5) * (1 - up * 0.35),
        up,
        r() * 6.28,
      ]);
    }
  }
  puffs.sort((p, q) => q[0] ** 2 + q[2] ** 2 - p[0] ** 2 - p[2] ** 2);
  const quad = new PlaneGeometry(2, 2);
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute(
    'at',
    new InstancedBufferAttribute(new Float32Array(puffs.flatMap((p) => p.slice(0, 4))), 4),
  );
  g.setAttribute('look', new InstancedBufferAttribute(new Float32Array(puffs.flatMap((p) => p.slice(4))), 2));
  g.instanceCount = puffs.length;
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { map: { value: puffTexture() }, haze: { value: HAZE } },
    vertexShader: `attribute vec4 at; attribute vec2 look; varying vec2 uvp; varying float up, far, near;
      void main(){ vec4 v=viewMatrix*vec4(at.xyz,1.); float c=cos(look.y), s=sin(look.y);
        uvp=mat2(c,-s,s,c)*position.xy*.5+.5; up=clamp(look.x*.75+position.y*.28+.28,0.,1.); far=-v.z;
        near=smoothstep(2600.,6500.,distance(at.xz,cameraPosition.xz)); v.xy+=position.xy*at.w; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 haze; varying vec2 uvp; varying float up, far, near;
      void main(){ float a=texture2D(map,uvp).a; a=smoothstep(.12,.95,a)*.86*near; if(a<.004) discard;
        vec3 c=mix(vec3(.5,.57,.66),vec3(1.),up); c=mix(c,haze,1.-exp(-far/95000.)); gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** One instanced mesh per detail level: rounder trees near the target, simpler ones beyond. */
function makeTrees(list) {
  const group = new Group();
  const m = new Matrix4();
  const color = new Color();
  for (const [part, detail] of [
    [list.slice(0, 1500), 2],
    [list.slice(1500), 1],
  ]) {
    const g = new IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k =
        0.86 + 0.2 * Math.sin(x * 5.1 + z * 3.7) * Math.sin(y * 4.3 + x * 2.9) + 0.08 * Math.sin(z * 9);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    const mesh = new InstancedMesh(g, new MeshLambertMaterial(), part.length);
    part.forEach(([e, n, r, cr, cg, cb], i) => {
      const tall = r * (1.15 + ((i * 37) % 11) / 16);
      m.makeRotationY(i * 1.7);
      m.scale(new Vector3(r, tall, r));
      m.setPosition(e, tall * 0.92, -n);
      mesh.setMatrixAt(i, m);
      color.setRGB((cr / 255) * 1.25, (cg / 255) * 1.3, (cb / 255) * 1.05, SRGBColorSpace);
      mesh.setColorAt(i, color);
    });
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** Blades that wrap round you, so there is always grass underfoot in the last few feet. */
function makeGrass() {
  const COUNT = 9000;
  const SPAN = 130;
  const blade = new BufferGeometry();
  blade.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([
        -0.05, 0, 0, 0.05, 0, 0, 0.02, 0.75, 0.12, -0.05, 0, 0, 0.02, 0.75, 0.12, -0.02, 0.6, 0.05,
      ]),
      3,
    ),
  );
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', blade.getAttribute('position'));
  const at = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT * 4; i++) at[i] = Math.random();
  g.setAttribute('at', new InstancedBufferAttribute(at, 4));
  g.instanceCount = COUNT;
  const mesh = new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      uniforms: { show: { value: 0 }, wind: { value: new Vector3() } },
      vertexShader: `attribute vec4 at; varying float up, fade; varying float tint; uniform vec3 wind;
        void main(){ vec2 p=at.xy*${SPAN}.; p=mod(p-cameraPosition.xz,${SPAN}.)-${SPAN / 2}.+cameraPosition.xz;
          float a=at.z*6.283, s=.6+at.w*.9; vec3 v=position*s; v.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*v.xz;
          v+=wind*position.y*position.y*.55; up=position.y; tint=at.w; vec3 w=vec3(p.x+v.x,v.y,p.y+v.z);
          fade=1.-smoothstep(25.,60.,distance(w,cameraPosition)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying float up, fade, tint; uniform float show;
        void main(){ vec3 c=mix(vec3(.045,.1,.02),mix(vec3(.17,.3,.06),vec3(.32,.36,.12),tint),up); gl_FragColor=vec4(c,fade*show);
        #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

function makeField() {
  const field = new Group();
  const shed = (x, n, w, d, h, wall, roof) => {
    const box = new Mesh(new BoxGeometry(w, h, d), new MeshLambertMaterial({ color: wall }));
    box.position.set(x, h / 2, -n);
    field.add(box);
    const top = new BufferGeometry();
    const [a, b, r] = [w / 2 + 2, d / 2 + 2, h + d * 0.07];
    top.setAttribute(
      'position',
      new BufferAttribute(
        // prettier-ignore
        new Float32Array([-a,h,b, a,h,b, a,r,0, -a,h,b, a,r,0, -a,r,0, a,h,-b, -a,h,-b, -a,r,0, a,h,-b, -a,r,0, a,r,0, -a,h,-b, -a,h,b, -a,r,0, a,h,b, a,h,-b, a,r,0]),
        3,
      ),
    );
    top.computeVertexNormals();
    const cover = new Mesh(top, new MeshLambertMaterial({ color: roof, side: DoubleSide }));
    cover.position.set(x, 0, -n);
    field.add(cover);
    // Hangar door on the apron side
    const door = new Mesh(
      new BoxGeometry(0.6, h * 0.72, d * 0.6),
      new MeshLambertMaterial({ color: '#6f7d89' }),
    );
    door.position.set(x - w / 2, h * 0.36, -n);
    field.add(door);
  };
  // Hangars where the photo shows them
  shed(-263, 392, 153, 123, 27, '#d5dbe0', '#e6eaed');
  shed(-388, 262, 177, 125, 24, '#cfd6dc', '#dfe4e8');
  shed(-258, 308, 69, 33, 14, '#dadfe3', '#eef1f3');
  for (const x of [-502, -413]) {
    const parked = makePlane();
    parked.pose({ x, y: 410, h: 0, hd: -Math.PI / 2, pitch: 0.02, bank: 0 }, 0, 0.6);
    field.add(parked.group);
  }
  // Landing target
  const flat = (geometry, color, y) => {
    const m = new Mesh(geometry, new MeshBasicMaterial({ color }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    field.add(m);
  };
  flat(new RingGeometry(28, 33, 48), '#f4f1e2', 0.12);
  flat(new CircleGeometry(5, 24), '#f04a2c', 0.14);
  // Landing direction arrow, and a windsock
  const arrow = new Group();
  const orange = new MeshLambertMaterial({ color: '#ff5a1f', side: DoubleSide });
  const head = new Mesh(new ConeGeometry(6, 13, 4), orange);
  head.rotation.x = -Math.PI / 2;
  head.position.set(0, 3.5, -9);
  const shaft = new Mesh(new BoxGeometry(4, 3, 18), orange);
  shaft.position.set(0, 3.2, 6);
  arrow.add(head, shaft);
  arrow.position.set(-140, 0, 285);
  field.add(arrow);
  const pole = new Mesh(
    new CylinderGeometry(0.25, 0.35, 24, 8),
    new MeshLambertMaterial({ color: '#eef1f3' }),
  );
  pole.position.set(-95, 12, -110);
  field.add(pole);
  const sock = new Group();
  for (let i = 0; i < 5; i++) {
    const part = new Mesh(
      new CylinderGeometry(1.9 - i * 0.24, 1.68 - i * 0.24, 3, 14, 1, true),
      new MeshLambertMaterial({ color: i % 2 ? '#f7f7f4' : '#ff5a1f', side: DoubleSide }),
    );
    part.rotation.x = Math.PI / 2;
    part.position.z = 1.5 + i * 3;
    sock.add(part);
  }
  sock.position.set(-95, 23.5, -110);
  field.add(sock);
  return { field, arrow, sock };
}

export function createWorld(canvas, { onProgress = () => {}, onLost = () => {} } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    onLost();
  });
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.35, 260000);
  const ground = new Mesh(new PlaneGeometry(360000, 360000), groundMaterial());
  ground.rotation.x = -Math.PI / 2;
  ground.frustumCulled = false;
  ground.renderOrder = -1;
  const sky = new Mesh(new SphereGeometry(1000, 24, 16), skyMaterial());
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  const sun = new DirectionalLight('#fff3dc', 2.6);
  sun.position.copy(SUN);
  const clouds = makeClouds();
  const grass = makeGrass();
  const { field, arrow, sock } = makeField();
  const plane = makePlane();
  scene.add(
    sky,
    ground,
    clouds,
    grass,
    field,
    plane.group,
    sun,
    new HemisphereLight('#cfe3f5', '#8f978c', 1.5),
    new AmbientLight('#ffffff', 0.25),
  );
  let trees = null;

  // Photos arrive coarse to fine, so there is something to see almost at once.
  const small = matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) < 4;
  const loading = (async () => {
    for (let i = 0; i < LEVELS.length; i++) {
      onProgress(i, LEVELS.length + 1);
      const blob = await (await fetch(source(`g${i}.webp`))).blob();
      const options = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      let side = 0;
      if (i === 2) side = small ? 3072 : Math.min(4096, renderer.capabilities.maxTextureSize);
      if (side && side < 4096)
        Object.assign(options, { resizeWidth: side, resizeHeight: side, resizeQuality: 'high' });
      const t = new Texture(await createImageBitmap(blob, options));
      t.colorSpace = SRGBColorSpace;
      t.flipY = false;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      ground.material.uniforms['photo' + i].value = t;
      ground.material.uniforms['ready' + i].value = 1;
    }
    onProgress(LEVELS.length, LEVELS.length + 1);
    trees = makeTrees(await (await fetch(source('trees.json'))).json());
    scene.add(trees);
    onProgress(LEVELS.length + 1, LEVELS.length + 1);
  })();

  let ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
  let width = 1;
  let height = 1;
  const apply = () => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  };

  // Slow devices get fewer pixels rather than fewer frames.
  let slow = 0;
  let quick = 0;
  function pace(dt) {
    if (dt <= 0 || dt > 0.24) return;
    slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 1);
    quick = dt < 0.02 ? quick + 1 : 0;
    if (slow > 24 && ratio > 0.7) {
      ratio = Math.max(0.7, ratio * 0.82);
      slow = 0;
      apply();
    }
  }

  const q = { door: new Quaternion(), out: new Quaternion(), body: new Quaternion() };
  const v = { door: new Vector3(), body: new Vector3(), look: new Vector3() };
  const e = new Euler(0, 0, 0, 'YXZ');
  const m = new Matrix4();
  const UP = new Vector3(0, 1, 0);
  const ease = (a, b, x) => {
    const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  let spin = 0;

  return {
    loading,
    resize(w, h) {
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.fov = (2 * Math.atan(h / 2 / (0.86 * Math.max(h, w * 0.62))) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      apply();
    },
    /**
     * cam: position, heading, horizon height and bank. h: altitude.
     * jet: { pose, open, since } where since is seconds after leaving the door, or null while aboard.
     */
    render(cam, h, dt, jet) {
      pace(dt);
      const focal = 0.86 * Math.max(height, width * 0.62);
      e.set(-Math.atan(((0.5 - cam.hs) * height) / focal), -cam.yaw, cam.roll + cam.sway * 0.0025);
      q.body.setFromEuler(e);
      v.body.set(cam.x, h + 5.5, -cam.y);
      plane.group.visible = !!jet;
      if (jet) {
        spin += Math.min(dt, 0.05) * 47;
        plane.pose(jet.pose, jet.open, spin);
        plane.group.updateMatrixWorld();
        // Sitting in the door, looking out ahead of the wing strut and down
        v.door.set(-0.75, 0.55, 8.9).applyMatrix4(plane.group.matrixWorld);
        q.door.setFromEuler(e.set(-0.3 + 0.05 * jet.open, 1.02, 0)).premultiply(plane.group.quaternion);
        if (jet.since == null) {
          camera.position.copy(v.door);
          camera.quaternion.copy(q.door);
        } else {
          // Step out, watch the plane leave, then settle belly to earth.
          const s = jet.since;
          camera.position.copy(v.body);
          v.look
            .set(-10 * ease(0, 0.45, s), -2.5 * ease(0.1, 0.5, s), 0)
            .applyQuaternion(plane.group.quaternion);
          if (s < 1.1) camera.position.lerp(v.door.add(v.look), 1 - ease(0.45, 1.1, s));
          m.lookAt(camera.position, plane.group.position, UP);
          q.out.setFromRotationMatrix(m);
          camera.quaternion
            .copy(q.door)
            .slerp(q.out, ease(0.45, 1.3, s))
            .slerp(q.body, ease(2.2, 3.9, s));
        }
      } else {
        camera.position.copy(v.body);
        camera.quaternion.copy(q.body);
      }
      const eye = camera.position;
      ground.material.uniforms.eye.value.copy(eye);
      sky.material.uniforms.high.value = Math.min(1, eye.y / 14000);
      camera.near = eye.y > 400 && !jet ? 8 : 0.35;
      camera.updateProjectionMatrix();
      if (trees) {
        const grow = 1 - ease(3200, 5200, eye.y);
        trees.visible = grow > 0.02;
        trees.scale.y = Math.max(0.02, grow);
      }
      field.visible = eye.y < 9000;
      grass.visible = eye.y < 90;
      grass.material.uniforms.show.value = 1 - ease(35, 90, eye.y);
      const [wx, wy] = WV[0];
      const speed = Math.hypot(wx, wy);
      grass.material.uniforms.wind.value.set(wx / 40, 0, -wy / 40);
      arrow.rotation.y = -(pat?.L || 0);
      sock.rotation.set(
        Math.min(1.35, 1.4 * Math.exp(-speed / 11)),
        speed ? Math.atan2(wx, -wy) : (winds[1][0] * Math.PI) / 180,
        0,
        'YXZ',
      );
      renderer.render(scene, camera);
    },
    dispose: () => renderer.dispose(),
  };
}
