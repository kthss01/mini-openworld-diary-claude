import * as THREE from 'three';
import { rng, paint, merge, smoothstep, clamp } from './util.js';
import { SIZE, HALF, N, STEP } from './terrain.js';

const C = (h) => new THREE.Color(h);
// 시각별 색: [시, 하늘 위, 지평선, 햇빛, 햇빛 세기, 주변광 색, 주변광 세기]
const KEYS = [
  [0,    '#1f2b5c', '#46568c', '#b4c6f5', 1.15, '#8394cc', 1.75],
  [4.6,  '#26305e', '#5a5f92', '#a9bdf0', 0.7,  '#8794c6', 1.7],
  [5.6,  '#6c7fb5', '#f3b9a4', '#ffc49a', 0.05, '#b9a8c4', 1.6],
  [7.2,  '#7db4dd', '#fbe0c0', '#ffd9a8', 1.7,  '#d5d9ea', 1.65],
  [10,   '#6db5e6', '#d8eef2', '#fff0d2', 2.3,  '#dcebf5', 1.6],
  [15,   '#6fb4e4', '#dcedec', '#fff0d0', 2.3,  '#dcebf5', 1.6],
  [17.6, '#7a9fd0', '#fcd3a0', '#ffc684', 1.9,  '#e2cfd2', 1.6],
  [18.8, '#5b62a0', '#f59f86', '#ff9f78', 0.35, '#b79cbc', 1.6],
  [19.6, '#2c356c', '#7a6699', '#a9bdf0', 0.15, '#8e90c2', 1.7],
  [21,   '#1f2b5c', '#46568c', '#b4c6f5', 1.15, '#8394cc', 1.75],
  [24,   '#1f2b5c', '#46568c', '#b4c6f5', 1.15, '#8394cc', 1.75],
].map(([t, a, b, s, si, h, hi]) => ({ t, top: C(a), low: C(b), sun: C(s), si, hemi: C(h), hi }));

export class Sky {
  constructor(scene, terrain) {
    this.scene = scene;
    this.now = { top: C(0), low: C(0), sun: C(0), hemi: C(0), si: 1, hi: 1 };
    this.night = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    scene.fog = new THREE.Fog('#ffffff', 90, 400);

    this.light = new THREE.DirectionalLight('#fff', 2);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1536, 1536);
    const cam = this.light.shadow.camera;
    cam.left = cam.bottom = -42; cam.right = cam.top = 42; cam.near = 1; cam.far = 260;
    this.light.shadow.bias = -0.001;
    this.light.shadow.normalBias = 0.14;
    this.hemi = new THREE.HemisphereLight('#fff', '#b9c49a', 1.5);
    scene.add(this.light, this.light.target, this.hemi);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { uTop: { value: C(0) }, uLow: { value: C(0) }, uSun: { value: C(0) }, uDir: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uNight: { value: 0 } },
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: `varying vec3 vD; uniform vec3 uTop,uLow,uSun,uDir,uMoon; uniform float uNight;
          void main(){ vec3 d = normalize(vD);
            vec3 c = mix(uLow, uTop, smoothstep(0., .55, d.y));
            float s = max(dot(d, uDir), 0.);
            c += uSun * (pow(s, 8.) * .16 + pow(s, 90.) * .25) * (1. - uNight);
            c = mix(c, vec3(1., .95, .82), smoothstep(.9982, .9988, s));
            float m = dot(d, uMoon);
            float bite = dot(d, normalize(uMoon + vec3(.022, .012, 0.)));
            c = mix(c, vec3(.98, .95, .82), smoothstep(.9988, .9991, m) * (1. - smoothstep(.9988, .9991, bite) * .85) * uNight);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    const r = rng(77), sp = [];
    for (let i = 0; i < 1100; i++) {
      const a = r() * Math.PI * 2, y = r() * 0.95 + 0.05, q = Math.sqrt(1 - y * y);
      sp.push(Math.cos(a) * q * 940, y * 940, Math.sin(a) * q * 940);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#fff6dd', size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    scene.add(this.stars);

    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.94 });
    this.clouds = [];
    const shapes = [0, 1, 2].map(() => {
      const parts = [], n = 5 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const k = (i / (n - 1)) * 2 - 1, size = 5.5 * (1 - Math.abs(k) * 0.55) + r() * 1.6;
        parts.push(paint(new THREE.IcosahedronGeometry(1, 2), '#dfe8f0', { top: '#ffffff', p: [k * 13, size * 0.35, (r() - 0.5) * 5], s: [size * 1.25, size * 0.8, size] }));
      }
      return merge(parts);
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(shapes[i % 3], this.cloudMat);
      m.position.set((r() - 0.5) * 1000, 85 + r() * 60, (r() - 0.5) * 1000);
      m.rotation.y = r() * 0.8 - 0.4;
      m.scale.setScalar(0.8 + r() * 1.1);
      m.userData.v = 1.2 + r() * 1.6;
      this.clouds.push(m);
      scene.add(m);
    }

    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: {
          uDepth: { value: terrain.depthTexture() }, uTime: { value: 0 }, uLight: { value: C('#fff') }, uSky: { value: C('#fff') },
          uFog: { value: C('#fff') }, uRange: { value: new THREE.Vector2(90, 400) },
        },
        vertexShader: `varying vec3 vW; varying float vZ; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying vec3 vW; varying float vZ; uniform sampler2D uDepth; uniform float uTime; uniform vec3 uLight,uSky,uFog; uniform vec2 uRange;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          void main(){
            vec2 uv = ((vW.xz + ${HALF.toFixed(1)}) / ${STEP.toFixed(1)} + .5) / ${N.toFixed(1)};
            float d = 8. - texture2D(uDepth, uv).r * 16.;
            float a = n(vW.xz * .35 + vec2(uTime * .25, uTime * .17)), b = n(vW.xz * .9 - vec2(uTime * .3, -uTime * .2));
            vec3 c = mix(vec3(.38,.76,.72), vec3(.10,.42,.56), smoothstep(.2, 5.5, d + a * .8));
            vec3 V = normalize(cameraPosition - vW);
            c = mix(c, uSky, pow(1. - max(V.y, 0.), 3.) * .55);
            float near = 1. - smoothstep(60., 170., vZ);
            c += smoothstep(.76, .9, a * .55 + b * .5) * .3 * near;
            float swash = sin(uTime * .9 + a * 5.) * .12;
            float foam = 1. - smoothstep(.16, .3, abs(d - .28 - swash));
            foam = max(foam, 1. - smoothstep(.0, .2, d));
            c = mix(c, vec3(1.), foam * .75);
            c *= uLight;
            float al = max(mix(.45, .93, smoothstep(0., 3., d)), foam * .8);
            c = mix(c, uFog, smoothstep(uRange.x, uRange.y, vZ));
            gl_FragColor = vec4(c, al);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.water.renderOrder = 2;
    scene.add(this.water);
  }

