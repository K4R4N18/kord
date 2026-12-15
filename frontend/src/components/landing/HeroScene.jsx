import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { HERO_SHAPES } from './HeroControls';

const COLS = 64;

function rand(i, salt) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildParticleData(count) {
  const posA = new Float32Array(count * 3);
  const posB = new Float32Array(count * 3);
  const posC = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);

  const rows = Math.max(1, Math.round(count / COLS));
  const golden = Math.PI * (3 - Math.sqrt(5));

  const palette = {
    pale: [0.83, 0.86, 0.94],
    indigo: [0.55, 0.6, 1.0],
    emerald: [0.23, 0.85, 0.63],
    warm: [0.95, 0.93, 0.88],
  };

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const s1 = rand(i, 1);
    const s2 = rand(i, 2);
    const s3 = rand(i, 3);

    // 01 — Constellation shell: Fibonacci sphere with a soft double shell.
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radial = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    const radius = 2.25 + (s1 - 0.5) * 0.45;
    posA[i3] = Math.cos(theta) * radial * radius;
    posA[i3 + 1] = y * radius * 0.96;
    posA[i3 + 2] = Math.sin(theta) * radial * radius;

    // 02 — Signal flow: (2, 3) torus knot with a fuzzy tube around the curve.
    const t = (i / count) * Math.PI * 2;
    const major = 1.32;
    const minor = 0.24;
    const ringR = major + minor * Math.cos(3 * t);
    const phi = s2 * Math.PI * 2;
    const spread = 0.1 + Math.pow(s3, 0.7) * 0.34;
    posB[i3] = ringR * Math.cos(2 * t) + Math.cos(phi) * spread;
    posB[i3 + 1] = ringR * Math.sin(2 * t) * 1.08 + Math.sin(phi) * spread;
    posB[i3 + 2] = minor * Math.sin(3 * t) + Math.sin(phi * 1.7) * spread * 0.9;

    // 03 — Wave field: folded surface grid.
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const gx = (col / (COLS - 1) - 0.5) * 6.6;
    const gz = (rows > 1 ? row / (rows - 1) - 0.5 : 0) * 4.3;
    const wave =
      Math.sin(gx * 1.25 + gz * 0.9) * 0.36 +
      Math.cos(gz * 1.7 - gx * 0.55) * 0.22 +
      Math.sin(Math.sqrt(gx * gx + gz * gz) * 1.8) * 0.1;
    posC[i3] = gx;
    posC[i3 + 1] = wave;
    posC[i3 + 2] = gz;

    // Palette: cool starlight with indigo and emerald accents.
    let base = palette.pale;
    if (s2 > 0.78) base = palette.indigo;
    else if (s2 < 0.16) base = palette.emerald;
    const brightness = 0.7 + s3 * 0.3;
    colors[i3] = base[0] * brightness;
    colors[i3 + 1] = base[1] * brightness;
    colors[i3 + 2] = base[2] * brightness;

    const isAccent = i % 53 === 0;
    if (isAccent) {
      colors[i3] = palette.warm[0];
      colors[i3 + 1] = palette.warm[1];
      colors[i3 + 2] = palette.warm[2];
      sizes[i] = 2.1 + s1 * 1.4;
    } else {
      sizes[i] = 0.75 + s1 * 1.15;
    }
    seeds[i] = s1 * 6.283;
  }

  return { posA, posB, posC, colors, sizes, seeds, rows };
}

