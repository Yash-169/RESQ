import React, { useEffect, useRef, useState } from 'react';

export interface AcceptDispatchTransitionProps {
  /** Fired once at ~2.35s when the screen is 100% solid signal-red so the Active Trip screen can mount underneath */
  onMidpointSwap: () => void;
  /** Fired once at ~3.15s after the red curtain smoothly reveals the live map view */
  onComplete: () => void;
}

const MIDPOINT_SWAP_MS = 2350;
const COMPLETE_MS = 3150;
const REDUCED_SWAP_MS = 90;
const REDUCED_COMPLETE_MS = 190;

const TRANSITION_STYLES = `
@keyframes resqAcceptScrim {
  0% {
    opacity: 0;
  }
  14.29% {
    opacity: 1;
  }
  74.60% {
    opacity: 1;
  }
  75.40%,
  100% {
    opacity: 0;
  }
}

@keyframes resqAcceptVanTrackX {
  0% {
    transform: translate3d(calc(-50vw - 185px), 0, 0);
    animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
  17.46% {
    transform: translate3d(-10vw, 0, 0);
    animation-timing-function: ease-in-out;
  }
  22.86% {
    transform: translate3d(-8vw, 0, 0);
    animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
  34.92% {
    transform: translate3d(7vw, 0, 0);
    animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0);
  }
  45.08% {
    transform: translate3d(14vw, 0, 0);
    animation-timing-function: ease-out;
  }
  50.79% {
    transform: translate3d(15vw, 0, 0);
    animation-timing-function: cubic-bezier(0.37, 0, 0.63, 1);
  }
  74.60%,
  100% {
    transform: translate3d(58vw, 0, 0);
  }
}

@keyframes resqAcceptVanBounce {
  0% {
    transform: translate3d(0, 0, 0) rotate(-3deg) scale(1, 1);
  }
  17.46% {
    transform: translate3d(0, 0, 0) rotate(-2deg) scale(1, 1);
    animation-timing-function: ease-in;
  }
  22.86% {
    transform: translate3d(0, 5px, 0) rotate(2.5deg) scale(1.05, 0.94);
    animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
  34.92% {
    transform: translate3d(0, -26px, 0) rotate(-11.5deg) scale(0.98, 1.03);
    animation-timing-function: cubic-bezier(0.55, 0.06, 0.68, 0.19);
  }
  45.08% {
    transform: translate3d(0, 3.5px, 0) rotate(2deg) scale(1.06, 0.93);
    animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
  50.79% {
    transform: translate3d(0, 0, 0) rotate(-2.5deg) scale(1, 1);
    animation-timing-function: cubic-bezier(0.37, 0, 0.63, 1);
  }
  64.00% {
    transform: translate3d(0, -7px, 0) rotate(-8deg) scale(1, 1);
  }
  74.60%,
  100% {
    transform: translate3d(0, -7px, 0) rotate(-8deg) scale(1, 1);
  }
}

@keyframes resqAcceptShadowPulse {
  0% {
    transform: translate3d(0, 0, 0) scaleX(0.92) scaleY(1);
    opacity: 0.65;
  }
  17.46% {
    transform: translate3d(0, 0, 0) scaleX(1) scaleY(1);
    opacity: 0.9;
  }
  22.86% {
    transform: translate3d(0, 0, 0) scaleX(1.1) scaleY(1.08);
    opacity: 1;
  }
  34.92% {
    transform: translate3d(0, 0, 0) scaleX(0.62) scaleY(0.72);
    opacity: 0.32;
  }
  45.08% {
    transform: translate3d(0, 0, 0) scaleX(1.12) scaleY(1.06);
    opacity: 1;
  }
  50.79% {
    transform: translate3d(0, 0, 0) scaleX(1) scaleY(1);
    opacity: 0.9;
  }
  74.60%,
  100% {
    transform: translate3d(0, 0, 0) scaleX(0.75) scaleY(0.8);
    opacity: 0;
  }
}

@keyframes resqAcceptSwoosh {
  0% {
    transform: translate3d(8px, 2px, 0) scale(0.72, 0.72);
    opacity: 0;
  }
  14.29% {
    transform: translate3d(0, 0, 0) scale(0.94, 0.94);
    opacity: 1;
  }
  22.86% {
    transform: translate3d(-4px, 2px, 0) scale(1.06, 0.96);
    opacity: 1;
  }
  34.92% {
    transform: translate3d(-11px, -8px, 0) scale(1.16, 1.08);
    opacity: 1;
  }
  50.79% {
    transform: translate3d(-6px, 0, 0) scale(1.08, 1.02);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.37, 0, 0.63, 1);
  }
  63.00% {
    transform: translate3d(-16px, -2px, 0) scale(1.42, 1.28);
    opacity: 1;
  }
  74.60%,
  100% {
    transform: translate3d(-16px, -2px, 0) scale(1.45, 1.3);
    opacity: 0;
  }
}

@keyframes resqAcceptRedFlood {
  0%,
  50.40% {
    transform: translate3d(-50%, -50%, 0) scale(0.001);
    opacity: 0;
  }
  50.79% {
    transform: translate3d(-50%, -50%, 0) scale(0.035);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.37, 0, 0.63, 1);
  }
  74.60% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 1;
  }
  80.95% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
  100% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 0;
  }
}

@keyframes resqAcceptSirenHalo {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.16;
  }
  50% {
    transform: scale(1.26);
    opacity: 0.42;
  }
}

@keyframes resqAcceptMidpointBadge {
  0%,
  70.00% {
    opacity: 0;
    transform: translate3d(0, 6px, 0) scale(0.96);
  }
  75.50% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
  84.00% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
  94.00%,
  100% {
    opacity: 0;
    transform: translate3d(0, -4px, 0) scale(0.98);
  }
}

@keyframes resqAcceptBadgeDot {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.8);
  }
}

@keyframes resqAcceptReducedCurtain {
  0% {
    opacity: 0;
  }
  45%,
  58% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.resq-accept-scrim {
  animation: resqAcceptScrim 3150ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: opacity;
}
.resq-accept-van-track {
  animation: resqAcceptVanTrackX 3150ms linear forwards;
  will-change: transform;
}
.resq-accept-van-bounce {
  transform-origin: 50% 78%;
  animation: resqAcceptVanBounce 3150ms linear forwards;
  will-change: transform;
}
.resq-accept-shadow {
  animation: resqAcceptShadowPulse 3150ms linear forwards;
  will-change: transform, opacity;
}
.resq-accept-swoosh {
  transform-origin: 85% 78%;
  animation: resqAcceptSwoosh 3150ms linear forwards;
  will-change: transform, opacity;
}
.resq-accept-red-flood {
  animation: resqAcceptRedFlood 3150ms linear forwards;
  will-change: transform, opacity;
}
.resq-accept-siren-halo {
  transform-box: fill-box;
  transform-origin: center;
  animation: resqAcceptSirenHalo 560ms ease-in-out infinite;
  will-change: transform, opacity;
}
.resq-accept-midpoint-badge {
  animation: resqAcceptMidpointBadge 3150ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform, opacity;
}
.resq-accept-badge-dot {
  animation: resqAcceptBadgeDot 800ms ease-in-out infinite;
  will-change: transform, opacity;
}
.resq-accept-reduced {
  animation: resqAcceptReducedCurtain 190ms ease-out forwards;
  will-change: opacity;
}
`;

