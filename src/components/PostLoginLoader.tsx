import React, { useEffect, useId, useState } from 'react';

const PIN_OUTER_PATH =
  'M 64.000 18.000 C 87.196 18.000 106.000 36.804 106.000 60.000 C 106.000 74.000 97.600 89.200 87.700 98.700 C 87.100 99.450 86.550 99.450 85.950 98.750 C 84.850 97.650 83.750 96.600 82.650 95.600 C 82.150 95.150 81.750 95.250 81.400 96.050 C 76.500 103.500 70.800 111.300 64.850 118.550 C 64.400 119.150 64.220 119.300 64.000 119.300 C 63.780 119.300 63.600 119.150 63.150 118.550 C 57.200 111.300 51.500 103.500 46.600 96.050 C 46.250 95.250 45.850 95.150 45.350 95.600 C 44.250 96.600 43.150 97.650 42.050 98.750 C 41.450 99.450 40.900 99.450 40.300 98.700 C 30.400 89.200 22.000 74.000 22.000 60.000 C 22.000 36.804 40.804 18.000 64.000 18.000 Z';

const SIREN_DOME_PATH =
  'M 64.000 44.680 C 67.200 44.680 69.500 45.200 71.150 46.850 C 72.050 47.750 72.350 48.700 72.650 50.100 C 74.350 57.600 76.050 65.100 77.450 71.700 C 77.850 73.550 77.150 74.450 75.450 75.150 C 72.200 76.450 68.300 77.080 64.000 77.080 C 59.700 77.080 55.800 76.450 52.550 75.150 C 50.850 74.450 50.150 73.550 50.550 71.700 C 51.950 65.100 53.650 57.600 55.350 50.100 C 55.650 48.700 55.950 47.750 56.850 46.850 C 58.500 45.200 60.800 44.680 64.000 44.680 Z';

const SIREN_GLINT_PATH =
  'M 60.100 49.000 C 61.550 49.000 62.350 49.350 62.050 50.350 C 60.150 55.600 57.450 61.800 55.450 66.200 C 55.200 66.750 54.800 66.600 54.950 65.900 C 55.900 61.300 57.200 55.500 58.250 50.700 C 58.600 49.300 59.050 49.000 60.100 49.000 Z';

const SCOPED_SVG_STYLES = `
  @keyframes resq-flush-rim-tail {
    from { stroke-dashoffset: 0; }
    to { stroke-dashoffset: -100; }
  }
  @keyframes resq-flush-rim-core {
    from { stroke-dashoffset: -6; }
    to { stroke-dashoffset: -106; }
  }
  @keyframes resq-flush-rim-light-glow {
    from { stroke-dashoffset: 0; }
    to { stroke-dashoffset: -100; }
  }
  @keyframes resq-flush-rim-light-tail {
    from { stroke-dashoffset: -5; }
    to { stroke-dashoffset: -105; }
  }
  @keyframes resq-flush-rim-light-core {
    from { stroke-dashoffset: -12; }
    to { stroke-dashoffset: -112; }
  }
  .resq-flush-tail {
    animation: resq-flush-rim-tail 2.0s linear infinite;
  }
  .resq-flush-core {
    animation: resq-flush-rim-core 2.0s linear infinite;
  }
  .resq-flush-light-glow {
    animation: resq-flush-rim-light-glow 2.0s linear infinite;
  }
  .resq-flush-light-tail {
    animation: resq-flush-rim-light-tail 2.0s linear infinite;
  }
  .resq-flush-light-core {
    animation: resq-flush-rim-light-core 2.0s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .resq-flush-tail,
    .resq-flush-core,
    .resq-flush-light-glow,
    .resq-flush-light-tail,
    .resq-flush-light-core {
      animation: none;
      display: none;
    }
  }
`;

interface ResqPinLoaderMarkProps {
  width?: number;
  height?: number;
  className?: string;
  tone?: 'light' | 'dark';
}

export const ResqPinLoaderMark: React.FC<ResqPinLoaderMarkProps> = ({
  width = 110,
  height = 124,
  className,
  tone = 'light',
}) => {
  const rawId = useId();
  const glowFilterId = `resq-rim-soft-glow-${rawId.replace(/:/g, '')}`;
  const isDarkSurface = tone === 'dark';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 128 144"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      overflow="visible"
      shapeRendering="geometricPrecision"
      aria-hidden="true"
      className={className}
    >
      <style>{SCOPED_SVG_STYLES}</style>
      {!isDarkSurface && (
        <defs>
          <filter
            id={glowFilterId}
            filterUnits="userSpaceOnUse"
            x="-10"
            y="-10"
            width="148"
            height="164"
          >
            <feGaussianBlur stdDeviation="0.9" />
          </filter>
        </defs>
      )}
      <path d={PIN_OUTER_PATH} fill="#E11920" />
      <path d={SIREN_DOME_PATH} fill="#FFFFFF" />
      <path d={SIREN_GLINT_PATH} fill="#E11920" />
      {isDarkSurface ? (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#B91C1C"
            strokeWidth="1.6"
          />
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#FFFFFF"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeDasharray="14 86"
            className="resq-flush-tail"
          />
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#FFFFFF"
            strokeOpacity="1"
            strokeWidth="1.35"
            strokeDasharray="8 92"
            className="resq-flush-core"
          />
        </g>
      ) : (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#991B1B"
            strokeOpacity="0.32"
            strokeWidth="1.4"
          />
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#FF3B42"
            strokeOpacity="0.42"
            strokeWidth="3.6"
            strokeDasharray="20 80"
            filter={`url(#${glowFilterId})`}
            className="resq-flush-light-glow"
          />
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#991B1B"
            strokeOpacity="0.72"
            strokeWidth="2.0"
            strokeDasharray="14 86"
            className="resq-flush-light-tail"
          />
          <path
            d={PIN_OUTER_PATH}
            pathLength={100}
            stroke="#FECACA"
            strokeOpacity="0.95"
            strokeWidth="1.05"
            strokeDasharray="7 93"
            className="resq-flush-light-core"
          />
        </g>
      )}
    </svg>
  );
};

interface PostLoginLoaderProps {
  onComplete?: () => void;
}

export const PostLoginLoader: React.FC<PostLoginLoaderProps> = ({
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!onComplete) {
      setExiting(false);
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 1050);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 1320);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[#0F172A] transition-opacity duration-250 ease-out ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-label="Loading RESQ"
    >
      <div className="flex flex-col items-center">
        <ResqPinLoaderMark width={110} height={124} />
        <span className="mt-2 font-[family-name:var(--font-display)] text-[20px] font-bold tracking-[0.14em] text-[#0F172A]">
          RESQ
        </span>
      </div>
    </div>
  );
};