function buildLineData(count, data) {
  const edgeStride = count > 3000 ? 12 : 9;
  const crossStride = edgeStride * 3;
  const edges = [];

  for (let i = 0; i < count; i += edgeStride) {
    edges.push([i, (i + 1) % count]);
  }
  for (let i = 0; i < count; i += crossStride) {
    edges.push([i, (i + COLS) % count]);
  }

  const verts = edges.length * 2;
  const position = new Float32Array(verts * 3);
  const aPosB = new Float32Array(verts * 3);
  const aPosC = new Float32Array(verts * 3);
  const aColor = new Float32Array(verts * 3);
  const aSeed = new Float32Array(verts);

  edges.forEach(([a, b], e) => {
    [a, b].forEach((src, k) => {
      const v = e * 2 + k;
      const s3 = src * 3;
      const d3 = v * 3;
      position[d3] = data.posA[s3];
      position[d3 + 1] = data.posA[s3 + 1];
      position[d3 + 2] = data.posA[s3 + 2];
      aPosB[d3] = data.posB[s3];
      aPosB[d3 + 1] = data.posB[s3 + 1];
      aPosB[d3 + 2] = data.posB[s3 + 2];
      aPosC[d3] = data.posC[s3];
      aPosC[d3 + 1] = data.posC[s3 + 1];
      aPosC[d3 + 2] = data.posC[s3 + 2];
      aColor[d3] = data.colors[s3];
      aColor[d3 + 1] = data.colors[s3 + 1];
      aColor[d3 + 2] = data.colors[s3 + 2];
      aSeed[v] = data.seeds[src];
    });
  });

  return { position, aPosB, aPosC, aColor, aSeed, verts };
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.2, 'rgba(255,255,255,0.88)');
  gradient.addColorStop(0.48, 'rgba(255,255,255,0.24)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

const POINT_VERTEX = /* glsl */ `
  attribute vec3 aPosB;
  attribute vec3 aPosC;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;

  uniform float uTime;
  uniform float uMorph1;
  uniform float uMorph2;
  uniform float uPointerStrength;
  uniform float uPulse;
  uniform float uPulseRadius;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform vec3 uPointer;
  uniform vec3 uPulseOrigin;

  varying vec3 vColor;
  varying float vIntensity;

  void main() {
    float m1 = smoothstep(0.0, 1.0, uMorph1);
    float m2 = smoothstep(0.0, 1.0, uMorph2);
    vec3 p = mix(mix(position, aPosB, m1), aPosC, m2);

    float breathe = sin(uTime * 0.85 + aSeed * 3.0 + p.x * 0.9);
    p += normalize(p + vec3(0.0001)) * breathe * 0.035;

    vec4 world = modelMatrix * vec4(p, 1.0);

    vec3 toPointer = world.xyz - uPointer;
    float pointerDist = length(toPointer);
    float push = smoothstep(2.35, 0.0, pointerDist) * uPointerStrength;
    world.xyz += normalize(toPointer + vec3(0.0001)) * push * 0.85;

    vec3 fromPulse = world.xyz - uPulseOrigin;
    float pulseDist = length(fromPulse);
    float ring = smoothstep(0.55, 0.0, abs(pulseDist - uPulseRadius)) * uPulse;
    world.xyz += normalize(fromPulse + vec3(0.0001)) * ring * 0.55;

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + aSeed * 7.0);
    float boost = push * 1.7 + ring * 1.9;

    vIntensity = 0.72 + boost;
    vColor = mix(aColor, vec3(0.9, 0.99, 0.95), clamp(boost * 0.5, 0.0, 0.78));

    float depthScale = 1.0 / max(1.0, -mv.z * 0.55);
    gl_PointSize = aSize * uSizeScale * uPixelRatio * (1.0 + boost * 0.85) * twinkle * 19.0 * depthScale;
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;

  varying vec3 vColor;
  varying float vIntensity;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.01) discard;
    vec3 color = vColor * (0.92 + 0.36 * vIntensity);
    float alpha = tex.a * (0.5 + 0.58 * min(vIntensity, 1.8));
    gl_FragColor = vec4(color, alpha);
  }
`;

const LINE_VERTEX = /* glsl */ `
  attribute vec3 aPosB;
  attribute vec3 aPosC;
  attribute vec3 aColor;
  attribute float aSeed;

  uniform float uTime;
  uniform float uMorph1;
  uniform float uMorph2;
  uniform float uPointerStrength;
  uniform float uPulse;
  uniform float uPulseRadius;
  uniform vec3 uPointer;
  uniform vec3 uPulseOrigin;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float m1 = smoothstep(0.0, 1.0, uMorph1);
    float m2 = smoothstep(0.0, 1.0, uMorph2);
    vec3 p = mix(mix(position, aPosB, m1), aPosC, m2);

    float breathe = sin(uTime * 0.85 + aSeed * 3.0 + p.x * 0.9);
    p += normalize(p + vec3(0.0001)) * breathe * 0.03;

    vec4 world = modelMatrix * vec4(p, 1.0);

    vec3 toPointer = world.xyz - uPointer;
    float pointerDist = length(toPointer);
    float push = smoothstep(2.35, 0.0, pointerDist) * uPointerStrength;
    world.xyz += normalize(toPointer + vec3(0.0001)) * push * 0.85;

    vec3 fromPulse = world.xyz - uPulseOrigin;
    float pulseDist = length(fromPulse);
    float ring = smoothstep(0.55, 0.0, abs(pulseDist - uPulseRadius)) * uPulse;
    world.xyz += normalize(fromPulse + vec3(0.0001)) * ring * 0.55;

    gl_Position = projectionMatrix * viewMatrix * world;

    float boost = push * 1.8 + ring * 2.0;
    vColor = mix(aColor, vec3(0.9, 0.99, 0.95), clamp(boost * 0.45, 0.0, 0.75));
    vAlpha = 0.155 + boost * 0.48 + sin(uTime * 1.1 + aSeed * 5.0) * 0.022;
  }
`;

const LINE_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    gl_FragColor = vec4(vColor, clamp(vAlpha, 0.0, 0.65));
  }
