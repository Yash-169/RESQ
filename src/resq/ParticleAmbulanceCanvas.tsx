import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type ParticleCanvasVariant = 'dark' | 'light';

interface ParticleAmbulanceCanvasProps {
  className?: string;
  variant?: ParticleCanvasVariant;
}

const DARK_BACKDROP_HEX = '#08090B';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function detectSoftwareWebGLFromContext(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined
): boolean {
  if (!gl) return true;
  try {
    let rendererInfo = String(gl.getParameter(gl.RENDERER) ?? '');
    if (!/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererInfo)) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        rendererInfo = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
      }
    }
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererInfo
    );
  } catch {
    return true;
  }
}

interface ParticleBuffers {
  geometry: THREE.BufferGeometry;
  count: number;
}

/**
 * Generates an iconic, multi-layered 3D point-cloud ambulance silhouette:
 * - Kind 0: High-density structural contour filaments & bevels
 * - Kind 1: Soft translucent volumetric interior micro-grain
 * - Kind 2: Rear wake dispersion taper (-X exhaust/slipstream dissolve)
 * - Kind 3: Roof lightbar & flank cross accents
 */
function buildAmbulanceParticles(
  isCompactScene: boolean,
  variant: ParticleCanvasVariant
): ParticleBuffers {
  const rand = createSeededRandom(20261221);
  const isLight = variant === 'light';

  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const alphas: number[] = [];
  const phases: number[] = [];
  const kinds: number[] = [];

  const silverCore = new THREE.Color(isLight ? '#0F172A' : '#FFFFFF');
  const silverEdge = new THREE.Color(isLight ? '#334155' : '#E6E6EC');
  const silverMist = new THREE.Color(isLight ? '#475569' : '#C4C4CE');
  const wakeAccent = new THREE.Color(isLight ? '#059669' : '#FF5C97');
  const ecgPink = new THREE.Color(isLight ? '#E11920' : '#FF2D78');
  const ecgPinkSoft = new THREE.Color(isLight ? '#E11920' : '#FF5C97');

  const pushPoint = (
    x: number,
    y: number,
    z: number,
    color: THREE.Color,
    size: number,
    alpha: number,
    kind: number
  ) => {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    sizes.push(size);
    alphas.push(alpha);
    phases.push(rand() * Math.PI * 2);
    kinds.push(kind);
  };

  const sampleSegment = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    steps: number,
    jitter: number,
    color: THREE.Color,
    sizeMin: number,
    sizeMax: number,
    alphaMin: number,
    alphaMax: number,
    kind = 0
  ) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = (rand() - 0.5) * jitter;
      const jy = (rand() - 0.5) * jitter;
      const jz = (rand() - 0.5) * jitter;
      pushPoint(
        THREE.MathUtils.lerp(ax, bx, t) + jx,
        THREE.MathUtils.lerp(ay, by, t) + jy,
        THREE.MathUtils.lerp(az, bz, t) + jz,
        color,
        THREE.MathUtils.lerp(sizeMin, sizeMax, rand()),
        THREE.MathUtils.lerp(alphaMin, alphaMax, rand()),
        kind
      );
    }
  };

  const sampleArcZ = (
    cx: number,
    cy: number,
    z: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    steps: number,
    jitter: number,
    color: THREE.Color,
    size: number,
    alpha: number
  ) => {
    for (let i = 0; i <= steps; i++) {
      const a = THREE.MathUtils.lerp(startAngle, endAngle, i / steps);
      pushPoint(
        cx + Math.cos(a) * radius + (rand() - 0.5) * jitter,
        cy + Math.sin(a) * radius + (rand() - 0.5) * jitter,
        z + (rand() - 0.5) * jitter,
        color,
        size * (0.85 + rand() * 0.3),
        alpha * (0.8 + rand() * 0.25),
        0
      );
    }
  };

  const densityScale = isCompactScene ? 0.78 : 1.0;
  const s = (n: number) => Math.max(8, Math.round(n * densityScale));

  // Ambulance chassis dimensions (pointing +X forward, +Y up, Z width)
  const halfW = 0.78;
  const cabHalfW = 0.72;
  const rearX = -1.78;
  const seamX = 0.42;
  const hoodBaseX = 1.18;
  const noseX = 1.78;
  const floorY = -0.52;
  const beltY = 0.06;
  const boxTopY = 0.88;
  const cabRoofY = 0.72;
  const hoodY = 0.08;

  // 1. Symmetrical left/right silhouette filaments (+Z and -Z)
  for (const side of [-1, 1]) {
    const zBox = side * halfW;
    const zCab = side * cabHalfW;

    // Patient module crisp perimeter
    sampleSegment(rearX, floorY, zBox, seamX, floorY, zBox, s(70), 0.016, silverCore, 1.5, 2.5, 0.55, 0.9);
    sampleSegment(rearX, floorY, zBox, rearX, boxTopY - 0.08, zBox, s(48), 0.015, silverEdge, 1.4, 2.2, 0.45, 0.82);
    sampleSegment(rearX + 0.06, boxTopY, zBox, seamX - 0.05, boxTopY, zBox, s(74), 0.014, silverCore, 1.6, 2.6, 0.65, 0.95);
    sampleSegment(seamX, floorY, zBox, seamX, boxTopY - 0.04, zBox, s(46), 0.014, silverCore, 1.4, 2.3, 0.55, 0.88);
    // Roof chamfer & beltline trim
    sampleSegment(rearX, boxTopY - 0.08, zBox, rearX + 0.06, boxTopY, zBox, s(10), 0.01, silverCore, 1.5, 2.3, 0.7, 0.95);
    sampleSegment(rearX + 0.04, beltY, zBox, seamX, beltY, zBox, s(56), 0.012, silverEdge, 1.2, 2.0, 0.45, 0.78);
    sampleSegment(rearX + 0.08, beltY - 0.14, zBox, seamX - 0.04, beltY - 0.14, zBox, s(42), 0.012, silverMist, 1.1, 1.8, 0.3, 0.58);

    // Side patient observation window
    sampleSegment(-0.98, 0.24, zBox, -0.05, 0.24, zBox, s(28), 0.01, silverEdge, 1.3, 2.0, 0.5, 0.82);
    sampleSegment(-0.98, 0.64, zBox, -0.05, 0.64, zBox, s(28), 0.01, silverEdge, 1.3, 2.0, 0.5, 0.82);
    sampleSegment(-0.98, 0.24, zBox, -0.98, 0.64, zBox, s(16), 0.01, silverEdge, 1.3, 2.0, 0.5, 0.82);
    sampleSegment(-0.05, 0.24, zBox, -0.05, 0.64, zBox, s(16), 0.01, silverEdge, 1.3, 2.0, 0.5, 0.82);

    // Cab profile: A-pillar, windshield, hood, front fender & nose
    sampleSegment(seamX, floorY, zCab, noseX - 0.08, floorY, zCab, s(48), 0.015, silverCore, 1.4, 2.3, 0.52, 0.88);
    sampleSegment(seamX, cabRoofY, zCab, 0.78, cabRoofY, zCab, s(22), 0.012, silverCore, 1.6, 2.5, 0.68, 0.96);
    sampleSegment(0.78, cabRoofY, zCab, hoodBaseX, hoodY + 0.08, zCab, s(34), 0.012, silverCore, 1.6, 2.6, 0.7, 0.98);
    sampleSegment(hoodBaseX, hoodY + 0.08, zCab, noseX - 0.05, hoodY - 0.05, zCab, s(28), 0.014, silverCore, 1.6, 2.5, 0.68, 0.96);
    sampleSegment(noseX - 0.05, hoodY - 0.05, zCab, noseX, floorY + 0.08, zCab, s(26), 0.014, silverCore, 1.5, 2.4, 0.65, 0.92);
    // Cab side door & window sill
    sampleSegment(seamX + 0.06, beltY - 0.04, zCab, hoodBaseX - 0.02, beltY - 0.04, zCab, s(26), 0.01, silverEdge, 1.3, 2.0, 0.45, 0.76);
    sampleSegment(0.86, floorY + 0.08, zCab, 0.86, cabRoofY - 0.08, zCab, s(20), 0.01, silverMist, 1.2, 1.8, 0.35, 0.62);

    // Wheel wells + dual concentric tire / rim rings (Rear X=-0.92, Front X=1.22)
    for (const wx of [-0.92, 1.22]) {
      const wheelY = floorY - 0.04;
      sampleArcZ(wx, wheelY, zBox * 0.96, 0.34, 0, Math.PI * 2, s(44), 0.012, silverCore, 1.6, 0.85);
      sampleArcZ(wx, wheelY, zBox * 0.98, 0.21, 0, Math.PI * 2, s(28), 0.008, silverEdge, 1.3, 0.65);
      sampleArcZ(wx, wheelY, zBox * 0.96, 0.41, 0.15, Math.PI - 0.15, s(26), 0.012, silverEdge, 1.4, 0.72);
    }

    // Subtle flank Star-of-Life / Medical Cross contour on rear flank
    const crossCx = -1.36;
    const crossCy = 0.44;
    const crossArm = 0.16;
    const crossThick = 0.045;
    sampleSegment(crossCx - crossArm, crossCy - crossThick, zBox * 1.01, crossCx + crossArm, crossCy - crossThick, zBox * 1.01, s(12), 0.006, ecgPinkSoft, 1.5, 2.1, 0.6, 0.88, 3);
    sampleSegment(crossCx - crossArm, crossCy + crossThick, zBox * 1.01, crossCx + crossArm, crossCy + crossThick, zBox * 1.01, s(12), 0.006, ecgPinkSoft, 1.5, 2.1, 0.6, 0.88, 3);
    sampleSegment(crossCx - crossThick, crossCy - crossArm, zBox * 1.01, crossCx - crossThick, crossCy + crossArm, zBox * 1.01, s(12), 0.006, ecgPinkSoft, 1.5, 2.1, 0.6, 0.88, 3);
    sampleSegment(crossCx + crossThick, crossCy - crossArm, zBox * 1.01, crossCx + crossThick, crossCy + crossArm, zBox * 1.01, s(12), 0.006, ecgPinkSoft, 1.5, 2.1, 0.6, 0.88, 3);
  }

  // 2. Transverse cross-ribs (connecting -Z to +Z for crisp 3D depth)
  const crossRibs: Array<[number, number, number]> = [
    [rearX + 0.06, boxTopY, halfW],
    [-0.9, boxTopY, halfW],
    [-0.1, boxTopY, halfW],
    [seamX - 0.05, boxTopY, halfW],
    [rearX, floorY, halfW],
    [rearX, beltY, halfW],
    [seamX, cabRoofY, cabHalfW],
    [0.78, cabRoofY, cabHalfW],
    [hoodBaseX, hoodY + 0.08, cabHalfW],
    [noseX - 0.05, hoodY - 0.05, cabHalfW],
    [noseX, floorY + 0.08, cabHalfW],
    [noseX, floorY + 0.24, cabHalfW * 0.88],
  ];

  for (const [rx, ry, rw] of crossRibs) {
    sampleSegment(rx, ry, -rw, rx, ry, rw, s(32), 0.014, silverCore, 1.4, 2.3, 0.55, 0.88);
  }

  // Subtle front headlight & grille micro-accents
  for (const side of [-1, 1]) {
    sampleArcZ(noseX + 0.01, floorY + 0.34, side * (cabHalfW - 0.16), 0.075, 0, Math.PI * 2, s(14), 0.008, silverCore, 1.8, 0.95);
  }

  // 3. Surgical #FF2D78 ECG-Pink roof light-bar & rear roof beacons
  const lightbarX = 0.62;
  const lightbarY = boxTopY + 0.095;
  for (let i = 0; i < s(150); i++) {
    const zPos = (rand() - 0.5) * 1.12;
    const xPos = lightbarX + (rand() - 0.5) * 0.14;
    const yPos = lightbarY + (rand() - 0.5) * 0.06;
    const isCore = Math.abs(zPos) > 0.16;
    pushPoint(
      xPos,
      yPos,
      zPos,
      isCore ? ecgPink : ecgPinkSoft,
      isCore ? 2.6 + rand() * 1.4 : 1.9 + rand() * 1.0,
      isCore ? 0.85 + rand() * 0.15 : 0.6 + rand() * 0.25,
      3
    );
  }

  // Rear top edge pink micro-beacon dots
  for (const side of [-1, 1]) {
    for (let i = 0; i < s(22); i++) {
      pushPoint(
        rearX + 0.05 + (rand() - 0.5) * 0.06,
        boxTopY + 0.03 + (rand() - 0.5) * 0.04,
        side * (halfW - 0.16) + (rand() - 0.5) * 0.08,
        ecgPink,
        2.2 + rand() * 1.0,
        0.78 + rand() * 0.2,
        3
      );
    }
  }

  // 4. Soft luminous interior volumetric micro-grain (feathery body mist)
  const mistCount = s(1200);
  for (let i = 0; i < mistCount; i++) {
    const inCab = rand() < 0.26;
    let px: number;
    let py: number;
    let pz: number;
    if (inCab) {
      const t = rand();
      px = THREE.MathUtils.lerp(seamX, noseX - 0.04, t);
      const maxH = THREE.MathUtils.lerp(cabRoofY, hoodY + 0.05, Math.pow(t, 1.35));
      py = THREE.MathUtils.lerp(floorY + 0.04, maxH, rand());
      pz = (rand() - 0.5) * cabHalfW * 1.85;
    } else {
      px = THREE.MathUtils.lerp(rearX, seamX, rand());
      py = THREE.MathUtils.lerp(floorY + 0.04, boxTopY - 0.03, rand());
      pz = (rand() - 0.5) * halfW * 1.85;
    }

    // Bias surface brightness slightly outward for Fresnel shell feel
    const edgeBias = Math.min(1, Math.abs(pz) / halfW);
    const fadeTail = THREE.MathUtils.smoothstep(px, rearX - 0.05, rearX + 0.55);
    pushPoint(
      px,
      py,
      pz,
      edgeBias > 0.72 ? silverEdge : silverMist,
      0.95 + rand() * 1.35,
      (0.08 + edgeBias * 0.18) * (0.38 + fadeTail * 0.62) * (isLight ? 1.25 : 1.0),
      1
    );
  }

  // 5. Rear slipstream / wake taper (ethereal dissolving tail behind ambulance)
  const wakeCount = s(520);
  for (let i = 0; i < wakeCount; i++) {
    const dist = Math.pow(rand(), 1.45) * 1.85;
    const px = rearX - 0.04 - dist;
    const spreadY = 0.08 + dist * 0.18;
    const py = THREE.MathUtils.lerp(floorY + 0.08, boxTopY - 0.06, rand()) + (rand() - 0.5) * spreadY;
    const pz = (rand() - 0.5) * (halfW * 1.82 + dist * 0.25);
    const decay = Math.max(0, 1 - dist / 1.85);
    const isAccent = rand() < (isLight ? 0.14 : 0.065);
    pushPoint(
      px,
      py,
      pz,
      isAccent ? wakeAccent : silverMist,
      (0.85 + rand() * 1.35) * (0.45 + decay * 0.55),
      decay * decay * (isAccent ? 0.48 : 0.34) * (isLight ? 1.3 : 1.0),
      2
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geometry.computeBoundingSphere();

  return { geometry, count: positions.length / 3 };
}

/**
 * Ambient calibrated optical micro-grain field matching the active backdrop.
 */
function buildAmbientGrain(
  isCompactScene: boolean,
  variant: ParticleCanvasVariant
): THREE.BufferGeometry {
  const rand = createSeededRandom(994012);
  const isLight = variant === 'light';
  const count = isCompactScene ? 720 : 1200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const phases = new Float32Array(count);
  const kinds = new Float32Array(count);

  const starTint = new THREE.Color(isLight ? '#475569' : '#D8DAE2');
  const emeraldSpeck = new THREE.Color('#059669');
  const accentSpeck = new THREE.Color(isLight ? '#E11920' : '#FF2D78');

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * 18;
    positions[i * 3 + 1] = (rand() - 0.5) * 11;
    positions[i * 3 + 2] = -2.5 - rand() * 4.5;

    const r = rand();
    const c =
      isLight && r < 0.05
        ? emeraldSpeck
        : r < (isLight ? 0.075 : 0.03)
          ? accentSpeck
          : starTint;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    sizes[i] = (0.65 + rand() * 1.15) * (isLight ? 1.15 : 1.0);
    alphas[i] = (0.06 + Math.pow(rand(), 2.2) * 0.22) * (isLight ? 1.25 : 1.0);
    phases[i] = rand() * Math.PI * 2;
    kinds[i] = 4;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Generates surgical #FF2D78 ECG waveform points along a clean horizontal datum.
 */
function buildEcgTraceGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const width = 5.4;
  const segments = 180;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = (t - 0.5) * width;
    // Normalized beat window near t = 0.52
    const u = (t - 0.52) * 18;
    let y = 0;
    if (Math.abs(u) < 4.5) {
      // P wave
      y += Math.exp(-Math.pow(u + 2.3, 2) * 2.2) * 0.045;
      // Q dip
      y -= Math.exp(-Math.pow(u + 0.55, 2) * 12) * 0.055;
      // R sharp spike
      y += Math.exp(-Math.pow(u, 2) * 22) * 0.26;
      // S dip
      y -= Math.exp(-Math.pow(u - 0.5, 2) * 15) * 0.085;
      // T wave
      y += Math.exp(-Math.pow(u - 2.0, 2) * 1.4) * 0.065;
    }
    pts.push(new THREE.Vector3(x, y, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aPhase;
  attribute float aKind;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMotionFactor;
  uniform float uBaseScale;
  uniform float uSizeScale;
  uniform float uAlphaScale;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

  void main() {
    vec3 pos = position;
    if (aKind < 3.5) {
      pos *= uBaseScale;
    }
    float motion = uMotionFactor;

    if (aKind < 0.5) {
      // Crisp contours: ultra-subtle micro-calibration breathing
      pos.y += sin(uTime * 0.85 + aPhase) * 0.004 * motion;
    } else if (aKind < 1.5) {
      // Interior mist: gentle internal shimmer
      pos.x += cos(uTime * 0.7 + aPhase) * 0.008 * motion;
      pos.y += sin(uTime * 0.9 + aPhase * 1.3) * 0.008 * motion;
    } else if (aKind < 2.5) {
      // Rear wake taper: subtle rearward drift
      float drift = fract(uTime * 0.14 + aPhase * 0.159) * 0.24 * motion;
      pos.x -= drift;
      pos.y += sin(uTime * 1.2 + aPhase) * 0.012 * motion;
    } else if (aKind < 3.5) {
      // Siren light-bar / medical cross accent
      pos.y += sin(uTime * 1.1 + aPhase) * 0.002 * motion;
    } else {
      // Ambient grain
      pos.y += sin(uTime * 0.22 + aPhase) * 0.025 * motion;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float distAtten = clamp(7.8 / max(1.0, -mvPosition.z), 0.55, 2.4);
    gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * distAtten, 1.25, 14.0);

    float pulse = 1.0;
    if (aKind > 2.5 && aKind < 3.5) {
      float beacon = 0.78 + 0.22 * sin(uTime * 3.4 + aPhase * 0.35);
      pulse = mix(0.92, beacon, motion);
    } else if (aKind > 3.5) {
      pulse = mix(0.85, 0.7 + 0.3 * sin(uTime * 0.65 + aPhase), motion);
    }

    vColor = aColor;
    vAlpha = clamp(aAlpha * uAlphaScale * pulse * (aKind < 0.5 ? 1.15 : 1.0), 0.0, 1.0);
    vKind = aKind;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float soft = smoothstep(0.5, 0.06, d);
    float core = smoothstep(0.3, 0.0, d);
    float mask = vKind < 0.5 || (vKind > 2.5 && vKind < 3.5)
      ? mix(soft, core * 1.35, 0.6)
      : soft * 0.9;

    gl_FragColor = vec4(vColor, vAlpha * mask);
  }
`;

export const ParticleAmbulanceCanvas: React.FC<ParticleAmbulanceCanvasProps> = ({
  className = '',
  variant = 'dark',
}) => {
  const isLight = variant === 'light';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;

    const getSize = () => {
      const rect = container.getBoundingClientRect();
      return {
        width: Math.max(1, Math.floor(rect.width || window.innerWidth || 1)),
        height: Math.max(1, Math.floor(rect.height || window.innerHeight || 1)),
      };
    };

    const initial = getSize();
    const isCompactScene = initial.width < 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: isLight,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGLFromContext(renderer.getContext());

    const getPixelRatio = () =>
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = isLight
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    if (isLight) {
      renderer.setClearColor(0x000000, 0);
    } else {
      renderer.setClearColor(new THREE.Color(DARK_BACKDROP_HEX), 1);
    }
    renderer.setPixelRatio(getPixelRatio());
    renderer.setSize(initial.width, initial.height, false);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'none';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = isLight ? null : new THREE.Color(DARK_BACKDROP_HEX);

    const camera = new THREE.PerspectiveCamera(
      34,
      initial.width / initial.height,
      0.1,
      50
    );
    camera.position.set(0, 0.08, 9.4);
    camera.lookAt(0, 0, 0);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Focal assembly (orbital concentric rings + crosshair + particle ambulance)
    const focalGroup = new THREE.Group();
    scene.add(focalGroup);

    const updateFocalLayout = (w: number, h: number) => {
      const compact = w < 960;
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      camera.fov = compact ? 38 : 34;
      camera.updateProjectionMatrix();

      if (compact) {
        focalGroup.position.set(0, isLight ? 0.68 : 0.42, 0);
        focalGroup.scale.setScalar(isLight ? 0.96 : 0.92);
      } else {
        focalGroup.position.set(0, isLight ? 0.52 : 0.28, 0);
        focalGroup.scale.setScalar(isLight ? 1.04 : 1.0);
      }
    };

    // Concentric calibrated orbital rings (centered behind middle/upper viewport)
    const ringRadii = [1.45, 2.08, 2.74, 3.44];
    const ringOpacities = isLight
      ? [0.16, 0.12, 0.085, 0.055]
      : [0.13, 0.1, 0.075, 0.05];
    const ringSegments = 168;

    ringRadii.forEach((radius, idx) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < ringSegments; i++) {
        const theta = (i / ringSegments) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(Math.cos(theta) * radius, Math.sin(theta) * radius, -0.6)
        );
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const ringMat = new THREE.LineBasicMaterial({
        color: isLight ? '#334155' : '#D8DAE4',
        transparent: true,
        opacity: ringOpacities[idx],
        depthWrite: false,
      });
      disposables.push(ringGeo, ringMat);
      focalGroup.add(new THREE.LineLoop(ringGeo, ringMat));
    });

    // Hairline telemetry crosshairs intersecting center of orbital field
    const crosshairGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4.2, 0, -0.62),
      new THREE.Vector3(4.2, 0, -0.62),
      new THREE.Vector3(0, -3.9, -0.62),
      new THREE.Vector3(0, 3.9, -0.62),
    ]);
    const crosshairMat = new THREE.LineBasicMaterial({
      color: isLight ? '#475569' : '#D8DAE4',
      transparent: true,
      opacity: isLight ? 0.09 : 0.07,
      depthWrite: false,
    });
    disposables.push(crosshairGeo, crosshairMat);
    focalGroup.add(new THREE.LineSegments(crosshairGeo, crosshairMat));

    // Calibrated ECG baseline waveform positioned subtly below chassis
    const ecgGeo = buildEcgTraceGeometry();
    const ecgMat = new THREE.LineBasicMaterial({
      color: isLight ? '#059669' : '#FF2D78',
      transparent: true,
      opacity: isLight ? 0.38 : 0.3,
      depthWrite: false,
    });
    disposables.push(ecgGeo, ecgMat);
    const ecgLine = new THREE.Line(ecgGeo, ecgMat);
    ecgLine.position.set(0.08, -1.02, -0.35);
    focalGroup.add(ecgLine);

    // 2. Sculpted 3D Particle Ambulance Rig
    const ambulanceRig = new THREE.Group();
    const baseYaw = -0.52;
    const basePitch = 0.19;
    const baseRoll = 0.03;
    ambulanceRig.rotation.set(basePitch, baseYaw, baseRoll);
    focalGroup.add(ambulanceRig);

    const { geometry: ambulanceGeo } = buildAmbulanceParticles(
      isCompactScene,
      variant
    );
    const grainGeo = buildAmbientGrain(isCompactScene, variant);

    const particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: getPixelRatio() },
      uMotionFactor: { value: prefersReducedMotion ? 0 : 1 },
      uBaseScale: { value: 0.87 },
      uSizeScale: { value: isLight ? 1.24 : 1.0 },
      uAlphaScale: { value: isLight ? 1.28 : 1.0 },
    };

    const particleMat = new THREE.ShaderMaterial({
      uniforms: particleUniforms,
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    disposables.push(ambulanceGeo, grainGeo, particleMat);

    const ambulancePoints = new THREE.Points(ambulanceGeo, particleMat);
    ambulanceRig.add(ambulancePoints);

    const ambientPoints = new THREE.Points(grainGeo, particleMat);
    scene.add(ambientPoints);

    updateFocalLayout(initial.width, initial.height);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let contextLost = false;
    const timer = new THREE.Timer();
    timer.connect(document);

    const renderFrame = (elapsed: number) => {
      if (disposed || contextLost) return;
      const motion = prefersReducedMotion ? 0 : 1;
      particleUniforms.uTime.value = elapsed;
      particleUniforms.uMotionFactor.value = motion;

      if (motion > 0) {
        ambulanceRig.rotation.y = baseYaw + Math.sin(elapsed * 0.24) * 0.075;
        ambulanceRig.rotation.x = basePitch + Math.cos(elapsed * 0.19) * 0.025;
        ambulanceRig.position.y = Math.sin(elapsed * 0.42) * 0.035;
        ecgMat.opacity = isLight
          ? 0.28 + 0.1 * Math.sin(elapsed * 2.1)
          : 0.2 + 0.08 * Math.sin(elapsed * 2.1);
      } else {
        ambulanceRig.rotation.set(basePitch, baseYaw, baseRoll);
        ambulanceRig.position.set(0, 0, 0);
        ecgMat.opacity = isLight ? 0.3 : 0.22;
      }

      renderer.render(scene, camera);
    };

    const afterDraw = (cb: () => void) => {
      if (disposed || contextLost) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        timeoutId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || contextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const scheduleTick = () => {
      if (disposed || contextLost || prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(() => {
          if (disposed || contextLost || prefersReducedMotion) return;
          timer.update();
          renderFrame(timer.getElapsed());
          scheduleTick();
        });
      } else {
        rafId = window.requestAnimationFrame((timestamp) => {
          if (disposed || contextLost || prefersReducedMotion) return;
          timer.update(timestamp);
          renderFrame(timer.getElapsed());
          scheduleTick();
        });
      }
    };

    // Initial render
    renderFrame(0);
    if (!prefersReducedMotion) {
      scheduleTick();
    }

    const handleResize = () => {
      if (disposed || contextLost) return;
      const { width, height } = getSize();
      const pr = getPixelRatio();
      particleUniforms.uPixelRatio.value = pr;
      renderer.setPixelRatio(pr);
      renderer.setSize(width, height, false);
      updateFocalLayout(width, height);
      if (prefersReducedMotion) {
        renderFrame(0);
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', handleResize);
    }

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      if (prefersReducedMotion) {
        renderFrame(0);
      } else {
        timer.reset();
        timer.update();
        scheduleTick();
      }
    };
    reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      timer.dispose();
      resizeObserver?.disconnect();
      if (!resizeObserver) {
        window.removeEventListener('resize', handleResize);
      }
      reducedMotionQuery?.removeEventListener?.(
        'change',
        handleReducedMotionChange
      );
      canvas.removeEventListener('webglcontextlost', handleContextLost);

      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [variant, isLight]);

  if (webglUnavailable) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${
          isLight ? 'bg-transparent' : 'bg-[#08090B]'
        } ${className}`}
      >
        <svg
          className="h-full w-full opacity-55"
          viewBox="0 0 1200 800"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="600"
            cy="340"
            r="145"
            stroke={isLight ? '#334155' : '#D8DAE4'}
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <circle
            cx="600"
            cy="340"
            r="220"
            stroke={isLight ? '#334155' : '#D8DAE4'}
            strokeOpacity="0.11"
            strokeWidth="1"
          />
          <circle
            cx="600"
            cy="340"
            r="300"
            stroke={isLight ? '#334155' : '#D8DAE4'}
            strokeOpacity="0.07"
            strokeWidth="1"
          />
          <path
            d="M320 460H540L564 418L594 498L616 444L632 460H880"
            stroke={isLight ? '#059669' : '#FF2D78'}
            strokeOpacity="0.34"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${
        isLight ? 'bg-transparent' : 'bg-[#08090B]'
      } ${className}`}
    >
      <div ref={mountRef} className="absolute inset-0" />
      <div
        className={`absolute inset-0 ${
          isLight
            ? 'bg-[radial-gradient(ellipse_82%_70%_at_50%_42%,rgba(221,228,238,0)_35%,rgba(190,202,218,0.28)_100%)]'
            : 'bg-[radial-gradient(ellipse_76%_64%_at_50%_42%,rgba(8,9,11,0)_28%,rgba(8,9,11,0.56)_100%)]'
        }`}
      />
    </div>
  );
};
