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
  variant = 'dark',
}) => {
  const isLight = variant === 'light';
  const accent = isLight
    ? tier === 'icu'
      ? '#E11920'
      : tier === 'als'
        ? '#059669'
        : '#64748B'
    : tier === 'icu'
      ? '#FF2D78'
      : tier === 'als'
        ? '#FF5C97'
        : '#A1A1AA';

  const activeAccent = isLight ? '#059669' : '#FF2D78';
  const bodyFill = isLight
    ? active
      ? '#0F172A'
      : '#334155'
    : active
      ? '#FFFFFF'
      : '#D4D4D8';
  const shadowOpacity = isLight ? '0.16' : '0.6';
  const windowFill = isLight ? '#E2E8F0' : '#09090B';
  const tireFill = isLight ? '#0F172A' : '#09090B';
  const rimFill = isLight ? '#CBD5E1' : '#A1A1AA';
  const roofBarFill = isLight ? '#64748B' : '#A1A1AA';

  return (
    <svg
      width="50"
      height="31"
      viewBox="0 0 64 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <ellipse cx="32" cy="34.5" rx="26" ry="2.5" fill="#000000" fillOpacity={shadowOpacity} />
      <rect
        x="28"
        y="5.5"
        width="10"
        height="3.2"
        rx="1.6"
        fill={active ? activeAccent : accent}
      />
      <path
        d="M8 14C8 11.2386 10.2386 9 13 9H38.5C40.1 9 41.6 9.8 42.5 11.1L47.8 18.5H53.5C55.433 18.5 57 20.067 57 22V28.5C57 30.1569 55.6569 31.5 54 31.5H11C9.34315 31.5 8 30.1569 8 28.5V14Z"
        fill={bodyFill}
      />
      <path d="M40.5 12H36V19.5H46.5L40.5 12Z" fill={windowFill} />
      <rect x="8" y="22.5" width="26" height="2.4" fill={active ? activeAccent : accent} />
      <path
        d="M21 13.5V19.5M18 16.5H24"
        stroke={active ? activeAccent : accent}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {tier === 'icu' && (
        <rect x="13" y="6.8" width="12" height="2.2" rx="1.1" fill={roofBarFill} />
      )}
      <circle cx="18.5" cy="31.5" r="5" fill={tireFill} />
      <circle cx="18.5" cy="31.5" r="2.2" fill={rimFill} />
      <circle cx="46.5" cy="31.5" r="5" fill={tireFill} />
      <circle cx="46.5" cy="31.5" r="2.2" fill={rimFill} />
    </svg>
  );
};
