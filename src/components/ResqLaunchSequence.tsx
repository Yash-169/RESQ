import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export interface ResqLaunchSequenceProps {
  /** Gates the forward zoom-through reveal until auth/profile hydration completes */
  ready?: boolean;
  /** Fired once the pin zooms completely clear of the viewport (or on tap/skip once ready) */
  onComplete: () => void;
}

const PIN_PATH =
  'M 64.000 18.000 ' +
  'C 87.196 18.000 106.000 36.804 106.000 60.000 ' +
  'C 106.000 74.000 97.600 89.200 87.700 98.700 ' +
  'C 87.100 99.450 86.550 99.450 85.950 98.750 ' +
  'C 84.850 97.650 83.750 96.600 82.650 95.600 ' +
  'C 82.150 95.150 81.750 95.250 81.400 96.050 ' +
  'C 76.500 103.500 70.800 111.300 64.850 118.550 ' +
  'C 64.400 119.150 64.220 119.300 64.000 119.300 ' +
  'C 63.780 119.300 63.600 119.150 63.150 118.550 ' +
  'C 57.200 111.300 51.500 103.500 46.600 96.050 ' +
  'C 46.250 95.250 45.850 95.150 45.350 95.600 ' +
  'C 44.250 96.600 43.150 97.650 42.050 98.750 ' +
  'C 41.450 99.450 40.900 99.450 40.300 98.700 ' +
  'C 30.400 89.200 22.000 74.000 22.000 60.000 ' +
  'C 22.000 36.804 40.804 18.000 64.000 18.000 Z';

const SIREN_DOME_PATH =
  'M 64.000 44.680 ' +
  'C 67.200 44.680 69.500 45.200 71.150 46.850 ' +
  'C 72.050 47.750 72.350 48.700 72.650 50.100 ' +
  'C 74.350 57.600 76.050 65.100 77.450 71.700 ' +
  'C 77.850 73.550 77.150 74.450 75.450 75.150 ' +
  'C 72.200 76.450 68.300 77.080 64.000 77.080 ' +
  'C 59.700 77.080 55.800 76.450 52.550 75.150 ' +
  'C 50.850 74.450 50.150 73.550 50.550 71.700 ' +
  'C 51.950 65.100 53.650 57.600 55.350 50.100 ' +
  'C 55.650 48.700 55.950 47.750 56.850 46.850 ' +
  'C 58.500 45.200 60.800 44.680 64.000 44.680 Z';

const SIREN_GLINT_PATH =
  'M 60.100 49.000 ' +
  'C 61.550 49.000 62.350 49.350 62.050 50.350 ' +
  'C 60.150 55.600 57.450 61.800 55.450 66.200 ' +
  'C 55.200 66.750 54.800 66.600 54.950 65.900 ' +
  'C 55.900 61.300 57.200 55.500 58.250 50.700 ' +
  'C 58.600 49.300 59.050 49.000 60.100 49.000 Z';

// Timeline milestones in milliseconds (single unbroken #FFFFFF canvas -> float -> zoom reveal)
const RING_STAGGER = [
  { size: 216, border: 'rgba(0,0,0,0.04)', startMs: 60, durMs: 680 },
  { size: 340, border: 'rgba(0,0,0,0.04)', startMs: 140, durMs: 720 },
  { size: 468, border: 'rgba(0,0,0,0.035)', startMs: 200, durMs: 760 },
] as const;

const PIN_IN_START_MS = 800;
const PIN_IN_END_MS = 1250;
const DOME_STROKE_START_MS = 1150;
const DOME_STROKE_END_MS = 1670;
const DOME_FILL_START_MS = 1280;
const DOME_FILL_END_MS = 1680;
const GLINT_STROKE_START_MS = 1400;
const GLINT_STROKE_END_MS = 1740;
const GLINT_FILL_START_MS = 1470;
const GLINT_FILL_END_MS = 1750;
const FLOAT_START_MS = 950;
const FLOAT_RAMP_END_MS = 1350;
const FLOAT_CYCLE_MS = 1400;
const ZOOM_START_MS = 2150;
const ZOOM_DURATION_MS = 820;

const BASE_PIN_SCALE = 1.16; // Subtle ~14% refinement (~148.5 x 167 px over 128 x 144 viewBox)

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function windowProgress(elapsedMs: number, startMs: number, endMs: number): number {
  if (endMs <= startMs) return elapsedMs >= endMs ? 1 : 0;
  return clamp01((elapsedMs - startMs) / (endMs - startMs));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeLaunchCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3.2);
}