export const AcceptDispatchTransition: React.FC<AcceptDispatchTransitionProps> = ({
  onMidpointSwap,
  onComplete,
}) => {
  const [prefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const onMidpointSwapRef = useRef(onMidpointSwap);
  const onCompleteRef = useRef(onComplete);
  onMidpointSwapRef.current = onMidpointSwap;
  onCompleteRef.current = onComplete;

  const midpointFiredRef = useRef(false);
  const completeFiredRef = useRef(false);

  useEffect(() => {
    const swapDelay = prefersReducedMotion ? REDUCED_SWAP_MS : MIDPOINT_SWAP_MS;
    const finishDelay = prefersReducedMotion ? REDUCED_COMPLETE_MS : COMPLETE_MS;

    const swapTimer = window.setTimeout(() => {
      if (!midpointFiredRef.current) {
        midpointFiredRef.current = true;
        onMidpointSwapRef.current();
      }
    }, swapDelay);

    const completeTimer = window.setTimeout(() => {
      if (!midpointFiredRef.current) {
        midpointFiredRef.current = true;
        onMidpointSwapRef.current();
      }
      if (!completeFiredRef.current) {
        completeFiredRef.current = true;
        onCompleteRef.current();
      }
    }, finishDelay);

    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(completeTimer);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-auto fixed inset-0 z-[9999]"
      >
        <style>{TRANSITION_STYLES}</style>
        <div className="resq-accept-reduced flex h-full w-full items-center justify-center bg-[#E11920]">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/35 bg-white/15 px-4 py-2 text-[14px] font-bold tracking-[0.04em] text-white backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-white" />
            <span>ALS-04 · En Route</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-auto fixed inset-0 z-[9999] overflow-hidden select-none"
    >
      <style>{TRANSITION_STYLES}</style>

      {/* Soft Frosted Light Scrim (0.00s - 2.35s, hides cleanly behind solid red flood) */}
      <div
        className="resq-accept-scrim absolute inset-0"
        style={{
          backgroundColor: 'rgba(248, 250, 252, 0.88)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
        }}
      />

      {/* Mid-Height Horizontal Lane Stage (~52vh) */}
      <div className="pointer-events-none absolute inset-x-0 top-[52vh] -translate-y-1/2 flex items-center justify-center">
        <div className="resq-accept-van-track relative flex flex-col items-center">
          {/* Ambulance + Solid Signal-Red Smoke / Splash Swoosh Assembly */}
          <div className="relative flex items-end">
            {/* Solid, Lush Curved Signal-Red Teardrop Wave Behind Rear Tire */}
            <svg
              viewBox="0 0 96 60"
              className="resq-accept-swoosh -mr-7 mb-1.5 h-[52px] w-[84px] sm:h-[60px] sm:w-[96px]"
              fill="none"
            >
              <path
                d="M 91 52 C 74 51 54 46 43 32 C 40 27 34 27 32 32 C 26 24 21 16 14 12 C 9 9 3 13 6 21 C 10 34 24 47 46 54 C 63 59 80 58 92 54 C 95 53 94 52 91 52 Z"
                fill="#E11920"
              />
            </svg>

            {/* Chunky Rounded Flat Geometric Ambulance Van (Facing RIGHT) */}
            <div
              className="resq-accept-van-bounce"
              style={{
                filter: 'drop-shadow(0 8px 18px rgba(11, 15, 23, 0.14))',
              }}
            >
              <svg
                viewBox="0 0 224 142"
                className="h-[112px] w-[178px] sm:h-[132px] sm:w-[208px]"
                fill="none"
              >
                {/* Minimal Rounded Roof Siren Capsule in Crisp Solid #E11920 + Soft Pulsing Halo */}
                <rect
                  x="98"
                  y="7"
                  width="34"
                  height="17"
                  rx="8.5"
                  fill="#E11920"
                  style={{ filter: 'blur(2px)' }}
                  className="resq-accept-siren-halo"
                />
                <rect
                  x="102"
                  y="11"
                  width="26"
                  height="10"
                  rx="5"
                  fill="#E11920"
                  stroke="#0B0F17"
                  strokeWidth="2.4"
                />

                {/* 2 Smaller Dark Far-Side Wheels Peeking Underneath for 3/4 Depth */}
                <circle cx="84" cy="116" r="10.5" fill="#0B0F17" />
                <circle cx="174" cy="112" r="10" fill="#0B0F17" />

                {/* Chunky Rounded White Ambulance Body (#FFFFFF, flat geometric vector) */}
                <path
                  d="M 20 98 L 20 40 Q 20 23 38 22 L 132 19 Q 146 19 154 31 L 180 68 Q 186 76 196 78 Q 209 81 209 94 L 209 101 Q 209 111 196 111 L 34 113 Q 20 113 20 98 Z"
                  fill="#FFFFFF"
                  stroke="#0B0F17"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />

                {/* Bold Signal-Red Medical Cross Centered on Blank White Side Panel */}
                <rect x="57" y="47" width="12" height="36" rx="3" fill="#E11920" />
                <rect x="45" y="59" width="36" height="12" rx="3" fill="#E11920" />

                {/* Solid Obsidian Trapezoid Cab / Windshield with Subtle Signal-Red Interior Peek */}
                <path
                  d="M 116 30 L 143 29 Q 149 29 153 35 L 175 66 Q 178 72 170 73 L 120 74 Q 112 74 112 66 L 112 36 Q 112 30 116 30 Z"
                  fill="#0B0F17"
                />
                <path
                  d="M 140 34 L 145 34 Q 148 34 150 37 L 169 64 Q 170 67 166 68 L 145 68 Q 142 68 141 64 L 137 38 Q 137 34 140 34 Z"
                  fill="#E11920"
                  opacity="0.34"
                />

                {/* Dark Rounded Grille Strip with 2 Crisp Circular Headlights */}
                <rect x="167" y="83" width="36" height="13" rx="6.5" fill="#0B0F17" />
                <circle cx="177" cy="89.5" r="3.4" fill="#FFFFFF" />
                <circle cx="193" cy="89.5" r="3.4" fill="#FFFFFF" />

                {/* Near-Side Solid Black Wheels with Crisp White Inner Hub Dots */}
                <circle cx="52" cy="114" r="14.5" fill="#0B0F17" />
                <circle cx="52" cy="114" r="5.2" fill="#FFFFFF" />
                <circle cx="144" cy="112" r="14.5" fill="#0B0F17" />
                <circle cx="144" cy="112" r="5.2" fill="#FFFFFF" />
              </svg>
            </div>
          </div>

          {/* Subtle Soft Tapered Oval Ground Shadow (zero hard edges/bars) */}
          <div
            className="resq-accept-shadow -mt-1.5 ml-9 h-[10px] w-[132px] rounded-full sm:w-[152px]"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(11, 15, 23, 0.16) 0%, rgba(11, 15, 23, 0.12) 48%, rgba(11, 15, 23, 0) 80%)',
              filter: 'blur(4px)',
            }}
          />
        </div>
      </div>

      {/* Expanding Signal-Red Flood Circle -> Full-Screen Solid #E11920 -> Smooth Clean Reveal */}
      <div
        className="resq-accept-red-flood pointer-events-none absolute left-1/2 top-[52vh] h-[240vmax] w-[240vmax] rounded-full bg-[#E11920]"
      />

      {/* Minimal Centered White Badge During Solid Signal-Red Midpoint Hold */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="resq-accept-midpoint-badge inline-flex items-center gap-2.5 rounded-full border border-white/35 bg-white/15 px-4 py-2 text-[14px] font-bold tracking-[0.04em] text-white backdrop-blur-sm">
          <span className="resq-accept-badge-dot h-2 w-2 rounded-full bg-white" />
          <span>ALS-04 · En Route</span>
        </div>
      </div>
    </div>
  );
};
