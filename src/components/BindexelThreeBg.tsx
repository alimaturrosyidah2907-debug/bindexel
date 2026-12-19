/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useEffect, useRef} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export interface BindexelThreeBgProps {
  primaryHex: string;
  accentHex: string;
  darkMode: boolean;
}

interface TileSeed {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  floatSpeed: number;
  floatAmp: number;
  rotSpeedX: number;
  rotSpeedY: number;
  phase: number;
  tintMix: number;
  isAccentRing?: boolean;
}

// Pre-allocated math helpers at module scope to avoid per-frame GC allocations
const _dummy = new THREE.Object3D();
const _targetPrimary = new THREE.Color();
const _targetAccent = new THREE.Color();
const _targetBg = new THREE.Color();
const _targetLightTint = new THREE.Color();
const _currentPrimary = new THREE.Color('#2563EB');
const _currentAccent = new THREE.Color('#38BDF8');
const _currentBg = new THREE.Color('#ECF2FA');
const _tmpColor = new THREE.Color();
const _whiteColor = new THREE.Color('#FFFFFF');
const _darkTintColor = new THREE.Color('#1E293B');

function createRoundedPixelGeometry(size: number, radius: number, depth: number): THREE.ExtrudeGeometry {
  const s = size / 2;
  const r = Math.min(radius, s * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r);
  shape.quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s);
  shape.quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r);
  shape.quadraticCurveTo(-s, -s, -s + r, -s);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.max(0.025, depth * 0.28),
    bevelSize: Math.max(0.025, size * 0.055),
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.center();
  return geo;
}

function createHollowPixelFrameGeometry(outer: number, inner: number, radius: number, depth: number): THREE.ExtrudeGeometry {
  const o = outer / 2;
  const r = Math.min(radius, o * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-o + r, -o);
  shape.lineTo(o - r, -o);
  shape.quadraticCurveTo(o, -o, o, -o + r);
  shape.lineTo(o, o - r);
  shape.quadraticCurveTo(o, o, o - r, o);
  shape.lineTo(-o + r, o);
  shape.quadraticCurveTo(-o, o, -o, o - r);
  shape.lineTo(-o, -o + r);
  shape.quadraticCurveTo(-o, -o, -o + r, -o);

  const h = inner / 2;
  const hr = Math.min(radius * 0.65, h * 0.4);
  const hole = new THREE.Path();
  hole.moveTo(-h + hr, -h);
  hole.lineTo(h - hr, -h);
  hole.quadraticCurveTo(h, -h, h, -h + hr);
  hole.lineTo(h, h - hr);
  hole.quadraticCurveTo(h, h, h - hr, h);
  hole.lineTo(-h + hr, h);
  hole.quadraticCurveTo(-h, h, -h, h - hr);
  hole.lineTo(-h, -h + hr);
  hole.quadraticCurveTo(-h, -h, -h + hr, -h);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.center();
  return geo;
}

function createSoftBokehTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isValidHex(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex);
}

