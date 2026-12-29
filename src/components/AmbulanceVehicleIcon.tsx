import React from 'react';
import type { AmbulanceTierId } from '../types/dispatch';

interface AmbulanceVehicleIconProps {
  tier: AmbulanceTierId;
  active?: boolean;
  variant?: 'dark' | 'light';
}

export const AmbulanceVehicleIcon: React.FC<AmbulanceVehicleIconProps> = ({
  tier,
  active = false,
  variant = 'light',
}) => {
  const isDark = variant === 'dark';
  const bodyFill = isDark
    ? active
      ? '#FFFFFF'
      : '#D4D4D8'
    : active
      ? '#FFFFFF'
      : '#E2E8F0';
  const claddingFill = isDark ? '#52525B' : '#CBD5E1';
  const strokeColor = isDark
    ? active
      ? '#18181B'
      : '#3F3F46'
    : active
      ? '#0F172A'
      : '#64748B';
  const strokeW = active ? 1.35 : 1.2;
  const glassFill = active ? '#0F172A' : '#475569';
  const tireFill = active ? '#0F172A' : '#334155';
  const hubFill = active ? '#CBD5E1' : '#94A3B8';
  const beaconFill = active ? '#E11920' : '#94A3B8';
  const accentFill = active ? '#E11920' : '#64748B';

  const svg =
    tier === 'bls' ? (
      <svg
        width="44"
        height="25"
        viewBox="0 0.5 38 21.5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="max-w-full h-auto shrink-0"
      >
        <rect x="13.5" y="4.9" width="6.5" height="2" rx="1" fill={beaconFill} />
        <path
          d="M2.5 9.9C2.5 8.1 3.9 6.9 5.7 6.9H21.8C23.2 6.9 24.4 7.5 25.4 8.6L29.6 12.1H33.5C34.8 12.1 35.6 12.9 35.6 14.2V17.9C35.6 18.5 35.1 19 34.4 19H3.5C2.9 19 2.5 18.5 2.5 17.9V9.9Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path d="M22.2 8.5H24.5L28.2 11.9H22.2V8.5Z" fill={glassFill} />
        <rect x="6" y="14.5" width="12.5" height="1.3" rx="0.65" fill={accentFill} opacity="0.85" />
        <path
          d="M10.4 9.8V13M8.8 11.4H12"
          stroke={accentFill}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="10.0" cy="19.0" r="2.9" fill={tireFill} />
        <circle cx="10.0" cy="19.0" r="1.15" fill={hubFill} />
        <circle cx="28.8" cy="19.0" r="2.9" fill={tireFill} />
        <circle cx="28.8" cy="19.0" r="1.15" fill={hubFill} />
      </svg>
    ) : tier === 'als' ? (
      <svg
        width="50"
        height="28"
        viewBox="0 0 50 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="max-w-full h-auto shrink-0"
      >
        <rect x="4.5" y="4.0" width="5.5" height="2.2" rx="1.1" fill={beaconFill} />
        <rect x="24.5" y="4.0" width="7.2" height="2.2" rx="1.1" fill={beaconFill} />
        <rect
          x="2.2"
          y="6.2"
          width="30.8"
          height="17.8"
          rx="2"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
        <path
          d="M32.4 10H38.8C40.1 10 41.2 10.7 41.9 11.8L44.4 15.6H46.5C47.5 15.6 48.2 16.4 48.2 17.4V22.8C48.2 23.5 47.6 24 46.9 24H32.4V10Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path d="M34.2 11.7H38.9L42.2 15.6H34.2V11.7Z" fill={glassFill} />
        <rect
          x="4.5"
          y="19"
          width="5.5"
          height="3.2"
          rx="0.6"
          fill="none"
          stroke={strokeColor}
          strokeWidth="0.9"
          opacity="0.7"
        />
        <path
          d="M5.6 20.1H8.9M5.6 21.2H8.9"
          stroke={strokeColor}
          strokeWidth="0.8"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M4.5 15.6H13.5L15.1 12.9L16.8 17.9L18.3 15.6H29.5"
          fill="none"
          stroke={accentFill}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M24.5 8.9V13.1M22.4 11H26.6"
          stroke={accentFill}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path d="M12.0 24.2A4.5 4.5 0 0 1 21.0 24.2Z" fill={strokeColor} opacity="0.22" />
        <path d="M36.5 24.2A4.5 4.5 0 0 1 45.5 24.2Z" fill={strokeColor} opacity="0.22" />
        <circle cx="16.5" cy="24.4" r="3.5" fill={tireFill} />
        <circle cx="16.5" cy="24.4" r="1.4" fill={hubFill} />
        <circle cx="41.0" cy="24.4" r="3.5" fill={tireFill} />
        <circle cx="41.0" cy="24.4" r="1.4" fill={hubFill} />
      </svg>
    ) : (
      <svg
        width="64"
        height="32"
        viewBox="0 0 64 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="max-w-full h-auto shrink-0"
      >
        <path d="M5.2 6.2C5.2 4.8 6.5 4.1 8.0 4.1C9.5 4.1 10.8 4.8 10.8 6.2H5.2Z" fill={strokeColor} />
        <rect
          x="13.5"
          y="3.2"
          width="16.5"
          height="3"
          rx="0.9"
          fill={claddingFill}
          stroke={strokeColor}
          strokeWidth="1"
        />
        <rect x="33" y="3.6" width="11.2" height="2.4" rx="1" fill={beaconFill} />
        <path
          d="M4.2 6.2H39.8L41.4 7.8V27.4H2.4V8.2L4.2 6.2Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path
          d="M14.2 6.6V23M28.8 6.6V23"
          stroke={strokeColor}
          strokeWidth="0.85"
          opacity="0.45"
        />
        <rect x="6.5" y="9.2" width="5.4" height="2.4" rx="0.8" fill={glassFill} />
        <rect x="31.5" y="9.2" width="6.2" height="2.4" rx="0.8" fill={glassFill} />
        <path
          d="M21.5 10L25.6 11.4V14.9C25.6 17.5 23.8 19.4 21.5 20.4C19.2 19.4 17.4 17.5 17.4 14.9V11.4L21.5 10Z"
          fill={accentFill}
          fillOpacity={active ? 0.14 : 0.12}
          stroke={accentFill}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path
          d="M21.5 12.9V17.1M19.4 15H23.6"
          stroke={accentFill}
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <path
          d="M41.4 8.8H50.8L52.6 10.6L56.8 17H59.6C60.6 17 61.3 17.7 61.3 18.7V27.4H41.4V8.8Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path d="M43.4 11.2H49.6L53.4 16.8H43.4V11.2Z" fill={glassFill} />
        <path
          d="M60.8 18.8H62.8V25.6H60.6"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M61.2 22H62.8" stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" />
        <rect x="2.6" y="22.6" width="58.4" height="4.8" rx="0.8" fill={claddingFill} />
        <line x1="2.6" y1="22.6" x2="61" y2="22.6" stroke={strokeColor} strokeWidth="1" opacity="0.7" />
        <rect
          x="3.2"
          y="26"
          width="57.6"
          height="1.6"
          rx="0.6"
          fill={active ? '#334155' : '#475569'}
        />
        <path
          d="M5.4 27.6L7.4 22.8H22.8L24.8 27.6H5.4Z"
          fill={active ? '#1E293B' : '#475569'}
        />
        <path
          d="M45.8 27.6L47.6 22.8H54.6L56.4 27.6H45.8Z"
          fill={active ? '#1E293B' : '#475569'}
        />
        <circle cx="10.4" cy="28.1" r="3.8" fill={tireFill} />
        <circle cx="10.4" cy="28.1" r="1.5" fill={hubFill} />
        <circle cx="19.8" cy="28.1" r="3.8" fill={tireFill} />
        <circle cx="19.8" cy="28.1" r="1.5" fill={hubFill} />
        <circle cx="51.1" cy="28.1" r="3.8" fill={tireFill} />
        <circle cx="51.1" cy="28.1" r="1.5" fill={hubFill} />
      </svg>
    );

  return (
    <span className="inline-flex w-[64px] shrink-0 items-center justify-center">
      {svg}
    </span>
  );
};