`;

const damp = (current, target, lambda, dt) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function HeroScene({ containerRef, shape }) {
  const mountRef = useRef(null);
  const shapeRef = useRef(shape);

  useEffect(() => {
    shapeRef.current = shape;
  }, [shape]);

  useEffect(() => {
    const container = containerRef?.current;
    const mount = mountRef.current;
    if (!container || !mount) return undefined;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

    const canvas = document.createElement('canvas');
    canvas.className = 'lp-hero-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    mount.appendChild(canvas);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      canvas.remove();
      return undefined;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    const baseCameraZ = { value: 9.2 };

    const group = new THREE.Group();
    scene.add(group);

    const count = window.innerWidth < 768 ? 2048 : 5120;
    const data = buildParticleData(count);
    const lines = buildLineData(count, data);
    const glowTexture = makeGlowTexture();

    const uniforms = {
      uTime: { value: 0 },
      uMorph1: { value: 0 },
      uMorph2: { value: 0 },
      uPointer: { value: new THREE.Vector3(99, 99, 0) },
      uPointerStrength: { value: 0 },
      uPulse: { value: 0 },
      uPulseRadius: { value: 0 },
      uPulseOrigin: { value: new THREE.Vector3(99, 99, 0) },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSizeScale: { value: 1 },
      uMap: { value: glowTexture },
    };

    const pointGeometry = new THREE.BufferGeometry();
    pointGeometry.setAttribute('position', new THREE.BufferAttribute(data.posA, 3));
    pointGeometry.setAttribute('aPosB', new THREE.BufferAttribute(data.posB, 3));
    pointGeometry.setAttribute('aPosC', new THREE.BufferAttribute(data.posC, 3));
    pointGeometry.setAttribute('aColor', new THREE.BufferAttribute(data.colors, 3));
    pointGeometry.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
    pointGeometry.setAttribute('aSeed', new THREE.BufferAttribute(data.seeds, 1));

    const pointMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const auraMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0x6366f1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const aura = new THREE.Sprite(auraMaterial);
    aura.scale.set(6.4, 6.4, 1);
    group.add(aura);

    const points = new THREE.Points(pointGeometry, pointMaterial);
    points.frustumCulled = false;
    group.add(points);

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(lines.position, 3));
    lineGeometry.setAttribute('aPosB', new THREE.BufferAttribute(lines.aPosB, 3));
    lineGeometry.setAttribute('aPosC', new THREE.BufferAttribute(lines.aPosC, 3));
    lineGeometry.setAttribute('aColor', new THREE.BufferAttribute(lines.aColor, 3));
    lineGeometry.setAttribute('aSeed', new THREE.BufferAttribute(lines.aSeed, 1));

    const lineMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: LINE_VERTEX,
      fragmentShader: LINE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const lineSegments = new THREE.LineSegments(lineGeometry, lineMaterial);
    lineSegments.frustumCulled = false;
    group.add(lineSegments);

    // Quiet orbital rings add depth around the particle body.
    const ringMaterialA = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMaterialB = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const ringA = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.065, 160), ringMaterialA);
    ringA.rotation.set(1.12, 0.28, 0.2);
    group.add(ringA);
    const ringB = new THREE.Mesh(new THREE.RingGeometry(3.62, 3.685, 160), ringMaterialB);
    ringB.rotation.set(1.28, -0.35, -0.4);
    group.add(ringB);

    // Expanding rings for pointer clicks.
    const pulseRings = Array.from({ length: 4 }, (_, i) => {
      const material = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x34d399 : 0xa5b4fc,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.982, 1, 96), material);
      mesh.visible = false;
      mesh.position.z = 0.02;
      scene.add(mesh);
      return { mesh, material, age: 0, life: 1.15, active: false };
    });

    // Soft cursor marker; only shown for fine pointers.
    const cursorMaterial = new THREE.MeshBasicMaterial({
      color: 0xa5b4fc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const cursorRing = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.315, 64), cursorMaterial);
    cursorRing.position.z = 0.03;
    scene.add(cursorRing);

    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerEase = new THREE.Vector2(0, 0);
    const pointerWorld = new THREE.Vector3(99, 99, 0);
    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hitPoint = new THREE.Vector3();

    let pointerInside = false;
    let pointerStrength = 0;
    let autoSpin = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let spinVelocity = 0;
    let scrollProgress = 0;
    let scrollTarget = 0;
    let elapsed = 0;
    let visible = true;
    let raf = 0;
    let baseGroupScale = 1;
    let baseGroupX = 0;
    let baseGroupY = 0.35;

    const drag = {
      active: false,
      moved: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      pointerType: 'mouse',
    };

    const isInteractive = (target) =>
      Boolean(target?.closest?.('a, button, input, textarea, select, [role="button"]'));

    const updatePointerFromEvent = (event) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      pointerNdc.x = clamp(nx, -1.25, 1.25);
      pointerNdc.y = clamp(ny, -1.25, 1.25);
      pointerInside = true;
    };

    const spawnPulse = (origin) => {
      const shaderPulse = {
        origin: origin.clone(),
        age: 0,
        life: 0.95,
      };
      pulses.push(shaderPulse);
      if (pulses.length > 4) pulses.shift();

      const slot = pulseRings.find((item) => !item.active) || pulseRings[0];
      slot.active = true;
      slot.age = 0;
      slot.life = 1.15;
      slot.mesh.visible = true;
      slot.mesh.position.copy(origin);
      slot.mesh.scale.setScalar(0.22);
      slot.material.opacity = 0.6;
    };
    const pulses = [];

    const onPointerMove = (event) => {
      const dragging = drag.active && event.pointerId === drag.pointerId;
      if (!dragging && !container.contains(event.target)) return;
      updatePointerFromEvent(event);
      if (dragging) {
        const dx = event.clientX - drag.lastX;
        const dy = event.clientY - drag.lastY;
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        const movedX = event.clientX - drag.startX;
        const movedY = event.clientY - drag.startY;
        if (Math.hypot(movedX, movedY) > 5) drag.moved = true;
        if (drag.moved) {
          dragYaw += dx * 0.0042;
          dragPitch = clamp(dragPitch + dy * 0.0032, -0.75, 0.75);
          spinVelocity = dx * 0.0042 * 24;
        }
      }
    };

    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (isInteractive(event.target)) return;
      updatePointerFromEvent(event);
      if (event.pointerType === 'mouse') event.preventDefault();
      drag.active = true;
      drag.moved = false;
      drag.pointerId = event.pointerId;
      drag.startX = event.clientX;
      drag.startY = event.clientY;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.pointerType = event.pointerType || 'mouse';
      spinVelocity = 0;
    };

    const endDrag = (event, cancelled = false) => {
      if (!drag.active || (event && event.pointerId !== drag.pointerId)) return;
      const wasClick = !drag.moved && !cancelled;
      drag.active = false;
      if (drag.pointerType !== 'mouse') pointerInside = false;

      if (wasClick) {
        // Use the raw pointer position so fast clicks land where the user sees them.
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(plane, hitPoint)) {
          spawnPulse(hitPoint);
        }
      }
    };

    const onPointerUp = (event) => endDrag(event);
    const onPointerCancel = (event) => endDrag(event, true);
    const onPointerLeave = (event) => {
      if (event.pointerType === 'mouse') {
        pointerInside = false;
        pointerNdc.set(0, 0);
      }
    };

    const onScroll = () => {
      scrollTarget = clamp(window.scrollY / Math.max(1, window.innerHeight), 0, 1);
    };

    const resize = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);

      uniforms.uPixelRatio.value = pixelRatio;

            const aspect = width / height;
      camera.aspect = aspect;
      const wide = width >= 1024;
      baseCameraZ.value = wide ? 9.6 : 10.6;
      camera.updateProjectionMatrix();

      baseGroupX = wide ? 3.5 : 0;
      baseGroupY = wide ? 0.62 : 0.75;
      baseGroupScale = wide ? 0.86 : 0.72;
      group.position.x = baseGroupX;
      group.position.y = baseGroupY;
      group.scale.setScalar(baseGroupScale);
      uniforms.uSizeScale.value = clamp(width / 1800, 0.66, 0.9);
      onScroll();
      render();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resize);

    let lastTime = performance.now();

    const updatePulseUniforms = () => {
      let latest = null;
      pulses.forEach((pulse) => {
        if (pulse.age < pulse.life && (!latest || pulse.age < latest.age)) latest = pulse;
      });
      if (latest) {
        const progress = clamp(latest.age / latest.life, 0, 1);
        uniforms.uPulse.value = Math.pow(1 - progress, 1.4);
        uniforms.uPulseRadius.value = 0.18 + latest.age * 5.6;
        uniforms.uPulseOrigin.value.copy(latest.origin);
      } else {
        uniforms.uPulse.value = 0;
      }
    };

    function render() {
      renderer.render(scene, camera);
    }

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt * (reduced ? 0.25 : 1);
      uniforms.uTime.value = elapsed;

      const target = HERO_SHAPES[shapeRef.current] ? shapeRef.current : 0;
      uniforms.uMorph1.value = damp(uniforms.uMorph1.value, target >= 1 ? 1 : 0, 3.1, dt);
      uniforms.uMorph2.value = damp(uniforms.uMorph2.value, target >= 2 ? 1 : 0, 3.1, dt);

      pointerEase.x = damp(pointerEase.x, pointerNdc.x, 4.5, dt);
      pointerEase.y = damp(pointerEase.y, pointerNdc.y, 4.5, dt);

      raycaster.setFromCamera(pointerEase, camera);
      if (raycaster.ray.intersectPlane(plane, hitPoint)) {
        pointerWorld.lerp(hitPoint, 1 - Math.exp(-dt * 8));
      }
      uniforms.uPointer.value.copy(pointerWorld);
      pointerStrength = damp(pointerStrength, pointerInside ? 1 : 0, 4, dt);
      uniforms.uPointerStrength.value = pointerStrength;

      if (!drag.active) {
        autoSpin += dt * (reduced ? 0 : 0.045 + spinVelocity * 0.0004);
        dragYaw += spinVelocity * dt;
        spinVelocity *= Math.exp(-dt * 2.6);
      }

      scrollProgress = damp(scrollProgress, scrollTarget, 3, dt);

      group.rotation.y = autoSpin + dragYaw + pointerEase.x * 0.3;
      group.rotation.x = dragPitch - pointerEase.y * 0.18 + scrollProgress * 0.18;
      group.position.x = baseGroupX;
      group.position.y = baseGroupY + scrollProgress * 0.45;
      group.scale.setScalar(baseGroupScale * (1 + scrollProgress * 0.12));

      camera.position.z = baseCameraZ.value - scrollProgress * 0.65;

      ringA.rotation.z += dt * 0.07;
      ringB.rotation.z -= dt * 0.05;
      ringMaterialA.opacity = 0.16 * (1 - uniforms.uMorph2.value * 0.65);
      ringMaterialB.opacity = 0.12 * (1 - uniforms.uMorph2.value * 0.5);

      cursorRing.visible = !coarse;
      if (!coarse) {
        cursorRing.position.copy(pointerWorld);
        cursorMaterial.opacity = damp(cursorMaterial.opacity, pointerInside ? 0.28 : 0, 6, dt);
        cursorRing.scale.setScalar(1 + pointerStrength * 0.25 + Math.sin(elapsed * 2.4) * 0.04);
      }

      pulses.forEach((pulse) => {
        pulse.age += dt;
      });
      pulseRings.forEach((slot) => {
        if (!slot.active) return;
        slot.age += dt;
        const p = clamp(slot.age / slot.life, 0, 1);
        slot.mesh.scale.setScalar(0.22 + slot.age * 5.1);
        slot.material.opacity = Math.pow(1 - p, 1.6) * 0.55;
        if (p >= 1) {
          slot.active = false;
          slot.mesh.visible = false;
        }
      });
      updatePulseUniforms();

      render();
    };

    const start = () => {
      resize();
      if (!raf) raf = requestAnimationFrame(tick);
    };

    start();

    return () => {
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);

      pointGeometry.dispose();
      pointMaterial.dispose();
      auraMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      ringA.geometry.dispose();
      ringA.material.dispose();
      ringB.geometry.dispose();
      ringB.material.dispose();
      pulseRings.forEach((slot) => {
        slot.mesh.geometry.dispose();
        slot.material.dispose();
      });
      cursorRing.geometry.dispose();
      cursorMaterial.dispose();
      glowTexture.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [containerRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_74%_44%,rgba(99,102,241,0.13),transparent_52%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,#0a0a0b_0%,rgba(10,10,11,0.9)_30%,rgba(10,10,11,0.6)_52%,rgba(10,10,11,0.34)_72%,rgba(10,10,11,0.5)_100%)]" />
      <div className="absolute inset-0 bg-ink-900/40 lg:hidden" />
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-ink-900 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-900 via-ink-900/80 to-transparent" />
    </div>
  );
}