  update(hour, dt, time, focus, camPos) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].t <= hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = clamp((hour - a.t) / (b.t - a.t), 0, 1), s = this.now;
    for (const key of ['top', 'low', 'sun', 'hemi']) s[key].lerpColors(a[key], b[key], k);
    s.si = a.si + (b.si - a.si) * k;
    s.hi = a.hi + (b.hi - a.hi) * k;
    this.night = Math.max(smoothstep(18.7, 20.2, hour), 1 - smoothstep(4.4, 6, hour));

    // 해와 달은 서로 반대편을 돈다. 빛은 하나만 두고 해/달 쪽에서 비춘다.
    const ang = ((hour - 5.4) / 13.6) * Math.PI;
    this.sunDir.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.42).normalize();
    const mh = (hour < 12 ? hour + 24 : hour) - 19;
    const mang = clamp(mh / 10.4, -0.1, 1.1) * Math.PI;
    const moon = this.dome.material.uniforms.uMoon.value.set(Math.cos(mang) * 0.8, Math.sin(mang) * 0.8 + 0.12, -0.55).normalize();
    const day = hour > 5.6 && hour < 19.2;
    const dir = day ? this.sunDir : moon;
    this.light.color.copy(s.sun);
    this.light.intensity = s.si;
    _d.set(dir.x, Math.max(dir.y, 0.28), dir.z).normalize();
    const texel = 84 / this.light.shadow.mapSize.x;
    _r.crossVectors(_up, _d).normalize(); _t.crossVectors(_d, _r);
    const a1 = focus.dot(_r), a2 = focus.dot(_t);
    const aim = this.light.target.position.copy(focus)
      .addScaledVector(_r, Math.round(a1 / texel) * texel - a1).addScaledVector(_t, Math.round(a2 / texel) * texel - a2);
    this.light.position.copy(aim).addScaledVector(_d, 130);
    this.hemi.color.copy(s.hemi);
    this.hemi.intensity = s.hi;

    const u = this.dome.material.uniforms;
    u.uTop.value.copy(s.top); u.uLow.value.copy(s.low); u.uSun.value.copy(s.sun);
    u.uDir.value.copy(this.sunDir); u.uNight.value = this.night;
    this.scene.fog.color.copy(s.low);
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.stars.rotation.y = time * 0.002;
    this.stars.material.opacity = this.night * 0.95;

    for (const c of this.clouds) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 540) c.position.x = -540;
    }
    this.cloudMat.color.lerpColors(_w, _n, this.night).lerp(s.low, 0.22);

    const w = this.water.material.uniforms;
    w.uTime.value = time;
    w.uLight.value.lerpColors(_w, _nw, this.night);
    w.uSky.value.copy(s.low);
    w.uFog.value.copy(s.low);
  }
}
const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _w = C('#ffffff'), _n = C('#7f8bc0'), _nw = C('#7c8cc4');