// Smooth ease-in-out float wave: translateY(0 -> -8px -> 0) & breathing scale(1 -> 1.02 -> 1)
function computePinFloat(totalMs: number): {
  lift: number;
  floatY: number;
  breathScale: number;
} {
  if (totalMs <= FLOAT_START_MS) {
    return { lift: 0, floatY: 0, breathScale: 1 };
  }
  const ramp = easeInOutCubic(
    windowProgress(totalMs, FLOAT_START_MS, FLOAT_RAMP_END_MS)
  );
  const phase = (totalMs - FLOAT_START_MS) / FLOAT_CYCLE_MS;
  const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
  const lift = wave * ramp;
  return {
    lift,
    floatY: -8 * lift,
    breathScale: 1 + 0.02 * lift,
  };
}

export const ResqLaunchSequence: React.FC<ResqLaunchSequenceProps> = ({
  ready = true,
  onComplete,
}) => {
  const uid = useId().replace(/:/g, '');
  const apertureMaskId = `resq-launch-aperture-${uid}`;
  const domeClipId = `resq-launch-dome-clip-${uid}`;
  const glintClipId = `resq-launch-glint-clip-${uid}`;
  const shadowGradId = `resq-launch-shadow-grad-${uid}`;
  const shadowBlurId = `resq-launch-shadow-blur-${uid}`;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const readyRef = useRef(ready);
  readyRef.current = ready;

  const [dims, setDims] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [timeline, setTimeline] = useState<{
    totalMs: number;
    zoomStartTotalMs: number | null;
  }>({
    totalMs: 0,
    zoomStartTotalMs: null,
  });
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDims({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    update();

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const finishNow = useCallback(() => {
    setFinished(true);
    if (!completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current();
    }
  }, []);

  useEffect(() => {
    if (finished) return;

    let rafId = 0;
    let startTs: number | null = null;
    let zoomStartElapsed: number | null = null;

    if (reducedMotion) {
      const holdMs = 140;
      const fadeMs = 180;
      const tickReduced = (ts: number) => {
        if (startTs === null) startTs = ts;
        const totalMs = ts - startTs;
        if (totalMs >= holdMs && readyRef.current && zoomStartElapsed === null) {
          zoomStartElapsed = totalMs;
        }
        setTimeline({ totalMs, zoomStartTotalMs: zoomStartElapsed });
        if (zoomStartElapsed !== null && totalMs - zoomStartElapsed >= fadeMs) {
          finishNow();
          return;
        }
        rafId = window.requestAnimationFrame(tickReduced);
      };
      rafId = window.requestAnimationFrame(tickReduced);
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    const tick = (ts: number) => {
      if (startTs === null) startTs = ts;
      const totalMs = ts - startTs;

      if (totalMs >= ZOOM_START_MS && readyRef.current && zoomStartElapsed === null) {
        zoomStartElapsed = totalMs;
      }

      setTimeline({ totalMs, zoomStartTotalMs: zoomStartElapsed });

      if (zoomStartElapsed !== null && totalMs - zoomStartElapsed >= ZOOM_DURATION_MS) {
        finishNow();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [finishNow, finished, reducedMotion]);

  const cx = dims.w * 0.5;
  const cy = dims.h * 0.5;

  const anim = useMemo(() => {
    const maxScale = Math.ceil((Math.hypot(cx, cy) / 30) * 1.35);

    if (reducedMotion) {
      const fadeElapsed =
        timeline.zoomStartTotalMs !== null
          ? timeline.totalMs - timeline.zoomStartTotalMs
          : 0;
      const fadeAlpha = 1 - easeOutCubic(clamp01(fadeElapsed / 180));
      return {
        rings: RING_STAGGER.map((ring) => ({
          ...ring,
          scale: 1,
          opacity: fadeAlpha,
        })),
        pinCenterY: cy,
        pinScale: BASE_PIN_SCALE,
        pinOpacity: fadeAlpha,
        shadowScale: 1,
        shadowOpacity: fadeAlpha,
        domeStrokeOpacity: 0,
        domeStrokeOffset: 0,
        domeFillOpacity: fadeAlpha,
        domeClipY: 44,
        domeClipH: 34,
        glintStrokeOpacity: 0,
        glintStrokeOffset: 0,
        glintFillOpacity: fadeAlpha,
        glintClipY: 48,
        glintClipH: 20,
        isZooming: false,
        redTintOpacity: fadeAlpha,
        innerOpacity: fadeAlpha,
        backdropOpacity: fadeAlpha,
      };
    }

    const { totalMs, zoomStartTotalMs } = timeline;
    const isZooming = zoomStartTotalMs !== null;
    const zoomMs = isZooming ? Math.max(0, totalMs - zoomStartTotalMs) : 0;
    const z = clamp01(zoomMs / ZOOM_DURATION_MS);

    // 0.0s - 0.8s+: Subtle 4% concentric rings fade in, then quietly dissolve as zoom starts
    const ringZoomFade = isZooming ? 1 - easeOutCubic(clamp01(z / 0.28)) : 1;
    const rings = RING_STAGGER.map((ring) => {
      const p = windowProgress(totalMs, ring.startMs, ring.startMs + ring.durMs);
      const eased = easeLaunchCubic(p);
      return {
        ...ring,
        scale: lerp(0.96, 1, eased),
        opacity: eased * ringZoomFade,
      };
    });

    // 0.8s - 1.25s: Outer pin scales/blends in (0.86 -> 1.00 of BASE_PIN_SCALE)
    const pinIn = easeLaunchCubic(
      windowProgress(totalMs, PIN_IN_START_MS, PIN_IN_END_MS)
    );
    const pinOpacity = pinIn;

    // 1.15s - 1.67s: Siren dome stroke draw -> fill reveal
    const domeStrokeP = windowProgress(
      totalMs,
      DOME_STROKE_START_MS,
      DOME_STROKE_END_MS
    );
    const domeStrokeOffset = lerp(
      100,
      0,
      easeLaunchCubic(clamp01(domeStrokeP / 0.74))
    );
    const domeStrokeOpacity =
      domeStrokeP <= 0
        ? 0
        : domeStrokeP < 0.14
          ? domeStrokeP / 0.14
          : domeStrokeP <= 0.74
            ? 1
            : 1 - (domeStrokeP - 0.74) / 0.26;

    const domeFillP = easeLaunchCubic(
      windowProgress(totalMs, DOME_FILL_START_MS, DOME_FILL_END_MS)
    );
    const domeFillOpacity = clamp01(domeFillP / 0.16);
    const domeClipY = lerp(63, 44, domeFillP);
    const domeClipH = lerp(2, 34, domeFillP);

    // 1.40s - 1.75s: Siren glint stroke draw -> fill reveal
    const glintStrokeP = windowProgress(
      totalMs,
      GLINT_STROKE_START_MS,
      GLINT_STROKE_END_MS
    );
    const glintStrokeOffset = lerp(
      100,
      0,
      easeLaunchCubic(clamp01(glintStrokeP / 0.72))
    );
    const glintStrokeOpacity =
      glintStrokeP <= 0
        ? 0
        : glintStrokeP < 0.18
          ? glintStrokeP / 0.18
          : glintStrokeP <= 0.72
            ? 1
            : 1 - (glintStrokeP - 0.72) / 0.28;

    const glintFillP = easeLaunchCubic(
      windowProgress(totalMs, GLINT_FILL_START_MS, GLINT_FILL_END_MS)
    );
    const glintFillOpacity = clamp01(glintFillP / 0.2);
    const glintClipY = 48.5;
    const glintClipH = lerp(0, 19, glintFillP);

    // Alive weighted hover float + dynamic ground shadow (latched cleanly into zoom with zero jump)
    const activeFloat = computePinFloat(isZooming ? zoomStartTotalMs : totalMs);

    const pinCenterY = isZooming
      ? cy + lerp(activeFloat.floatY, 0, easeOutCubic(clamp01(z / 0.28)))
      : cy + activeFloat.floatY;

    const baseFloatingScale = BASE_PIN_SCALE * lerp(0.86, 1, pinIn) * activeFloat.breathScale;
    const zoomEntryScale = BASE_PIN_SCALE * activeFloat.breathScale;
    const pinScale = isZooming
      ? zoomEntryScale * Math.pow(maxScale / zoomEntryScale, easeInOutCubic(z))
      : baseFloatingScale;

    // Ground shadow shrinks & softens as pin rises, deepens as it settles, and fades on zoom
    const shadowZoomFade = isZooming ? 1 - easeOutCubic(clamp01(z / 0.22)) : 1;
    const shadowScale = lerp(1, 0.82, activeFloat.lift);
    const shadowOpacity =
      pinOpacity * lerp(1, 0.56, activeFloat.lift) * shadowZoomFade;

    const innerOpacity = isZooming ? 1 - easeOutCubic(clamp01(z / 0.24)) : 1;
    const redTintOpacity = isZooming
      ? 1 - easeOutCubic(clamp01((z - 0.1) / 0.8))
      : pinOpacity;

    return {
      rings,
      pinCenterY,
      pinScale,
      pinOpacity,
      shadowScale,
      shadowOpacity,
      domeStrokeOpacity,
      domeStrokeOffset,
      domeFillOpacity,
      domeClipY,
      domeClipH,
      glintStrokeOpacity,
      glintStrokeOffset,
      glintFillOpacity,
      glintClipY,
      glintClipH,
      isZooming,
      redTintOpacity,
      innerOpacity,
      backdropOpacity: 1,
    };
  }, [cx, cy, reducedMotion, timeline]);

  if (finished) return null;

  // Ground shadow sits directly beneath the resting pin tip (tip y = cy + 57.3 * 1.16 ≈ cy + 66.5)
  const shadowY = cy + 79;

  return (
    <div
      ref={rootRef}
      role="presentation"
      onClick={() => {
        if (readyRef.current) {
          finishNow();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        minHeight: '100dvh',
        overflow: 'hidden',
        cursor: ready ? 'pointer' : 'default',
        touchAction: 'manipulation',
      }}
    >
      {/* Single unbroken pure white (#FFFFFF) canvas + floating pin + dynamic shadow -> zoom reveal */}
      <svg
        width={dims.w}
        height={dims.h}
        viewBox={`0 0 ${dims.w} ${dims.h}`}
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          opacity: anim.backdropOpacity,
        }}
      >
        <defs>
          <mask
            id={apertureMaskId}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={dims.w}
            height={dims.h}
          >
            <rect x="0" y="0" width={dims.w} height={dims.h} fill="#FFFFFF" />
            {anim.isZooming ? (
              <g
                transform={`translate(${cx}, ${anim.pinCenterY}) scale(${anim.pinScale}) translate(-64, -62)`}
              >
                <path d={PIN_PATH} fill="#000000" />
              </g>
            ) : null}
          </mask>

          <clipPath id={domeClipId}>
            <rect
              x="44"
              y={anim.domeClipY}
              width="40"
              height={anim.domeClipH}
            />
          </clipPath>

          <clipPath id={glintClipId}>
            <rect
              x="52"
              y={anim.glintClipY}
              width="14"
              height={anim.glintClipH}
            />
          </clipPath>

          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(15, 23, 42, 0.14)" />
            <stop offset="65%" stopColor="rgba(15, 23, 42, 0.06)" />
            <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
          </radialGradient>

          <filter
            id={shadowBlurId}
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
          >
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
        </defs>

        {/* Pure white canvas punched open cleanly by the expanding RESQ pin */}
        <rect
          x="0"
          y="0"
          width={dims.w}
          height={dims.h}
          fill="#FFFFFF"
          mask={`url(#${apertureMaskId})`}
        />

        {/* Subtle 4% concentric rings fading in on pure white (0.0s - 0.8s+) */}
        {anim.rings.map((ring) =>
          ring.opacity > 0.005 ? (
            <circle
              key={ring.size}
              cx={cx}
              cy={cy}
              r={ring.size * 0.5 * ring.scale}
              fill="none"
              stroke={ring.border}
              strokeWidth="1"
              opacity={ring.opacity}
            />
          ) : null
        )}

        {/* Dynamic soft ground shadow beneath the floating pin tip */}
        {anim.shadowOpacity > 0.005 ? (
          <g
            transform={`translate(${cx}, ${shadowY}) scale(${anim.shadowScale})`}
            opacity={anim.shadowOpacity}
          >
            <ellipse
              cx="0"
              cy="0"
              rx="24"
              ry="6"
              fill={`url(#${shadowGradId})`}
              filter={`url(#${shadowBlurId})`}
            />
          </g>
        ) : null}

        {/* Exact same single SVG pin element: scales in, floats with breathing scale, zooms open */}
        {anim.pinOpacity > 0.005 ? (
          <g
            transform={`translate(${cx}, ${anim.pinCenterY}) scale(${anim.pinScale}) translate(-64, -62)`}
          >
            <path
              d={PIN_PATH}
              fill="#E11920"
              fillOpacity={anim.redTintOpacity}
            />

            {anim.innerOpacity > 0.005 ? (
              <g opacity={anim.innerOpacity}>
                {anim.domeStrokeOpacity > 0.005 ? (
                  <path
                    d={SIREN_DOME_PATH}
                    pathLength={100}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="100"
                    strokeDashoffset={anim.domeStrokeOffset}
                    strokeOpacity={anim.domeStrokeOpacity}
                  />
                ) : null}

                {anim.domeFillOpacity > 0.005 ? (
                  <path
                    d={SIREN_DOME_PATH}
                    fill="#FFFFFF"
                    fillOpacity={anim.domeFillOpacity}
                    clipPath={`url(#${domeClipId})`}
                  />
                ) : null}

                {anim.glintStrokeOpacity > 0.005 ? (
                  <path
                    d={SIREN_GLINT_PATH}
                    pathLength={100}
                    fill="none"
                    stroke="#E11920"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="100"
                    strokeDashoffset={anim.glintStrokeOffset}
                    strokeOpacity={anim.glintStrokeOpacity}
                  />
                ) : null}

                {anim.glintFillOpacity > 0.005 ? (
                  <path
                    d={SIREN_GLINT_PATH}
                    fill="#E11920"
                    fillOpacity={anim.glintFillOpacity}
                    clipPath={`url(#${glintClipId})`}
                  />
                ) : null}
              </g>
            ) : null}
          </g>
        ) : null}
      </svg>
    </div>
  );
};

export default ResqLaunchSequence;
