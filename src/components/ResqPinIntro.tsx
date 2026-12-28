import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export type ResqPinIntroBackdrop = 'slate-mist' | 'white';
export type ResqPinIntroSpeed = 'snappy' | 'balanced' | 'slow';

export interface ResqPinIntroProps {
  /** 'slate-mist' matches index.html & HomeScreen seamlessly; 'white' uses pure #FFFFFF */
  backdrop?: ResqPinIntroBackdrop;
  /** Total intro duration: snappy (1.15s), balanced (1.4s), slow (1.9s) */
  speed?: ResqPinIntroSpeed;
  /** Fired once the pin zooms completely clear of the screen (or on tap/skip) */
  onComplete?: () => void;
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

const SPEED_MS: Record<ResqPinIntroSpeed, number> = {
  snappy: 1150,
  balanced: 1400,
  slow: 1900,
};

const INTRO_STYLES = `
@keyframes resqIntroAuraSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.resq-intro-aura-spin {
  animation: resqIntroAuraSpin 4.2s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .resq-intro-aura-spin {
    animation: none !important;
  }
}
`;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function seg(u: number, start: number, end: number): number {
  if (end <= start) return u >= end ? 1 : 0;
  return clamp01((u - start) / (end - start));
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

export const ResqPinIntro: React.FC<ResqPinIntroProps> = ({
  backdrop = 'slate-mist',
  speed = 'balanced',
  onComplete,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `resq-intro-bg-${uid}`;
  const apertureMaskId = `resq-intro-aperture-${uid}`;
  const cutoutMaskId = `resq-intro-cutout-${uid}`;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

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

  const [u, setU] = useState(0);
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
    setU(1);
    setFinished(true);
    if (!completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current?.();
    }
  }, []);

  useEffect(() => {
    if (finished) return;
    const totalMs = reducedMotion ? 160 : SPEED_MS[speed];
    let rafId = 0;
    let startTs: number | null = null;

    const tick = (ts: number) => {
      if (startTs === null) startTs = ts;
      const nextU = clamp01((ts - startTs) / totalMs);
      setU(nextU);
      if (nextU >= 1) {
        finishNow();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [finishNow, finished, reducedMotion, speed]);

  const cx = dims.w * 0.5;
  const cy = dims.h * 0.5;

  const anim = useMemo(() => {
    // Pin's shortest inner notch radius from centroid (64, 62) is ~38 units; divide by 30 * 1.35 to guarantee all 4 corners clear cleanly.
    const maxScale = Math.ceil((Math.hypot(cx, cy) / 30) * 1.35);

    if (reducedMotion) {
      return {
        pinScale: 0.72,
        pinOffsetY: 0,
        auraScale: 0,
        auraOpacity: 0,
        whitePinOpacity: 0,
        brandPinOpacity: 1 - easeOutCubic(u),
        isZooming: false,
        zoomScale: maxScale,
        redTintOpacity: 0,
        domeOpacity: 0,
        backdropOpacity: 1 - easeOutCubic(u),
      };
    }

    // Beat 1 (0.00 -> 0.44): Weightless floating logo over softly rotating beacon aura
    const b1 = seg(u, 0.0, 0.44);
    const floatY =
      b1 < 0.65
        ? lerp(0, -10, easeInOutCubic(b1 / 0.65))
        : lerp(-10, -4, easeInOutCubic((b1 - 0.65) / 0.35));
    const floatScale = lerp(0.68, 0.78, easeInOutCubic(b1));

    // Beat 2 (0.44 -> 0.62): Aura collapses inward; pin locks to center and steps forward
    const b2 = seg(u, 0.44, 0.62);
    const auraCondense = easeInOutCubic(seg(u, 0.44, 0.56));
    const auraScale = lerp(1.08, 0.14, auraCondense);
    const auraOpacity = 1 - auraCondense;

    const pinOffsetY = lerp(floatY, 0, easeInOutCubic(b2));
    // Subtle tuck then step forward into zoom (0.78 -> 0.70 -> 0.88)
    const pinScale =
      u < 0.44
        ? floatScale
        : b2 < 0.45
          ? lerp(0.78, 0.70, easeInOutCubic(b2 / 0.45))
          : lerp(0.70, 0.88, easeInOutCubic((b2 - 0.45) / 0.55));

    const brandSwap = easeOutCubic(seg(u, 0.46, 0.56));
    const whitePinOpacity = u < 0.62 ? 1 - brandSwap : 0;
    const brandPinOpacity = u < 0.62 ? brandSwap : 0;

    // Beat 3 (0.62 -> 0.98): Pin glides exponentially toward the camera and opens directly into the live app
    const isZooming = u >= 0.62;
    const b3 = seg(u, 0.62, 0.98);
    const zoomScale = 0.88 * Math.pow(maxScale / 0.88, easeInOutCubic(b3));
    const redTintOpacity = isZooming ? 1 - easeOutCubic(seg(u, 0.66, 0.94)) : 0;
    const domeOpacity = isZooming ? 1 - easeOutCubic(seg(u, 0.62, 0.78)) : 0;

    return {
      pinScale,
      pinOffsetY,
      auraScale,
      auraOpacity,
      whitePinOpacity,
      brandPinOpacity,
      isZooming,
      zoomScale,
      redTintOpacity,
      domeOpacity,
      backdropOpacity: 1,
    };
  }, [cx, cy, reducedMotion, u]);

  if (finished) return null;

  const isMist = backdrop === 'slate-mist';
  const stopTop = isMist ? '#CFD8E3' : '#FFFFFF';
  const stopMid = isMist ? '#DDE4EE' : '#FFFFFF';
  const stopBot = isMist ? '#C8D3E0' : '#FFFFFF';

  const auraLayerStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${cx}px`,
    top: `${cy + anim.pinOffsetY}px`,
    width: '210px',
    height: '210px',
    marginLeft: '-105px',
    marginTop: '-105px',
    borderRadius: '999px',
    transform: `scale(${anim.auraScale.toFixed(4)})`,
    opacity: anim.auraOpacity,
    pointerEvents: 'none',
    filter: 'blur(24px)',
  };

  return (
    <div
      ref={rootRef}
      role="presentation"
      onClick={finishNow}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        minHeight: '100dvh',
        overflow: 'hidden',
        cursor: 'pointer',
        touchAction: 'manipulation',
      }}
    >
      <style>{INTRO_STYLES}</style>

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
          <linearGradient id={bgGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stopTop} />
            <stop offset="55%" stopColor={stopMid} />
            <stop offset="100%" stopColor={stopBot} />
          </linearGradient>

          <mask id={cutoutMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width={dims.w} height={dims.h}>
            <rect x="0" y="0" width={dims.w} height={dims.h} fill="#000000" />
            <g
              transform={`translate(${cx}, ${cy + anim.pinOffsetY}) scale(${anim.pinScale}) translate(-64, -62)`}
            >
              <path d={PIN_PATH} fill="#FFFFFF" />
              <path d={SIREN_DOME_PATH} fill="#000000" />
              <path d={SIREN_GLINT_PATH} fill="#FFFFFF" />
            </g>
          </mask>

          <mask id={apertureMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width={dims.w} height={dims.h}>
            <rect x="0" y="0" width={dims.w} height={dims.h} fill="#FFFFFF" />
            {anim.isZooming ? (
              <g transform={`translate(${cx}, ${cy}) scale(${anim.zoomScale}) translate(-64, -62)`}>
                <path d={PIN_PATH} fill="#000000" />
              </g>
            ) : null}
          </mask>
        </defs>

        {/* Backdrop punched open directly by the expanding RESQ pin silhouette */}
        <rect
          x="0"
          y="0"
          width={dims.w}
          height={dims.h}
          fill={`url(#${bgGradId})`}
          mask={`url(#${apertureMaskId})`}
        />

        {/* Beat 3: Solid #E11920 pin rushing forward & opening transparent into the live app */}
        {anim.isZooming ? (
          <g transform={`translate(${cx}, ${cy}) scale(${anim.zoomScale}) translate(-64, -62)`}>
            <path d={PIN_PATH} fill="#E11920" fillOpacity={anim.redTintOpacity} />
            {anim.domeOpacity > 0.01 ? (
              <>
                <path d={SIREN_DOME_PATH} fill="#FFFFFF" fillOpacity={anim.domeOpacity} />
                <path d={SIREN_GLINT_PATH} fill="#E11920" fillOpacity={anim.domeOpacity} />
              </>
            ) : null}
          </g>
        ) : null}

        {/* Beat 2: Crisp solid #E11920 pin locking to dead-center before zoom */}
        {!anim.isZooming && anim.brandPinOpacity > 0.01 ? (
          <g
            opacity={anim.brandPinOpacity}
            transform={`translate(${cx}, ${cy + anim.pinOffsetY}) scale(${anim.pinScale}) translate(-64, -62)`}
          >
            <path d={PIN_PATH} fill="#E11920" />
            <path d={SIREN_DOME_PATH} fill="#FFFFFF" />
            <path d={SIREN_GLINT_PATH} fill="#E11920" />
          </g>
        ) : null}
      </svg>

      {/* Beat 1 soft rotating multi-tone beacon aura (behind white cutout pin; zero blur on the logo itself) */}
      {!anim.isZooming && anim.auraOpacity > 0.01 ? (
        <div aria-hidden="true" style={auraLayerStyle}>
          <div
            className="resq-intro-aura-spin"
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '999px',
              background:
                'conic-gradient(from 0deg, rgba(225,25,32,0.72), rgba(255,122,89,0.62), rgba(251,113,133,0.56), rgba(96,165,250,0.44), rgba(225,25,32,0.72))',
            }}
          />
        </div>
      ) : null}

      {/* Beat 1 crisp white cutout pin sitting above the aura */}
      {!anim.isZooming && anim.whitePinOpacity > 0.01 ? (
        <svg
          width={dims.w}
          height={dims.h}
          viewBox={`0 0 ${dims.w} ${dims.h}`}
          shapeRendering="geometricPrecision"
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'block',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            opacity: anim.whitePinOpacity,
          }}
        >
          <rect
            x="0"
            y="0"
            width={dims.w}
            height={dims.h}
            fill="#FFFFFF"
            mask={`url(#${cutoutMaskId})`}
          />
        </svg>
      ) : null}
    </div>
  );
};
