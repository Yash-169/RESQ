import React, { useEffect, useRef, useState } from 'react';

export interface AcceptDispatchTransitionProps {
  /** Fired once at ~1.55s when the screen is 100% solid signal-red so the Active Trip screen can mount underneath */
  onMidpointSwap: () => void;
  /** Fired once at ~2.10s after the red curtain smoothly reveals the live map view */
  onComplete: () => void;
}

const MIDPOINT_SWAP_MS = 1550;
const COMPLETE_MS = 2100;
const REDUCED_SWAP_MS = 90;
const REDUCED_COMPLETE_MS = 190;

const TRANSITION_STYLES = `
@keyframes resqAcceptScrim {
  0% {
    opacity: 0;
  }
  16.67% {
    opacity: 1;
  }
  73.80% {
    opacity: 1;
  }
  74.50%,
  100% {
    opacity: 0;
  }
}

@keyframes resqAcceptVanTrackX {
  0% {
    transform: translate3d(calc(-50vw - 180px), 0, 0);
  }
  16.67% {
    transform: translate3d(-10vw, 0, 0);
  }
  23.00% {
    transform: translate3d(-8vw, 0, 0);
  }
  38.00% {
    transform: translate3d(8vw, 0, 0);
  }
  48.00% {
    transform: translate3d(15vw, 0, 0);
  }
  52.00% {
    transform: translate3d(16vw, 0, 0);
  }
  73.80% {
    transform: translate3d(58vw, 0, 0);
  }
  100% {
    transform: translate3d(58vw, 0, 0);
  }
}

@keyframes resqAcceptVanBounce {
  0% {
    transform: translate3d(0, 0, 0) rotate(-3deg) scale(1, 1);
  }
  16.67% {
    transform: translate3d(0, 0, 0) rotate(-2deg) scale(1, 1);
  }
  22.50% {
    transform: translate3d(0, 5px, 0) rotate(2deg) scale(1.05, 0.94);
  }
  36.00% {
    transform: translate3d(0, -24px, 0) rotate(-11deg) scale(0.98, 1.03);
  }
  45.50% {
    transform: translate3d(0, 3px, 0) rotate(1.5deg) scale(1.05, 0.94);
  }
  50.00% {
    transform: translate3d(0, 0, 0) rotate(-3deg) scale(1, 1);
  }
  65.00% {
    transform: translate3d(0, -6px, 0) rotate(-8deg) scale(1, 1);
  }
  73.80%,
  100% {
    transform: translate3d(0, -6px, 0) rotate(-8deg) scale(1, 1);
  }
}

@keyframes resqAcceptShadowPulse {
  0% {
    transform: translate3d(0, 0, 0) scaleX(0.95) scaleY(1);
    opacity: 0.72;
  }
  16.67% {
    transform: translate3d(0, 0, 0) scaleX(1) scaleY(1);
    opacity: 0.85;
  }
  22.50% {
    transform: translate3d(0, 0, 0) scaleX(1.08) scaleY(1.06);
    opacity: 0.92;
  }
  36.00% {
    transform: translate3d(0, 0, 0) scaleX(0.64) scaleY(0.75);
    opacity: 0.34;
  }
  45.50% {
    transform: translate3d(0, 0, 0) scaleX(1.08) scaleY(1.05);
    opacity: 0.92;
  }
  50.00% {
    transform: translate3d(0, 0, 0) scaleX(1) scaleY(1);
    opacity: 0.86;
  }
  73.80%,
  100% {
    transform: translate3d(0, 0, 0) scaleX(0.78) scaleY(0.85);
    opacity: 0;
  }
}

@keyframes resqAcceptSwoosh {
  0% {
    transform: translate3d(6px, 2px, 0) scale(0.72, 0.72);
    opacity: 0;
  }
  14.00% {
    transform: translate3d(0, 0, 0) scale(0.92, 0.92);
    opacity: 0.95;
  }
  23.00% {
    transform: translate3d(-4px, 2px, 0) scale(1.05, 0.95);
    opacity: 1;
  }
  36.00% {
    transform: translate3d(-10px, -8px, 0) scale(1.16, 1.08);
    opacity: 1;
  }
  50.00% {
    transform: translate3d(-6px, 0, 0) scale(1.06, 1);
    opacity: 1;
  }
  62.00% {
    transform: translate3d(-14px, -2px, 0) scale(1.38, 1.24);
    opacity: 1;
  }
  74.00%,
  100% {
    transform: translate3d(-14px, -2px, 0) scale(1.4, 1.25);
    opacity: 0;
  }
}

@keyframes resqAcceptRedFlood {
  0%,
  49.50% {
    transform: translate3d(-50%, -50%, 0) scale(0.001);
    opacity: 0;
  }
  50.50% {
    transform: translate3d(-50%, -50%, 0) scale(0.04);
    opacity: 1;
  }
  73.80% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 1;
  }
  80.00% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate3d(-50%, -50%, 0) scale(1);
    opacity: 0;
  }
}

@keyframes resqAcceptSirenPulse {
  0%,
  100% {
    opacity: 0.92;
  }
  50% {
    opacity: 0.45;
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
  animation: resqAcceptScrim 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: opacity;
}
.resq-accept-van-track {
  animation: resqAcceptVanTrackX 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform;
}
.resq-accept-van-bounce {
  transform-origin: 50% 78%;
  animation: resqAcceptVanBounce 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform;
}
.resq-accept-shadow {
  animation: resqAcceptShadowPulse 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform, opacity;
}
.resq-accept-swoosh {
  transform-origin: 85% 78%;
  animation: resqAcceptSwoosh 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform, opacity;
}
.resq-accept-red-flood {
  animation: resqAcceptRedFlood 2100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  will-change: transform, opacity;
}
.resq-accept-siren {
  animation: resqAcceptSirenPulse 420ms ease-in-out infinite;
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
        <div className="resq-accept-reduced h-full w-full bg-[#E11920]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-auto fixed inset-0 z-[9999] overflow-hidden select-none"
    >
      <style>{TRANSITION_STYLES}</style>

      {/* Soft Frosted Light Scrim (0.00s - 1.55s, hides cleanly behind solid red flood) */}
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
          {/* Ambulance + Trailing Red Splash Swoosh Assembly */}
          <div className="relative flex items-end">
            {/* Trailing Curved Signal-Red Smoke / Splash Swoosh Behind Rear Tire */}
            <svg
              viewBox="0 0 96 60"
              className="resq-accept-swoosh -mr-7 mb-1.5 h-[50px] w-[80px] sm:h-[58px] sm:w-[92px]"
              fill="none"
            >
              <path
                d="M 88 50 C 66 53 45 48 31 35 C 23 28 19 20 14 14 C 10 9 4 12 6 19 C 9 30 22 44 43 51 C 59 56 76 56 91 53 C 94 52 93 49 88 50 Z"
                fill="#E11920"
              />
              <path
                d="M 66 49 C 52 47 41 39 36 31 C 33 27 28 29 30 34 C 33 41 44 49 58 51 Z"
                fill="#E11920"
              />
              <path
                d="M 11 16 C 17 24 26 35 42 43"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.88"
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
                {/* Minimal Rounded Roof Siren Capsule */}
                <rect
                  x="102"
                  y="11"
                  width="26"
                  height="10"
                  rx="5"
                  fill="#E11920"
                  stroke="#0B0F17"
                  strokeWidth="2.4"
                  className="resq-accept-siren"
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

          {/* Flat Pure-Black Horizontal Oval Ground Shadow Directly Below Van */}
          <div
            className="resq-accept-shadow -mt-1.5 ml-10 h-[9px] w-[124px] rounded-full bg-[#0B0F17] sm:w-[144px]"
          />
        </div>
      </div>

      {/* Expanding Signal-Red Flood Circle -> Full-Screen Solid #E11920 -> Smooth Clean Reveal */}
      <div
        className="resq-accept-red-flood pointer-events-none absolute left-1/2 top-[52vh] h-[240vmax] w-[240vmax] rounded-full bg-[#E11920]"
      />
    </div>
  );
};