export const BindexelThreeBg: React.FC<BindexelThreeBgProps> = ({
  primaryHex,
  accentHex,
  darkMode,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef({
    primaryHex: isValidHex(primaryHex) ? primaryHex : '#2563EB',
    accentHex: isValidHex(accentHex) ? accentHex : '#38BDF8',
    darkMode,
  });

  useEffect(() => {
    themeRef.current = {
      primaryHex: isValidHex(primaryHex) ? primaryHex : '#2563EB',
      accentHex: isValidHex(accentHex) ? accentHex : '#38BDF8',
      darkMode,
    };
  }, [primaryHex, accentHex, darkMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Seed initial colors immediately so first frame matches active theme
    const initTheme = themeRef.current;
    _currentPrimary.set(initTheme.primaryHex);
    _currentAccent.set(initTheme.accentHex);
    _currentBg.set(initTheme.darkMode ? '#060B16' : '#ECF2FA');
    scene.fog = new THREE.FogExp2(_currentBg.getHex(), 0.022);

    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      90
    );
    camera.position.set(0, 0.4, 21);

    // Mandatory studio environment map for crisp metallic/glass highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Warm/cool balanced studio lighting rig (no flat ambient-only light)
    const hemiLight = new THREE.HemisphereLight(0xf0f6ff, 0x94a3b8, initTheme.darkMode ? 0.85 : 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6eb, initTheme.darkMode ? 1.55 : 1.85);
    keyLight.position.set(12, 16, 14);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(_currentAccent.getHex(), initTheme.darkMode ? 1.45 : 1.05);
    rimLight.position.set(-14, -6, 10);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(_currentPrimary.getHex(), initTheme.darkMode ? 22 : 12, 42, 1.5);
    accentPoint.position.set(8, 5, 6);
    scene.add(accentPoint);

    // Root parallax container
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const rand = seededRandom(20261218);

    // 1. Floating Beveled Glass Pixel Cubes (InstancedMesh) — Bindexel signature motif
    const TILE_COUNT = 52;
    const pixelGeo = createRoundedPixelGeometry(0.95, 0.19, 0.24);
    const pixelMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.18,
      transparent: true,
      opacity: initTheme.darkMode ? 0.56 : 0.48,
      envMapIntensity: 1.15,
    });
    const pixelTiles = new THREE.InstancedMesh(pixelGeo, pixelMat, TILE_COUNT);
    pixelTiles.frustumCulled = false;

    const tileSeeds: TileSeed[] = [];
    for (let i = 0; i < TILE_COUNT; i++) {
      // Bias slightly toward left/right/upper/lower margins so edges behind cards feel rich
      const sideBias = rand() < 0.72 ? (rand() < 0.5 ? -1 : 1) * (6.5 + rand() * 14) : (rand() - 0.5) * 16;
      const yPos = (rand() - 0.5) * 18;
      const zPos = -14 + rand() * 17;
      const baseScale = 0.55 + rand() * 1.15;
      tileSeeds.push({
        x: sideBias,
        y: yPos,
        z: zPos,
        rx: rand() * Math.PI * 2,
        ry: rand() * Math.PI * 2,
        rz: rand() * Math.PI * 2,
        sx: baseScale * (0.9 + rand() * 0.22),
        sy: baseScale * (0.9 + rand() * 0.22),
        sz: baseScale * (0.85 + rand() * 0.35),
        floatSpeed: 0.28 + rand() * 0.42,
        floatAmp: 0.38 + rand() * 0.65,
        rotSpeedX: (rand() - 0.5) * 0.28,
        rotSpeedY: (rand() - 0.5) * 0.34,
        phase: rand() * Math.PI * 2,
        tintMix: rand(),
      });
    }
    worldGroup.add(pixelTiles);

    // 2. Sculpted Hollow Pixel Binder Frames (composite accent silhouettes on outer flanks)
    const FRAME_COUNT = 12;
    const frameGeo = createHollowPixelFrameGeometry(1.75, 1.12, 0.28, 0.16);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.82,
      transparent: true,
      opacity: initTheme.darkMode ? 0.58 : 0.42,
      envMapIntensity: 1.3,
    });
    const frameMeshes = new THREE.InstancedMesh(frameGeo, frameMat, FRAME_COUNT);
    frameMeshes.frustumCulled = false;

    const frameSeeds: TileSeed[] = [];
    for (let i = 0; i < FRAME_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      frameSeeds.push({
        x: side * (9.5 + rand() * 9.5),
        y: (rand() - 0.5) * 14,
        z: -9 + rand() * 11,
        rx: rand() * Math.PI,
        ry: rand() * Math.PI,
        rz: rand() * Math.PI,
        sx: 0.85 + rand() * 0.95,
        sy: 0.85 + rand() * 0.95,
        sz: 0.9 + rand() * 0.4,
        floatSpeed: 0.22 + rand() * 0.26,
        floatAmp: 0.45 + rand() * 0.55,
        rotSpeedX: (rand() - 0.5) * 0.18,
        rotSpeedY: (rand() - 0.5) * 0.22,
        phase: rand() * Math.PI * 2,
        tintMix: i / Math.max(1, FRAME_COUNT - 1),
      });
    }
    worldGroup.add(frameMeshes);

    // 3. Harmonic Data Wave Lattice (echoes Bindexel sleep/mood/finance analytics curves)
    const waveSegX = 46;
    const waveSegZ = 18;
    const waveGeo = new THREE.PlaneGeometry(46, 20, waveSegX, waveSegZ);
    waveGeo.rotateX(-Math.PI / 2.25);
    const wavePosAttr = waveGeo.attributes.position as THREE.BufferAttribute;
    const waveBaseY = new Float32Array(wavePosAttr.count);
    const waveBaseX = new Float32Array(wavePosAttr.count);
    const waveBaseZ = new Float32Array(wavePosAttr.count);
    for (let i = 0; i < wavePosAttr.count; i++) {
      waveBaseX[i] = wavePosAttr.getX(i);
      waveBaseY[i] = wavePosAttr.getY(i);
      waveBaseZ[i] = wavePosAttr.getZ(i);
    }

    const waveWireMat = new THREE.MeshBasicMaterial({
      color: _currentPrimary.clone(),
      wireframe: true,
      transparent: true,
      opacity: initTheme.darkMode ? 0.19 : 0.12,
      depthWrite: false,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveWireMat);
    waveMesh.position.set(0, -6.2, -9.5);
    worldGroup.add(waveMesh);

    const waveFillMat = new THREE.MeshPhysicalMaterial({
      color: _currentAccent.clone(),
      roughness: 0.6,
      metalness: 0.1,
      transparent: true,
      opacity: initTheme.darkMode ? 0.08 : 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waveFillMesh = new THREE.Mesh(waveGeo, waveFillMat);
    waveFillMesh.position.set(0, -6.26, -9.5);
    worldGroup.add(waveFillMesh);

    // 4. Composite Orbital Halo Sculpture (upper-right atmospheric focal ring peeking behind UI)
    const orbitalGroup = new THREE.Group();
    orbitalGroup.position.set(11.2, 4.6, -11.5);

    const ringOuterGeo = new THREE.TorusGeometry(4.4, 0.065, 16, 84);
    const ringOuterMat = new THREE.MeshStandardMaterial({
      color: _currentPrimary.clone(),
      roughness: 0.2,
      metalness: 0.88,
      transparent: true,
      opacity: initTheme.darkMode ? 0.42 : 0.28,
    });
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    orbitalGroup.add(ringOuter);

    const ringInnerGeo = new THREE.TorusGeometry(3.35, 0.04, 12, 72);
    const ringInnerMat = new THREE.MeshStandardMaterial({
      color: _currentAccent.clone(),
      roughness: 0.25,
      metalness: 0.82,
      transparent: true,
      opacity: initTheme.darkMode ? 0.35 : 0.24,
    });
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.x = Math.PI * 0.32;
    orbitalGroup.add(ringInner);

    // Tiny orbital pixel satellites around the halo
    const satGeo = createRoundedPixelGeometry(0.42, 0.08, 0.14);
    const satMat = new THREE.MeshStandardMaterial({
      color: _currentAccent.clone(),
      roughness: 0.22,
      metalness: 0.65,
      emissive: _currentPrimary.clone(),
      emissiveIntensity: initTheme.darkMode ? 0.4 : 0.15,
    });
    const satCount = 8;
    const satellites = new THREE.Group();
    for (let i = 0; i < satCount; i++) {
      const a = (i / satCount) * Math.PI * 2;
      const sat = new THREE.Mesh(satGeo, satMat);
      sat.position.set(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0);
      sat.rotation.set(a, a * 0.5, 0);
      satellites.add(sat);
    }
    orbitalGroup.add(satellites);
    worldGroup.add(orbitalGroup);

    // Mirror subtle secondary orbital cluster at bottom-left
    const orbitalLeftGroup = new THREE.Group();
    orbitalLeftGroup.position.set(-12.5, -3.2, -13);
    const leftRingGeo = new THREE.TorusGeometry(3.6, 0.055, 14, 72);
    const leftRing = new THREE.Mesh(leftRingGeo, ringInnerMat);
    orbitalLeftGroup.add(leftRing);
    worldGroup.add(orbitalLeftGroup);

    // 5. Soft Luminous Constellation Dust (Points with procedural radial bokeh texture)
    const PARTICLE_COUNT = 180;
    const particleGeo = new THREE.BufferGeometry();
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pColors = new Float32Array(PARTICLE_COUNT * 3);
    const pSpeeds = new Float32Array(PARTICLE_COUNT);
    const pPhases = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pPositions[i * 3] = (rand() - 0.5) * 42;
      pPositions[i * 3 + 1] = (rand() - 0.5) * 24;
      pPositions[i * 3 + 2] = -18 + rand() * 24;
      pSpeeds[i] = 0.16 + rand() * 0.32;
      pPhases[i] = rand() * Math.PI * 2;
      pColors[i * 3] = _currentAccent.r;
      pColors[i * 3 + 1] = _currentAccent.g;
      pColors[i * 3 + 2] = _currentAccent.b;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

    const bokehTexture = createSoftBokehTexture(64);
    const particleMat = new THREE.PointsMaterial({
      size: 0.44,
      map: bokehTexture,
      vertexColors: true,
      transparent: true,
      opacity: initTheme.darkMode ? 0.62 : 0.45,
      depthWrite: false,
      blending: initTheme.darkMode ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    worldGroup.add(particles);

    // Pre-compile shaders on hardware WebGL to prevent first-frame hitch
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth pointer & scroll parallax tracking
    let targetPointerX = 0;
    let targetPointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let targetScrollY = window.scrollY || 0;
    let smoothScrollY = targetScrollY;

    const onPointerMove = (e: PointerEvent) => {
      targetPointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetPointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    const onScroll = () => {
      targetScrollY = window.scrollY || 0;
    };
    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };

    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('resize', onResize, {passive: true});

    let lastDarkMode = initTheme.darkMode;
    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastTimestamp = performance.now();

    const updateInstanceColors = (dark: boolean) => {
      _targetLightTint.copy(dark ? _darkTintColor : _whiteColor);
      for (let i = 0; i < TILE_COUNT; i++) {
        const mix = tileSeeds[i].tintMix;
        if (mix < 0.42) {
          _tmpColor.copy(_currentPrimary).lerp(_targetLightTint, dark ? 0.14 : 0.32);
        } else if (mix < 0.78) {
          _tmpColor.copy(_currentAccent).lerp(_targetLightTint, dark ? 0.12 : 0.38);
        } else {
          _tmpColor.copy(_targetLightTint).lerp(_currentAccent, dark ? 0.32 : 0.18);
        }
        pixelTiles.setColorAt(i, _tmpColor);
      }
      if (pixelTiles.instanceColor) pixelTiles.instanceColor.needsUpdate = true;

      for (let i = 0; i < FRAME_COUNT; i++) {
        const mix = frameSeeds[i].tintMix;
        _tmpColor.copy(_currentPrimary).lerp(_currentAccent, mix);
        frameMeshes.setColorAt(i, _tmpColor);
      }
      if (frameMeshes.instanceColor) frameMeshes.instanceColor.needsUpdate = true;

      const colorAttr = particleGeo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const t = (i % 10) / 9;
        _tmpColor.copy(_currentPrimary).lerp(_currentAccent, t);
        if (!dark) _tmpColor.lerp(_whiteColor, 0.18);
        colorAttr.setXYZ(i, _tmpColor.r, _tmpColor.g, _tmpColor.b);
      }
      colorAttr.needsUpdate = true;
    };

    // Initial tint assignment
    updateInstanceColors(initTheme.darkMode);

    let colorDirty = true;
    const stepScene = (dt: number) => {
      const clampedDt = Math.min(dt, 0.05);
      elapsed += clampedDt;

      const cfg = themeRef.current;
      _targetPrimary.set(cfg.primaryHex);
      _targetAccent.set(cfg.accentHex);
      _targetBg.set(cfg.darkMode ? '#060B16' : '#ECF2FA');

      // Exponentially damp color transitions when user changes theme live
      const colorDiff =
        Math.abs(_currentPrimary.r - _targetPrimary.r) +
        Math.abs(_currentPrimary.g - _targetPrimary.g) +
        Math.abs(_currentPrimary.b - _targetPrimary.b) +
        Math.abs(_currentAccent.r - _targetAccent.r) +
        Math.abs(_currentAccent.g - _targetAccent.g) +
        Math.abs(_currentAccent.b - _targetAccent.b);

      const dampFactor = 1 - Math.exp(-5.5 * clampedDt);
      if (colorDiff > 0.002 || lastDarkMode !== cfg.darkMode || colorDirty) {
        _currentPrimary.lerp(_targetPrimary, dampFactor);
        _currentAccent.lerp(_targetAccent, dampFactor);
        _currentBg.lerp(_targetBg, dampFactor);

        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(_currentBg);
        }
        rimLight.color.copy(_currentAccent);
        accentPoint.color.copy(_currentPrimary);
        waveWireMat.color.copy(_currentPrimary);
        waveFillMat.color.copy(_currentAccent);
        ringOuterMat.color.copy(_currentPrimary);
        ringInnerMat.color.copy(_currentAccent);
        satMat.color.copy(_currentAccent);
        satMat.emissive.copy(_currentPrimary);

        if (lastDarkMode !== cfg.darkMode) {
          lastDarkMode = cfg.darkMode;
          hemiLight.intensity = cfg.darkMode ? 0.85 : 1.35;
          keyLight.intensity = cfg.darkMode ? 1.55 : 1.85;
          rimLight.intensity = cfg.darkMode ? 1.45 : 1.05;
          accentPoint.intensity = cfg.darkMode ? 22 : 12;
          pixelMat.opacity = cfg.darkMode ? 0.56 : 0.48;
          frameMat.opacity = cfg.darkMode ? 0.58 : 0.42;
          waveWireMat.opacity = cfg.darkMode ? 0.19 : 0.12;
          waveFillMat.opacity = cfg.darkMode ? 0.08 : 0.055;
          ringOuterMat.opacity = cfg.darkMode ? 0.42 : 0.28;
          ringInnerMat.opacity = cfg.darkMode ? 0.35 : 0.24;
          satMat.emissiveIntensity = cfg.darkMode ? 0.4 : 0.15;
          particleMat.opacity = cfg.darkMode ? 0.62 : 0.45;
          particleMat.blending = cfg.darkMode ? THREE.AdditiveBlending : THREE.NormalBlending;
          particleMat.needsUpdate = true;
        }

        updateInstanceColors(cfg.darkMode);
        colorDirty = false;
      }

      // Smooth pointer & scroll parallax
      const pDamp = 1 - Math.exp(-3.2 * clampedDt);
      smoothPointerX += (targetPointerX - smoothPointerX) * pDamp;
      smoothPointerY += (targetPointerY - smoothPointerY) * pDamp;
      smoothScrollY += (targetScrollY - smoothScrollY) * pDamp;

      camera.position.x = smoothPointerX * 1.15;
      camera.position.y = 0.4 - smoothPointerY * 0.72 - Math.min(2.6, smoothScrollY * 0.0022);
      camera.lookAt(0, 0, -4);

      worldGroup.rotation.y = smoothPointerX * 0.045;
      worldGroup.rotation.x = smoothPointerY * 0.025;

      // Animate floating beveled pixel tiles
      for (let i = 0; i < TILE_COUNT; i++) {
        const s = tileSeeds[i];
        const bob = Math.sin(elapsed * s.floatSpeed + s.phase) * s.floatAmp;
        const driftX = Math.cos(elapsed * s.floatSpeed * 0.55 + s.phase) * 0.22;
        _dummy.position.set(s.x + driftX, s.y + bob, s.z);
        _dummy.rotation.set(
          s.rx + elapsed * s.rotSpeedX,
          s.ry + elapsed * s.rotSpeedY,
          s.rz + Math.sin(elapsed * 0.25 + s.phase) * 0.18
        );
        _dummy.scale.set(s.sx, s.sy, s.sz);
        _dummy.updateMatrix();
        pixelTiles.setMatrixAt(i, _dummy.matrix);
      }
      pixelTiles.instanceMatrix.needsUpdate = true;

      // Animate hollow pixel frames
      for (let i = 0; i < FRAME_COUNT; i++) {
        const s = frameSeeds[i];
        const bob = Math.sin(elapsed * s.floatSpeed + s.phase) * s.floatAmp;
        _dummy.position.set(s.x, s.y + bob, s.z);
        _dummy.rotation.set(
          s.rx + elapsed * s.rotSpeedX,
          s.ry + elapsed * s.rotSpeedY,
          s.rz
        );
        _dummy.scale.set(s.sx, s.sy, s.sz);
        _dummy.updateMatrix();
        frameMeshes.setMatrixAt(i, _dummy.matrix);
      }
      frameMeshes.instanceMatrix.needsUpdate = true;

      // Animate harmonic analytics wave mesh
      for (let i = 0; i < wavePosAttr.count; i++) {
        const wx = waveBaseX[i];
        const wz = waveBaseZ[i];
        const y =
          waveBaseY[i] +
          Math.sin(wx * 0.22 + elapsed * 0.65) * 0.68 +
          Math.cos(wz * 0.34 - elapsed * 0.48) * 0.45 +
          Math.sin((wx + wz) * 0.16 + elapsed * 0.38) * 0.32;
        wavePosAttr.setY(i, y);
      }
      wavePosAttr.needsUpdate = true;

      // Rotate orbital rings
      orbitalGroup.rotation.z = elapsed * 0.085;
      orbitalGroup.rotation.x = Math.sin(elapsed * 0.19) * 0.26 + 0.32;
      orbitalGroup.rotation.y = Math.cos(elapsed * 0.16) * 0.22 - 0.25;
      ringInner.rotation.y = -elapsed * 0.18;
      satellites.rotation.z = elapsed * 0.14;

      orbitalLeftGroup.rotation.z = -elapsed * 0.07;
      orbitalLeftGroup.rotation.x = 0.45 + Math.cos(elapsed * 0.15) * 0.2;
      orbitalLeftGroup.rotation.y = Math.sin(elapsed * 0.12) * 0.25;

      // Gentle upward drift on ambient constellation dust
      const posArr = particleGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        let py = posArr.getY(i) + pSpeeds[i] * clampedDt * 0.55;
        if (py > 12.5) py = -12.5;
        const px = posArr.getX(i) + Math.sin(elapsed * 0.35 + pPhases[i]) * clampedDt * 0.08;
        posArr.setXY(i, px, py);
      }
      posArr.needsUpdate = true;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        frameId = window.setTimeout(tick, 220);
        return;
      }
      const now = performance.now();
      const dt = (now - lastTimestamp) / 1000;
      lastTimestamp = now;

      stepScene(dt);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    // Draw initial crisp frame immediately
    stepScene(0.016);
    renderer.render(scene, camera);

    if (!prefersReducedMotion) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);

      pixelGeo.dispose();
      pixelMat.dispose();
      frameGeo.dispose();
      frameMat.dispose();
      waveGeo.dispose();
      waveWireMat.dispose();
      waveFillMat.dispose();
      ringOuterGeo.dispose();
      ringOuterMat.dispose();
      ringInnerGeo.dispose();
      ringInnerMat.dispose();
      satGeo.dispose();
      satMat.dispose();
      leftRingGeo.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      bokehTexture.dispose();
      envRT.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    />
  );
};
