import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartPulse,
  LogOut,
  Navigation,
  PhoneCall,
  Power,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth } from '../firebase';
import { updateDispatchLifecycle } from '../services/dispatchService';
import {
  getDriverCompletedTrips,
  getDriverOnlineState,
  getSharedDriverDispatches,
  recordDriverCompletedTrip,
  setDriverOnlineState,
  subscribeSharedDriverDispatches,
  updateSharedDriverDispatch,
  type CompletedDriverTrip,
  type DriverTripStage,
  type SharedDriverDispatch,
} from '../services/portalRole';
import type { UserPrivateProfile } from '../services/userProfileService';
import type { AmbulanceTierId } from '../types/dispatch';
import { AcceptDispatchTransition } from './AcceptDispatchTransition';
import { BrandHeader } from './BrandHeader';

interface DriverDashboardScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  onSwitchToUserMode: () => void;
}

type DriverTab = 'requests' | 'trips';
type PriorityTag = 'CRITICAL' | 'URGENT' | 'STANDARD';
type CardTransitionPhase = 'idle' | 'exiting' | 'entering';

interface DispatchCardMeta {
  code: string;
  priority: PriorityTag;
  sceneTags: readonly [string, string];
}

interface DispatchPoolTemplate {
  code: string;
  tier: AmbulanceTierId;
  priority: PriorityTag;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  hospitalName: string;
  hospitalAddress: string;
  patientName: string;
  patientPhone: string;
  bloodGroup: string;
  emergencyContact: string;
  distanceKm: number;
  etaMinutes: number;
  fareAmount: number;
  fareLabel: string;
  sceneTags: readonly [string, string];
}

const REQUEST_COUNTDOWN_SECONDS = 15;

const DRIVER_COCKPIT_STYLES = `
@keyframes resqDriverPingRing {
  0% {
    transform: scale(0.85);
    opacity: 0.72;
  }
  75% {
    opacity: 0.18;
  }
  100% {
    transform: scale(2.45);
    opacity: 0;
  }
}
@keyframes resqDriverRadarExpand {
  0% {
    transform: scale(0.55);
    opacity: 0.55;
  }
  70% {
    opacity: 0.18;
  }
  100% {
    transform: scale(2.6);
    opacity: 0;
  }
}
@keyframes resqDriverTrafficDrift {
  0% {
    opacity: 0.18;
    transform: translate3d(0, 0, 0);
  }
  50% {
    opacity: 0.55;
    transform: translate3d(18px, 0, 0);
  }
  100% {
    opacity: 0.18;
    transform: translate3d(36px, 0, 0);
  }
}
@keyframes resqDriverPrismSpin {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(360deg);
  }
}
@keyframes resqDriverRoutePulse {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  15% {
    opacity: 0.92;
  }
  75% {
    opacity: 0.85;
  }
  92%,
  100% {
    stroke-dashoffset: -102;
    opacity: 0;
  }
}
@keyframes resqCardSlideIn {
  from {
    opacity: 0;
    transform: translate3d(20px, 8px, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}
@keyframes resqPosterVehicleIn {
  from {
    opacity: 0;
    transform: translate3d(38px, 6px, 0) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}
.resq-driver-countdown-bar {
  will-change: width, background-color;
}
.resq-driver-ping-ring {
  animation: resqDriverPingRing 2.1s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  will-change: transform, opacity;
}
.resq-driver-radar-ring {
  animation: resqDriverRadarExpand 3.4s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  transform-box: fill-box;
  transform-origin: center;
  will-change: transform, opacity;
}
.resq-driver-traffic-dot {
  animation: resqDriverTrafficDrift 7.5s ease-in-out infinite alternate;
  will-change: transform, opacity;
}
.resq-driver-prism-spin {
  animation: resqDriverPrismSpin 14s linear infinite;
  will-change: transform;
}
.resq-driver-route-pulse {
  animation: resqDriverRoutePulse 3.2s linear infinite;
  will-change: stroke-dashoffset, opacity;
}
.resq-driver-card-enter {
  animation: resqCardSlideIn 280ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.resq-driver-card-exit {
  opacity: 0;
  transform: translate3d(-22px, 0, 0) scale(0.98);
  transition: opacity 200ms ease, transform 200ms cubic-bezier(0.4, 0, 1, 1);
}
.resq-poster-vehicle-enter {
  animation: resqPosterVehicleIn 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
  transform-origin: 85% 85%;
  will-change: transform, opacity;
}
@media (prefers-reduced-motion: reduce) {
  .resq-driver-countdown-bar {
    animation: none !important;
  }
  .resq-driver-ping-ring,
  .resq-driver-radar-ring {
    animation: none !important;
    opacity: 0 !important;
  }
  .resq-driver-traffic-dot,
  .resq-driver-route-pulse {
    animation: none !important;
  }
  .resq-driver-prism-spin {
    animation: none !important;
    transform: translate(-50%, -50%) rotate(-24deg) !important;
  }
  .resq-driver-card-enter,
  .resq-driver-card-exit {
    animation: none !important;
    transition: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .resq-poster-vehicle-enter {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
`;

const DRIVER_MAP_PRISM_GRADIENT =
  'conic-gradient(from 0deg, rgba(255,255,255,0.14) 0deg, transparent 28deg, rgba(56,189,248,0.68) 72deg, #38BDF8 90deg, #FFFFFF 106deg, rgba(225,25,32,0.72) 124deg, transparent 154deg, rgba(255,255,255,0.14) 196deg, rgba(56,189,248,0.62) 248deg, #38BDF8 266deg, #FFFFFF 282deg, rgba(225,25,32,0.72) 304deg, transparent 336deg, rgba(255,255,255,0.14) 360deg)';

const DARK_CITY_BLOCKS: ReadonlyArray<{ x: number; y: number; w: number; h: number; fill: string }> = [
  { x: 10, y: 8, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 8, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 8, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 8, w: 64, h: 20, fill: '#151A22' },
  { x: 318, y: 8, w: 34, h: 20, fill: '#191F29' },
  { x: 10, y: 40, w: 44, h: 32, fill: '#191F29' },
  { x: 68, y: 40, w: 72, h: 32, fill: '#1D2430' },
  { x: 154, y: 40, w: 72, h: 32, fill: '#151A22' },
  { x: 240, y: 40, w: 64, h: 32, fill: '#212936' },
  { x: 318, y: 40, w: 34, h: 32, fill: '#151A22' },
  { x: 10, y: 84, w: 44, h: 28, fill: '#1D2430' },
  { x: 68, y: 84, w: 72, h: 28, fill: '#151A22' },
  { x: 154, y: 84, w: 72, h: 28, fill: '#191F29' },
  { x: 240, y: 84, w: 64, h: 28, fill: '#151A22' },
  { x: 318, y: 84, w: 34, h: 28, fill: '#1D2430' },
  { x: 10, y: 124, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 124, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 124, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 124, w: 64, h: 20, fill: '#191F29' },
  { x: 318, y: 124, w: 34, h: 20, fill: '#151A22' },
];

const TIER_BADGE_META: Record<
  AmbulanceTierId,
  { short: string; label: string; badgeClass: string }
> = {
  bls: {
    short: 'BLS',
    label: 'Basic Support',
    badgeClass: 'bg-sky-50/90 text-sky-800 border-sky-200/90',
  },
  als: {
    short: 'Cardiac ALS',
    label: 'Cardiac ALS',
    badgeClass: 'bg-red-50/90 text-[#B91C1C] border-red-200/90',
  },
  icu: {
    short: 'ICU',
    label: 'Critical ICU',
    badgeClass: 'bg-[#0F172A] text-white border-slate-800',
  },
};

const PRIORITY_BADGE_CLASS: Record<PriorityTag, string> = {
  CRITICAL: 'bg-red-100/90 text-[#991B1B] border-red-300/80',
  URGENT: 'bg-amber-50/95 text-[#B45309] border-amber-200/90',
  STANDARD: 'bg-slate-100/90 text-[#475569] border-slate-200/90',
};

const DISPATCH_POOL: ReadonlyArray<DispatchPoolTemplate> = [
  {
    code: '#RQ-4821',
    tier: 'als',
    priority: 'URGENT',
    pickupLabel: 'Gate 3, Lotus Business Park, Andheri West',
    pickupLat: 19.1364,
    pickupLng: 72.8296,
    hospitalName: 'Kokilaben Dhirubhai Ambani Hospital',
    hospitalAddress: 'Rao Saheb Achutrao Patwardhan Marg, Four Bungalows',
    patientName: 'Aarav Mehta',
    patientPhone: '+91 9820411290',
    bloodGroup: 'O+',
    emergencyContact: 'Neha Mehta',
    distanceKm: 1.8,
    etaMinutes: 5,
    fareAmount: 2400,
    fareLabel: '₹2,400',
    sceneTags: ['Chest Pain', 'ER Pre-Alerted'],
  },
  {
    code: '#RQ-7394',
    tier: 'icu',
    priority: 'CRITICAL',
    pickupLabel: 'Lane 7, Koregaon Park, Pune',
    pickupLat: 18.5362,
    pickupLng: 73.8939,
    hospitalName: 'Ruby Hall Clinic',
    hospitalAddress: '40 Sassoon Road, Sangamvadi, Pune',
    patientName: 'Priya Kulkarni',
    patientPhone: '+91 9823011482',
    bloodGroup: 'B+',
    emergencyContact: 'Siddharth Kulkarni',
    distanceKm: 3.1,
    etaMinutes: 8,
    fareAmount: 4200,
    fareLabel: '₹4,200',
    sceneTags: ['Oxygen Req', 'Ventilator Ready'],
  },
  {
    code: '#RQ-1952',
    tier: 'bls',
    priority: 'STANDARD',
    pickupLabel: '100 Feet Road, Indiranagar, Bengaluru',
    pickupLat: 12.9784,
    pickupLng: 77.6408,
    hospitalName: 'Manipal Hospital Old Airport Road',
    hospitalAddress: '98 HAL Old Airport Road, Bengaluru',
    patientName: 'Rohan Nair',
    patientPhone: '+91 9845019283',
    bloodGroup: 'A+',
    emergencyContact: 'Meera Nair',
    distanceKm: 1.4,
    etaMinutes: 4,
    fareAmount: 1200,
    fareLabel: '₹1,200',
    sceneTags: ['Trauma Kit', 'Direct ER'],
  },
  {
    code: '#RQ-6048',
    tier: 'als',
    priority: 'URGENT',
    pickupLabel: 'Carter Road Promenade, Bandra West',
    pickupLat: 19.0645,
    pickupLng: 72.8225,
    hospitalName: 'Lilavati Hospital & Research Centre',
    hospitalAddress: 'A-791, Bandra Reclamation, Bandra West',
    patientName: 'Ananya Iyer',
    patientPhone: '+91 9819224109',
    bloodGroup: 'AB-',
    emergencyContact: 'Karthik Iyer',
    distanceKm: 2.3,
    etaMinutes: 6,
    fareAmount: 2400,
    fareLabel: '₹2,400',
    sceneTags: ['12-Lead ECG', 'Oxygen Ready'],
  },
  {
    code: '#RQ-8275',
    tier: 'icu',
    priority: 'CRITICAL',
    pickupLabel: 'Hiranandani Gardens, Powai',
    pickupLat: 19.1197,
    pickupLng: 72.9051,
    hospitalName: 'Dr. L H Hiranandani Hospital',
    hospitalAddress: 'Hillside Avenue, Hiranandani Gardens, Powai',
    patientName: 'Vikram Deshmukh',
    patientPhone: '+91 9821134870',
    bloodGroup: 'O-',
    emergencyContact: 'Aditi Deshmukh',
    distanceKm: 0.9,
    etaMinutes: 3,
    fareAmount: 4200,
    fareLabel: '₹4,200',
    sceneTags: ['Stroke Alert', 'CT Bay Held'],
  },
  {
    code: '#RQ-3169',
    tier: 'bls',
    priority: 'STANDARD',
    pickupLabel: 'Phoenix Marketcity East Gate, Viman Nagar, Pune',
    pickupLat: 18.5621,
    pickupLng: 73.9167,
    hospitalName: 'Sahyadri Super Speciality Hospital',
    hospitalAddress: 'Plot No 13, Shastri Nagar, Yerawada, Pune',
    patientName: 'Sneha Joshi',
    patientPhone: '+91 9765402218',
    bloodGroup: 'A+',
    emergencyContact: 'Pranav Joshi',
    distanceKm: 4.2,
    etaMinutes: 9,
    fareAmount: 1200,
    fareLabel: '₹1,200',
    sceneTags: ['Wheelchair Ramp', 'Direct ER'],
  },
  {
    code: '#RQ-5403',
    tier: 'als',
    priority: 'URGENT',
    pickupLabel: 'Worli Sea Face South, Mumbai',
    pickupLat: 19.0091,
    pickupLng: 72.8152,
    hospitalName: 'Jaslok Hospital & Research Centre',
    hospitalAddress: '15, Dr. Deshmukh Marg, Pedder Road',
    patientName: 'Kabir Malhotra',
    patientPhone: '+91 9820776314',
    bloodGroup: 'B+',
    emergencyContact: 'Rhea Malhotra',
    distanceKm: 5.4,
    etaMinutes: 11,
    fareAmount: 2400,
    fareLabel: '₹2,400',
    sceneTags: ['Chest Pain', 'Oxygen Ready'],
  },
  {
    code: '#RQ-9187',
    tier: 'icu',
    priority: 'CRITICAL',
    pickupLabel: '4th Block, Jayanagar, Bengaluru',
    pickupLat: 12.9298,
    pickupLng: 77.5824,
    hospitalName: 'Apollo Speciality Hospital Jayanagar',
    hospitalAddress: '21/2, 14th Cross, 3rd Block East, Jayanagar',
    patientName: 'Meera Chatterjee',
    patientPhone: '+91 9880143321',
    bloodGroup: 'O+',
    emergencyContact: 'Arjun Chatterjee',
    distanceKm: 2.6,
    etaMinutes: 7,
    fareAmount: 4200,
    fareLabel: '₹4,200',
    sceneTags: ['Trauma Kit', 'ER Pre-Alerted'],
  },
];

const TRIP_STEPS: ReadonlyArray<{
  stage: Exclude<DriverTripStage, 'completed'>;
  statusTitle: string;
  actionLabel: string;
  nextStage: DriverTripStage;
}> = [
  {
    stage: 'accepted',
    statusTitle: 'Dispatch accepted · Ready to roll',
    actionLabel: 'Navigate to Pickup',
    nextStage: 'en_route',
  },
  {
    stage: 'en_route',
    statusTitle: 'Navigating to pickup point',
    actionLabel: 'I Have Arrived',
    nextStage: 'arrived',
  },
  {
    stage: 'arrived',
    statusTitle: 'Arrived at pickup location',
    actionLabel: 'Patient Onboard',
    nextStage: 'onboard',
  },
  {
    stage: 'onboard',
    statusTitle: 'Patient onboard · En route to hospital',
    actionLabel: 'Complete Trip',
    nextStage: 'completed',
  },
];

function pickRandomizedStandby(excludeIdx: number | null): {
  index: number;
  dispatch: SharedDriverDispatch;
  meta: DispatchCardMeta;
} {
  const candidates = DISPATCH_POOL.map((_, idx) => idx).filter((idx) => idx !== excludeIdx);
  const chosenIndex =
    candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  const tpl = DISPATCH_POOL[chosenIndex];
  return {
    index: chosenIndex,
    dispatch: {
      id: `dsp_standby_${chosenIndex}_${Date.now().toString(36)}`,
      uid: 'standby_demo',
      tier: tpl.tier,
      unitCode: 'ALS-04',
      vehiclePlate: 'MH 01 EM 4092',
      pickupLabel: tpl.pickupLabel,
      pickupLat: tpl.pickupLat,
      pickupLng: tpl.pickupLng,
      hospitalName: tpl.hospitalName,
      hospitalAddress: tpl.hospitalAddress,
      patientName: tpl.patientName,
      patientPhone: tpl.patientPhone,
      bloodGroup: tpl.bloodGroup,
      emergencyContact: tpl.emergencyContact,
      distanceKm: tpl.distanceKm,
      etaMinutes: tpl.etaMinutes,
      fareAmount: tpl.fareAmount,
      fareLabel: tpl.fareLabel,
      status: 'searching',
      driverAccepted: false,
      driverSkipped: false,
      createdAtMs: Date.now(),
      isSimulated: true,
    },
    meta: {
      code: tpl.code,
      priority: tpl.priority,
      sceneTags: tpl.sceneTags,
    },
  };
}

function deriveCardMetaForDispatch(
  req: SharedDriverDispatch,
  standbyMeta: DispatchCardMeta | null
): DispatchCardMeta {
  if (req.isSimulated && standbyMeta) {
    return standbyMeta;
  }
  let hash = 0;
  for (let i = 0; i < req.id.length; i++) {
    hash = (hash * 31 + req.id.charCodeAt(i)) % 9000;
  }
  const codeNum = 1000 + Math.abs(hash);
  const priority: PriorityTag =
    req.tier === 'icu' ? 'CRITICAL' : req.tier === 'als' ? 'URGENT' : 'STANDARD';
  const sceneTags: readonly [string, string] =
    req.tier === 'icu'
      ? ['Ventilator Ready', 'ER Pre-Alerted']
      : req.tier === 'als'
        ? ['Oxygen Ready', 'ER Pre-Alerted']
        : ['Trauma Kit', 'Direct ER'];
  return {
    code: `#RQ-${codeNum}`,
    priority,
    sceneTags,
  };
}

function formatClockTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Today';
  }
}

function sanitizeTelHref(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : 'tel:112';
}

type RgbTuple = readonly [number, number, number];

const EMERALD_BAR_RGB: RgbTuple = [16, 185, 129]; // #10B981
const AMBER_BAR_RGB: RgbTuple = [245, 158, 11]; // #F59E0B
const RED_BAR_RGB: RgbTuple = [225, 25, 32]; // #E11920

const EMERALD_TEXT_RGB: RgbTuple = [4, 120, 87]; // #047857
const AMBER_TEXT_RGB: RgbTuple = [180, 83, 9]; // #B45309
const RED_TEXT_RGB: RgbTuple = [225, 25, 32]; // #E11920

function lerpRgb(from: RgbTuple, to: RgbTuple, t: number): RgbTuple {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(from[0] + (to[0] - from[0]) * clamped),
    Math.round(from[1] + (to[1] - from[1]) * clamped),
    Math.round(from[2] + (to[2] - from[2]) * clamped),
  ];
}

function formatRgb(rgb: RgbTuple, alpha?: number): string {
  return alpha === undefined
    ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function computeContinuousCountdownTheme(secondsLeft: number) {
  const ratio = Math.max(0, Math.min(1, secondsLeft / REQUEST_COUNTDOWN_SECONDS));
  const barRgb =
    ratio >= 0.5
      ? lerpRgb(EMERALD_BAR_RGB, AMBER_BAR_RGB, (1 - ratio) / 0.5)
      : lerpRgb(AMBER_BAR_RGB, RED_BAR_RGB, (0.5 - ratio) / 0.5);
  const textRgb =
    ratio >= 0.5
      ? lerpRgb(EMERALD_TEXT_RGB, AMBER_TEXT_RGB, (1 - ratio) / 0.5)
      : lerpRgb(AMBER_TEXT_RGB, RED_TEXT_RGB, (0.5 - ratio) / 0.5);

  return {
    barColor: formatRgb(barRgb),
    pillBg: formatRgb(barRgb, 0.11),
    pillBorder: formatRgb(barRgb, 0.3),
    pillText: formatRgb(textRgb),
    frameBorderTint: formatRgb(barRgb, 0.35),
    frameShadowGlow: formatRgb(barRgb, 0.25),
    topEdgeGlow: formatRgb(barRgb, 0.12),
  };
}

/** Exact HomeScreen.tsx filled siren beacon micro-icon (unified driver/user app language). */
const HomeStyleSirenIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M10 2.6V4.2M4.8 4.9L5.9 6M15.2 4.9L14.1 6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M6.4 12.6L7.25 7.9C7.55 6.45 8.55 5.6 10 5.6C11.45 5.6 12.45 6.45 12.75 7.9L13.6 12.6H6.4Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="4.2" y="13.8" width="11.6" height="2.8" rx="1.4" fill="currentColor" />
  </svg>
);

/** Exact HomeScreen.tsx masked filled clock micro-icon. */
const HomeStyleClockIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => {
  const maskId = useId();
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <mask id={maskId}>
        <rect x="0" y="0" width="20" height="20" fill="#FFFFFF" />
        <path
          d="M10 6.2V10L12.6 11.6"
          stroke="#000000"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </mask>
      <circle
        cx="10"
        cy="10"
        r="6.8"
        fill="currentColor"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

/** E30-poster-inspired bold front-3/4 ambulance SVG entering from right edge, facing left. */
const PosterVehicleArtwork: React.FC<{ tier: AmbulanceTierId }> = ({ tier }) => {
  const isIcu = tier === 'icu';
  const isAls = tier === 'als';
  const roofPodFill = '#E2E8F0';
  const bodyWhite = '#FFFFFF';
  const bodyShade = '#F1F5F9';
  const sillSlate = '#CBD5E1';
  const ink = '#0F172A';
  const inkMid = '#1E293B';
  const signalRed = '#E11920';
  const crimsonDeep = '#B91C1C';

  return (
    <svg
      viewBox="0 0 435 262"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
      aria-hidden="true"
      className="h-auto w-full"
    >
      {/* Editorial Ground Contact Shadow under front bumper, chassis, and deep-dish tire */}
      <ellipse cx="264" cy="244" rx="220" ry="13" fill={ink} fillOpacity="0.14" />
      <ellipse cx="264" cy="246" rx="64" ry="8" fill={ink} fillOpacity="0.28" />
      <ellipse cx="106" cy="228" rx="72" ry="6" fill={ink} fillOpacity="0.16" />

      {/* Main Side Body + Rear Module extending cleanly off right edge (x = 540) */}
      {isIcu ? (
        <>
          {/* Towering High-Roof Mobile ICU Box + Rooftop HVAC */}
          <path
            d="M276 28C284 18 298 14 316 14H540V220H328V98L276 28Z"
            fill={bodyShade}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect
            x="344"
            y="6"
            width="92"
            height="12"
            rx="4"
            fill={sillSlate}
            stroke={ink}
            strokeWidth="2"
          />
          {/* ICU Wide Roof Lightbar + Amber Clearance Lamps */}
          <path
            d="M172 34L266 26C274 26 280 30 282 36L164 42C166 37 169 34 172 34Z"
            fill={signalRed}
            stroke={ink}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="206" y="29" width="24" height="6" rx="2.5" fill="#FFFFFF" fillOpacity="0.92" />
          <rect x="304" y="10" width="52" height="8" rx="3" fill={signalRed} stroke={ink} strokeWidth="1.6" />
        </>
      ) : isAls ? (
        <>
          {/* Aerodynamic Cardiac ALS Box Module + Dual Flush Brow Strobes */}
          <path
            d="M282 34C292 22 308 18 328 18H540V220H324V96L282 34Z"
            fill={bodyShade}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Box Brow Red Strobe Pair */}
          <rect x="308" y="25" width="38" height="8.5" rx="3.5" fill={signalRed} stroke={ink} strokeWidth="1.6" />
          <rect x="356" y="25" width="24" height="8.5" rx="3.5" fill={crimsonDeep} stroke={ink} strokeWidth="1.6" />
          {/* Cab Roof Lightbar */}
          <path
            d="M168 42L262 36C268 36 273 39 275 45L162 49C163 45 166 42 168 42Z"
            fill={signalRed}
            stroke={ink}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="202" y="38.5" width="22" height="5" rx="2" fill="#FFFFFF" fillOpacity="0.9" />
        </>
      ) : (
        <>
          {/* Sleek Rounded BLS Van Roof sweeping off right edge */}
          <path
            d="M274 39C300 35 340 34 388 34H540V220H324V98L274 39Z"
            fill={bodyShade}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Low-Profile Signal-Red BLS Roof Lightbar */}
          <path
            d="M170 43L260 36C267 36 272 39 274 45L164 49C165 45 167 43 170 43Z"
            fill={signalRed}
            stroke={ink}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="203" y="39" width="22" height="5" rx="2" fill="#FFFFFF" fillOpacity="0.92" />
        </>
      )}

      {/* Cab Shell, Fender, Hood & Front Body (Sculpted Left-Facing Front 3/4) */}
      <path
        d="M158 46L278 39L340 100V222H208L182 220H36C29 212 26 196 28 176L29 144C34 126 60 112 114 104L158 46Z"
        fill={bodyWhite}
        stroke={ink}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Side Door & Lower Rocker Cladding */}
      <path
        d="M336 96H540V222H334V160C334 132 324 108 336 96Z"
        fill={bodyWhite}
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="334" y="198" width="206" height="24" fill={sillSlate} />
      <line x1="334" y1="198" x2="540" y2="198" stroke={ink} strokeWidth="1.8" />
      <rect x="332" y="216" width="208" height="7" fill={ink} />

      {/* Door Seam & Recessed Door Handle */}
      <path d="M352 46V218" stroke={ink} strokeWidth="1.6" strokeOpacity="0.45" />
      <rect x="332" y="128" width="14" height="5" rx="2.5" fill={inkMid} />

      {/* Cab Side Window (Dark Obsidian Glass) */}
      <path
        d="M286 52L338 50L342 97L290 100L286 52Z"
        fill={ink}
        stroke={ink}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <polygon points="292,55 312,54 300,97 291,98" fill="#FFFFFF" fillOpacity="0.1" />

      {/* Hero Slanted Windshield (Deep Obsidian + Crisp Glass Glare + Wipers) */}
      <path
        d="M159 50L268 44C274 44 278 48 280 55L254 100L116 105L151 54C153 51 156 50 159 50Z"
        fill={ink}
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Subtle Glass Reflection Bands */}
      <polygon points="164,53 196,51 162,101 132,102" fill="#FFFFFF" fillOpacity="0.14" />
      <polygon points="208,50 220,49 186,100 175,101" fill="#FFFFFF" fillOpacity="0.09" />
      {/* Subtle Red Interior Dash Glow */}
      <path d="M138 99H208" stroke={signalRed} strokeWidth="2.4" strokeOpacity="0.7" strokeLinecap="round" />
      {/* Dual Cowl Windshield Wipers */}
      <path d="M126 104L184 96M188 102L244 93" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />

      {/* Sculpted Hood Highlight & Sharp Automotive Crease Lines */}
      <path
        d="M42 136C56 121 90 112 136 107L238 103L176 138L42 136Z"
        fill={bodyWhite}
      />
      <path d="M56 133L136 108" stroke={ink} strokeWidth="1.5" strokeOpacity="0.35" strokeLinecap="round" />
      <path d="M150 135L224 106" stroke={ink} strokeWidth="1.7" strokeOpacity="0.4" strokeLinecap="round" />

      {/* Hood Medical Cross Emblem (Tilted Perspective on Hood Nose) */}
      <g transform="translate(108, 120) skewX(-28) scale(1, 0.56)">
        <rect x="-4" y="-12" width="8" height="24" rx="2" fill={signalRed} />
        <rect x="-12" y="-4" width="24" height="8" rx="2" fill={signalRed} />
      </g>

      {/* Aerodynamic Side Mirror at A-Pillar */}
      <path
        d="M270 94L296 87C302 86 306 89 306 95V106C306 111 302 114 296 114L274 111L270 94Z"
        fill={inkMid}
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M278 96H298" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" />

      {/* Iconic E30-Inspired Dark Front Grille & Quad Projector Headlights */}
      <path
        d="M28 145C29 138 35 135 44 135L172 138C179 139 183 144 182 152L180 175L27 173L28 145Z"
        fill={ink}
      />
      {/* Left Pair Headlights (Outer Corner) */}
      <ellipse cx="44" cy="155" rx="10" ry="12" fill={inkMid} stroke="#CBD5E1" strokeWidth="1.6" />
      <ellipse cx="44" cy="155" rx="6.8" ry="8.4" fill="#FFFFFF" />
      <ellipse cx="43.5" cy="154" rx="3.4" ry="4.4" fill="#BAE6FD" />

      <ellipse cx="66" cy="156" rx="10" ry="12" fill={inkMid} stroke="#CBD5E1" strokeWidth="1.6" />
      <ellipse cx="66" cy="156" rx="6.8" ry="8.4" fill="#FFFFFF" />
      <ellipse cx="65.5" cy="155" rx="3.4" ry="4.4" fill="#BAE6FD" />

      {/* Center Grille Vertical Slats + Red Emergency Grille Strobes */}
      <g stroke="#475569" strokeWidth="1.8" strokeLinecap="round">
        <line x1="84" y1="141" x2="84" y2="171" />
        <line x1="90" y1="141" x2="90" y2="171" />
        <line x1="96" y1="141" x2="96" y2="171" />
        <line x1="102" y1="141" x2="102" y2="171" />
        <line x1="108" y1="141" x2="108" y2="171" />
      </g>
      <rect x="85" y="150" width="9" height="4.5" rx="1.5" fill={signalRed} />
      <rect x="98" y="150" width="9" height="4.5" rx="1.5" fill="#38BDF8" />

      {/* Right Pair Headlights (Inner Pair) */}
      <ellipse cx="126" cy="157" rx="11" ry="12.5" fill={inkMid} stroke="#CBD5E1" strokeWidth="1.7" />
      <ellipse cx="126" cy="157" rx="7.6" ry="8.8" fill="#FFFFFF" />
      <ellipse cx="125" cy="156" rx="3.8" ry="4.6" fill="#BAE6FD" />

      <ellipse cx="151" cy="157" rx="11.5" ry="12.5" fill={inkMid} stroke="#CBD5E1" strokeWidth="1.7" />
      <ellipse cx="151" cy="157" rx="8" ry="9" fill="#FFFFFF" />
      <ellipse cx="150" cy="156" rx="4" ry="4.8" fill="#BAE6FD" />

      {/* Amber Wrap-Around Corner Indicator */}
      <path
        d="M167 143L179 144V168L167 167V143Z"
        fill="#F59E0B"
        fillOpacity="0.92"
        stroke={ink}
        strokeWidth="1.4"
      />

      {/* Sculpted Lower Front Chin Bumper & Air Dam (E30 Poster Stance) */}
      <path
        d="M25 174L185 176L194 218H36C29 211 25 194 25 174Z"
        fill={bodyShade}
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Crisp Bumper Rub Strip & Lower Cooling Slots */}
      <path d="M26 180L184 182" stroke={ink} strokeWidth="5.5" strokeLinecap="round" />
      <rect x="44" y="191" width="16" height="6" rx="2" fill="#F59E0B" stroke={ink} strokeWidth="1.2" />
      <rect x="74" y="194" width="64" height="12" rx="3" fill={ink} />
      <g stroke="#475569" strokeWidth="1.4">
        <line x1="88" y1="195" x2="88" y2="205" />
        <line x1="106" y1="195" x2="106" y2="205" />
        <line x1="124" y1="195" x2="124" y2="205" />
      </g>
      <rect x="148" y="192" width="22" height="11" rx="2.5" fill={inkMid} stroke={ink} strokeWidth="1.2" />
      {/* Black Rubber Front Lip Splitter */}
      <path
        d="M32 214H196L192 226H40C35 223 33 219 32 214Z"
        fill={ink}
      />

      {/* ICU Heavy Front Bullbar Accent */}
      {isIcu && (
        <g stroke={inkMid} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M62 152V216M136 153V218" />
          <path d="M56 178H142M54 196H144" stroke={ink} strokeWidth="3.2" />
        </g>
      )}

      {/* Tier-Specific Side Body Livery & Emergency Graphics (x: 344..435) */}
      {isIcu ? (
        <>
          <rect x="348" y="158" width="90" height="11" fill={signalRed} />
          <rect x="348" y="172" width="90" height="5" fill={ink} />
          {/* Bold ICU Shield Crest */}
          <path
            d="M388 102L414 111V135C414 152 402 164 388 171C374 164 362 152 362 135V111L388 102Z"
            fill={signalRed}
            fillOpacity="0.14"
            stroke={signalRed}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="384" y="121" width="8" height="28" rx="2" fill={signalRed} />
          <rect x="374" y="131" width="28" height="8" rx="2" fill={signalRed} />
        </>
      ) : isAls ? (
        <>
          {/* Bold Cardiac ALS ECG Pulse Cutting Into Side Stripe */}
          <path
            d="M348 156H372L384 130L398 176L412 142L422 156H438"
            fill="none"
            stroke={signalRed}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="386" y="88" width="9.5" height="32" rx="2.5" fill={signalRed} />
          <rect x="374.5" y="99" width="32" height="9.5" rx="2.5" fill={signalRed} />
        </>
      ) : (
        <>
          {/* Crisp BLS Speed Stripe + Medical Cross */}
          <rect x="348" y="158" width="90" height="11" fill={signalRed} fillOpacity="0.92" />
          <rect x="386" y="104" width="10" height="34" rx="2.5" fill={signalRed} />
          <rect x="374" y="116" width="34" height="10" rx="2.5" fill={signalRed} />
        </>
      )}

      {/* Muscular Flared Front Wheel Arch & Deep Wheel Well */}
      <path
        d="M196 222C196 154 224 128 266 128C310 128 334 156 334 222H318C318 166 298 143 266 143C234 143 212 166 212 222H196Z"
        fill={roofPodFill}
        stroke={ink}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M210 222C210 165 234 141 266 141C299 141 320 165 320 222H210Z"
        fill={ink}
      />

      {/* Hero Deep-Dish Front Tire & Multi-Spoke Rim (Inspired by E30 Poster Wheel) */}
      <g>
        <ellipse cx="264" cy="197" rx="45" ry="49" fill={ink} stroke="#334155" strokeWidth="2.2" />
        <ellipse cx="262" cy="197" rx="35" ry="39" fill="none" stroke="#475569" strokeWidth="1.2" strokeOpacity="0.7" />
        {/* Signature Crisp White/Silver Deep Dish Lip */}
        <ellipse cx="260" cy="197" rx="30" ry="33.5" fill={inkMid} stroke="#E2E8F0" strokeWidth="6" />
        <ellipse cx="259" cy="197" rx="24.5" ry="27.5" fill={ink} />
        {/* Red Performance Brake Caliper Peek */}
        <path
          d="M274 182C279 188 280 202 274 210"
          stroke={signalRed}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {/* Crisp Multi-Spoke Mesh Geometry */}
        <g stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round">
          <line x1="259" y1="173" x2="259" y2="221" />
          <line x1="237" y1="197" x2="281" y2="197" />
          <line x1="243" y1="180" x2="275" y2="214" />
          <line x1="275" y1="180" x2="243" y2="214" />
          <line x1="249" y1="175" x2="269" y2="219" />
          <line x1="269" y1="175" x2="249" y2="219" />
        </g>
        {/* Center Cap */}
        <ellipse cx="259" cy="197" rx="7.5" ry="8.5" fill={sillSlate} stroke={ink} strokeWidth="1.8" />
        <ellipse cx="259" cy="197" rx="2.8" ry="3.2" fill={signalRed} />
      </g>
    </svg>
  );
};

export const DriverDashboardScreen: React.FC<DriverDashboardScreenProps> = ({
  user,
  profile,
  onSwitchToUserMode,
}) => {
  const [activeTab, setActiveTab] = useState<DriverTab>('requests');
  const [isOnline, setIsOnline] = useState<boolean>(() => getDriverOnlineState());
  const [sharedDispatches, setSharedDispatches] = useState<SharedDriverDispatch[]>(
    () => getSharedDriverDispatches()
  );
  const [standbyRequest, setStandbyRequest] = useState<SharedDriverDispatch | null>(
    null
  );
  const [standbyMeta, setStandbyMeta] = useState<DispatchCardMeta | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(REQUEST_COUNTDOWN_SECONDS);
  const [cardTransition, setCardTransition] = useState<CardTransitionPhase>('idle');
  const [completedTrips, setCompletedTrips] = useState<CompletedDriverTrip[]>(() =>
    getDriverCompletedTrips()
  );
  const [tripToast, setTripToast] = useState<{
    message: string;
    tone: 'success' | 'neutral';
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [pendingAcceptDispatch, setPendingAcceptDispatch] =
    useState<SharedDriverDispatch | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const lastPoolIndexRef = useRef<number | null>(null);
  const isAdvancingRef = useRef<boolean>(false);
  const pendingAcceptRef = useRef<SharedDriverDispatch | null>(null);
  const mapGlowFilterId = useId();

  const unitCode = 'ALS-04';
  const vehiclePlate = 'MH 01 EM 4092';
  const driverName = (profile?.fullName || user.displayName || 'Driver Unit').trim();

  const clearSwapTimers = useCallback(() => {
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    isAdvancingRef.current = false;
  }, []);

  useEffect(() => {
    const syncList = (items: SharedDriverDispatch[]) => {
      setSharedDispatches(items);
    };
    syncList(getSharedDriverDispatches());
    return subscribeSharedDriverDispatches(syncList);
  }, []);

  useEffect(() => {
    setDriverOnlineState(isOnline);
  }, [isOnline]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearSwapTimers();
    };
  }, [clearSwapTimers]);

  // Derive active accepted trip (real user dispatch or standby demo dispatch)
  const activeTrip = useMemo(() => {
    const liveAccepted = sharedDispatches.find(
      (d) =>
        d.driverAccepted &&
        d.status !== 'completed' &&
        d.status !== 'cancelled' &&
        d.driverStage !== 'completed'
    );
    if (liveAccepted) return liveAccepted;
    if (
      standbyRequest &&
      standbyRequest.driverAccepted &&
      standbyRequest.driverStage !== 'completed'
    ) {
      return standbyRequest;
    }
    return null;
  }, [sharedDispatches, standbyRequest]);

  // Live pending requests from user app (always prioritized first)
  const livePendingRequests = useMemo(
    () =>
      sharedDispatches.filter(
        (d) =>
          !d.driverAccepted &&
          !d.driverSkipped &&
          d.status !== 'completed' &&
          d.status !== 'cancelled'
      ),
    [sharedDispatches]
  );

  // Derive next incoming request waiting for driver acceptance (real user requests first)
  const incomingRequest = useMemo(() => {
    if (!isOnline || activeTrip) return null;
    if (livePendingRequests.length > 0) return livePendingRequests[0];
    if (
      standbyRequest &&
      !standbyRequest.driverAccepted &&
      !standbyRequest.driverSkipped
    ) {
      return standbyRequest;
    }
    return null;
  }, [activeTrip, isOnline, livePendingRequests, standbyRequest]);

  const incomingCardMeta = useMemo(() => {
    if (!incomingRequest) return null;
    return deriveCardMetaForDispatch(incomingRequest, standbyMeta);
  }, [incomingRequest, standbyMeta]);

  // When Online with no real user request queued yet, gently surface a randomized standby request
  useEffect(() => {
    if (!isOnline || activeTrip) return;
    if (livePendingRequests.length > 0 || standbyRequest) return;

    const timer = window.setTimeout(() => {
      const next = pickRandomizedStandby(lastPoolIndexRef.current);
      lastPoolIndexRef.current = next.index;
      setStandbyMeta(next.meta);
      setStandbyRequest(next.dispatch);
      setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [activeTrip, isOnline, livePendingRequests.length, standbyRequest]);

  const showToastMessage = useCallback(
    (message: string, tone: 'success' | 'neutral' = 'success', durationMs = 3200) => {
      setTripToast({ message, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setTripToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  // Smoothly cycle to a different randomized dispatch on Skip or 15s expiry
  const cycleToNextDispatch = useCallback(
    (req: SharedDriverDispatch) => {
      if (isAdvancingRef.current) return;
      isAdvancingRef.current = true;

      showToastMessage('Passed to nearest unit · Loading next...', 'neutral', 1500);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const executeSwap = () => {
        if (!req.isSimulated) {
          const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
            ...prev,
            driverSkipped: true,
          }));
          setSharedDispatches(updatedList);
        } else {
          const next = pickRandomizedStandby(lastPoolIndexRef.current);
          lastPoolIndexRef.current = next.index;
          setStandbyMeta(next.meta);
          setStandbyRequest(next.dispatch);
        }

        setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);

        if (prefersReducedMotion) {
          setCardTransition('idle');
          isAdvancingRef.current = false;
          return;
        }

        setCardTransition('entering');
        enterTimerRef.current = window.setTimeout(() => {
          setCardTransition('idle');
          enterTimerRef.current = null;
          isAdvancingRef.current = false;
        }, 280);
      };

      if (prefersReducedMotion) {
        executeSwap();
        return;
      }

      setCardTransition('exiting');
      swapTimerRef.current = window.setTimeout(() => {
        swapTimerRef.current = null;
        executeSwap();
      }, 210);
    },
    [showToastMessage]
  );

  // Reset countdown cleanly whenever a new incoming request appears
  useEffect(() => {
    if (!incomingRequest) {
      setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
      return;
    }
    setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
  }, [incomingRequest?.id]);

  // Real 15s -> 0s countdown timer (paused while accept transition plays)
  useEffect(() => {
    if (!incomingRequest || activeTrip || !isOnline || pendingAcceptDispatch) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTrip, incomingRequest?.id, isOnline, pendingAcceptDispatch]);

  // Auto-cycle to next randomized request when timer reaches 0
  useEffect(() => {
    if (
      secondsLeft === 0 &&
      incomingRequest &&
      !activeTrip &&
      isOnline &&
      !pendingAcceptDispatch &&
      !isAdvancingRef.current
    ) {
      cycleToNextDispatch(incomingRequest);
    }
  }, [
    activeTrip,
    cycleToNextDispatch,
    incomingRequest,
    isOnline,
    pendingAcceptDispatch,
    secondsLeft,
  ]);

  const handleToggleOnline = () => {
    if (pendingAcceptRef.current) return;
    clearSwapTimers();
    setCardTransition('idle');
    setIsOnline((prev) => {
      const next = !prev;
      if (!next && !activeTrip) {
        setStandbyRequest(null);
        setStandbyMeta(null);
      }
      return next;
    });
  };

  const commitAcceptedDispatch = useCallback(
    (req: SharedDriverDispatch) => {
      clearSwapTimers();
      setCardTransition('idle');

      if (req.isSimulated) {
        setStandbyRequest({
          ...req,
          status: 'assigned',
          driverAccepted: true,
          driverStage: 'accepted',
        });
        return;
      }

      const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
        ...prev,
        status: 'assigned',
        driverAccepted: true,
        driverSkipped: false,
        driverStage: 'accepted',
      }));
      setSharedDispatches(updatedList);

      if (req.uid === user.uid) {
        updateDispatchLifecycle(user.uid, req.id, {
          status: 'assigned',
          unitCode,
          vehiclePlate,
        }).catch(() => {});
      }
    },
    [clearSwapTimers, unitCode, user.uid, vehiclePlate]
  );

  const handleAcceptDispatch = (req: SharedDriverDispatch) => {
    if (pendingAcceptRef.current) return;
    clearSwapTimers();
    setCardTransition('idle');
    pendingAcceptRef.current = req;
    setPendingAcceptDispatch(req);
  };

  const handleAcceptMidpointSwap = useCallback(() => {
    const req = pendingAcceptRef.current;
    if (!req) return;
    commitAcceptedDispatch(req);
  }, [commitAcceptedDispatch]);

  const handleAcceptTransitionComplete = useCallback(() => {
    pendingAcceptRef.current = null;
    setPendingAcceptDispatch(null);
  }, []);

  const handleSkipDispatch = (req: SharedDriverDispatch) => {
    if (pendingAcceptRef.current) return;
    cycleToNextDispatch(req);
  };

  const handleAdvanceTripStage = (trip: SharedDriverDispatch) => {
    const currentStage = trip.driverStage ?? 'accepted';
    const currentStep =
      TRIP_STEPS.find((s) => s.stage === currentStage) ?? TRIP_STEPS[0];
    const nextStage = currentStep.nextStage;

    if (nextStage === 'completed') {
      const completedRecord: CompletedDriverTrip = {
        id: trip.id,
        tier: trip.tier,
        unitCode: trip.unitCode || unitCode,
        pickupLabel: trip.pickupLabel,
        hospitalName: trip.hospitalName,
        patientName: trip.patientName,
        distanceKm: trip.distanceKm,
        fareAmount: trip.fareAmount,
        fareLabel: trip.fareLabel,
        completedAtMs: Date.now(),
      };
      setCompletedTrips(recordDriverCompletedTrip(completedRecord));

      if (trip.isSimulated) {
        setStandbyRequest(null);
        setStandbyMeta(null);
      } else {
        const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
          ...prev,
          status: 'completed',
          driverStage: 'completed',
        }));
        setSharedDispatches(updatedList);
        if (trip.uid === user.uid) {
          updateDispatchLifecycle(user.uid, trip.id, {
            status: 'completed',
            etaSeconds: 0,
            completedAt: Date.now(),
          }).catch(() => {});
        }
      }

      showToastMessage(
        `Trip completed · ${trip.fareLabel} added to today's earnings`,
        'success',
        3200
      );
      return;
    }

    const mappedFirestoreStatus: 'assigned' | 'en_route' | 'arrived' =
      nextStage === 'en_route'
        ? 'en_route'
        : nextStage === 'arrived' || nextStage === 'onboard'
          ? 'arrived'
          : 'assigned';

    if (trip.isSimulated) {
      setStandbyRequest({
        ...trip,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      });
    } else {
      const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
        ...prev,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      }));
      setSharedDispatches(updatedList);
      if (trip.uid === user.uid) {
        updateDispatchLifecycle(user.uid, trip.id, {
          status: mappedFirestoreStatus,
          etaSeconds:
            nextStage === 'arrived' || nextStage === 'onboard' ? 0 : trip.etaMinutes * 60,
        }).catch(() => {});
      }
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut(auth);
    } finally {
      setSigningOut(false);
    }
  };

  const todayStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();
    const todayTrips = completedTrips.filter((t) => t.completedAtMs >= startMs);
    const totalFare = todayTrips.reduce((sum, t) => sum + t.fareAmount, 0);
    return {
      count: todayTrips.length,
      earningsLabel: `₹${totalFare.toLocaleString('en-IN')}`,
    };
  }, [completedTrips]);

  const activeStepMeta = useMemo(() => {
    if (!activeTrip) return null;
    const stage = activeTrip.driverStage ?? 'accepted';
    const index = TRIP_STEPS.findIndex((s) => s.stage === stage);
    return {
      index: index >= 0 ? index : 0,
      step: TRIP_STEPS[index >= 0 ? index : 0],
    };
  }, [activeTrip]);

  const countdownTheme = useMemo(
    () => computeContinuousCountdownTheme(secondsLeft),
    [secondsLeft]
  );

  return (
    <div className="resq-fade-in relative flex h-full w-full flex-col overflow-hidden bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)] text-[#0F172A]">
      <style>{DRIVER_COCKPIT_STYLES}</style>

      {/* Living Mini-City Backdrop: soft slate-mist city blocks, arterial roads, traffic dots, and ALS-04 radar ping */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.58)_46%,rgba(0,0,0,0.16)_78%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.58)_46%,rgba(0,0,0,0.16)_78%,transparent_96%)]"
      >
        <svg
          viewBox="0 0 1200 760"
          preserveAspectRatio="xMidYMin slice"
          className="h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g fill="rgba(15, 23, 42, 0.042)" stroke="rgba(255, 255, 255, 0.28)" strokeWidth="1">
            <rect x="34" y="42" width="118" height="72" rx="10" />
            <rect x="174" y="34" width="142" height="80" rx="10" />
            <rect x="344" y="48" width="108" height="66" rx="10" />
            <rect x="480" y="36" width="164" height="78" rx="12" />
            <rect x="676" y="44" width="128" height="70" rx="10" />
            <rect x="832" y="38" width="148" height="76" rx="10" />
            <rect x="1008" y="46" width="146" height="68" rx="10" />

            <rect x="42" y="148" width="110" height="94" rx="12" />
            <rect x="174" y="148" width="142" height="94" rx="12" />
            <rect x="344" y="148" width="108" height="94" rx="12" />
            <rect x="480" y="148" width="164" height="94" rx="12" />
            <rect x="676" y="148" width="128" height="94" rx="12" />
            <rect x="832" y="148" width="148" height="94" rx="12" />
            <rect x="1008" y="148" width="146" height="94" rx="12" />

            <rect x="34" y="276" width="118" height="106" rx="12" />
            <rect x="174" y="276" width="142" height="106" rx="12" />
            <rect x="344" y="276" width="108" height="106" rx="12" />
            <rect x="480" y="276" width="164" height="106" rx="12" />
            <rect x="676" y="276" width="128" height="106" rx="12" />
            <rect x="832" y="276" width="148" height="106" rx="12" />
            <rect x="1008" y="276" width="146" height="106" rx="12" />

            <rect x="48" y="416" width="104" height="88" rx="10" />
            <rect x="174" y="416" width="142" height="88" rx="10" />
            <rect x="344" y="416" width="108" height="88" rx="10" />
            <rect x="480" y="416" width="164" height="88" rx="10" />
            <rect x="676" y="416" width="128" height="88" rx="10" />
            <rect x="832" y="416" width="148" height="88" rx="10" />
          </g>

          <g fill="rgba(5, 150, 105, 0.045)">
            <rect x="352" y="156" width="92" height="78" rx="10" />
            <rect x="840" y="284" width="132" height="90" rx="10" />
          </g>

          <g fill="none" strokeLinecap="round">
            <path
              d="M0 132H1200M0 260H1200M0 398H1200"
              stroke="rgba(255, 255, 255, 0.42)"
              strokeWidth="10"
            />
            <path
              d="M0 132H1200M0 260H1200M0 398H1200"
              stroke="rgba(15, 23, 42, 0.06)"
              strokeWidth="1.2"
              strokeDasharray="6 8"
            />
            <path
              d="M162 0V680M330 0V680M466 0V680M660 0V680M818 0V680M994 0V680"
              stroke="rgba(255, 255, 255, 0.36)"
              strokeWidth="8"
            />
            <path
              d="M162 0V680M330 0V680M466 0V680M660 0V680M818 0V680M994 0V680"
              stroke="rgba(15, 23, 42, 0.05)"
              strokeWidth="1"
            />
            <path
              d="M-40 330 Q 420 268 740 162 T 1240 88"
              stroke="rgba(56, 189, 248, 0.16)"
              strokeWidth="4.5"
            />
          </g>

          <g>
            <circle
              cx="236"
              cy="132"
              r="3.2"
              fill="#0F172A"
              className="resq-driver-traffic-dot"
            />
            <circle
              cx="536"
              cy="260"
              r="3.5"
              fill="#38BDF8"
              className="resq-driver-traffic-dot"
              style={{ animationDelay: '-2.6s' }}
            />
            <circle
              cx="742"
              cy="132"
              r="3"
              fill="#059669"
              className="resq-driver-traffic-dot"
              style={{ animationDelay: '-4.2s' }}
            />
          </g>

          <g transform="translate(818, 132)">
            <circle r="34" fill="rgba(225, 25, 32, 0.05)" />
            <circle
              r="18"
              fill="none"
              stroke={isOnline ? 'rgba(225, 25, 32, 0.42)' : 'rgba(100, 116, 139, 0.35)'}
              strokeWidth="1.5"
              className={isOnline ? 'resq-driver-radar-ring' : undefined}
            />
            <circle
              r="5.5"
              fill={isOnline ? '#E11920' : '#64748B'}
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </g>
        </svg>
      </div>

      {/* Scrollable Main Column + Sticky Header & Bottom Dock */}
      <main
        ref={mainScrollRef}
        onScroll={(e) => {
          setIsHeaderScrolled(e.currentTarget.scrollTop > 6);
        }}
        className="no-scrollbar relative z-10 flex flex-1 min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        {/* Sleek Frosted Glass Top Bar */}
        <header
          style={{
            backgroundColor: isHeaderScrolled
              ? 'rgba(221, 228, 238, 0.62)'
              : 'rgba(221, 228, 238, 0.36)',
            backdropFilter: 'blur(14px) saturate(150%)',
            WebkitBackdropFilter: 'blur(14px) saturate(150%)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.6)',
            boxShadow: isHeaderScrolled
              ? '0 1px 0 rgba(15, 23, 42, 0.06), 0 10px 26px -12px rgba(15, 23, 42, 0.16)'
              : '0 4px 16px -12px rgba(15, 23, 42, 0.1)',
          }}
          className="sticky top-0 z-30 w-full shrink-0 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2 lg:pt-[max(0.9rem,env(safe-area-inset-top))] transition-[background-color,box-shadow] duration-200"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandHeader variant="light" size="prominent" />
              <span
                className="inline-flex items-center rounded-full border border-white/40 bg-[#0F172A]/85 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] tabular-nums text-white backdrop-blur-sm whitespace-nowrap"
                style={{
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.22), 0 3px 10px -3px rgba(15,23,42,0.28)',
                }}
              >
                {unitCode}
              </span>
            </div>

            {/* Smoked-Mist Eclipse Online / Offline Toggle */}
            <div
              className="inline-flex shrink-0 items-center rounded-full p-[3px] backdrop-blur-md"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.72)',
                boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.08)',
              }}
            >
              <button
                type="button"
                onClick={handleToggleOnline}
                aria-pressed={isOnline}
                style={
                  isOnline
                    ? {
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 6px 14px -4px rgba(15,23,42,0.34)',
                      }
                    : {
                        background: 'rgba(255, 255, 255, 0.72)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.88), 0 2px 8px -3px rgba(15,23,42,0.12)',
                      }
                }
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-3.5 text-[12.5px] font-bold tracking-wide whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] ${
                  isOnline
                    ? 'text-white border border-white/15 focus-visible:ring-[#0F172A]'
                    : 'text-[#475569] border border-white/75 hover:bg-white/90 focus-visible:ring-slate-900'
                }`}
              >
                <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                  {isOnline && (
                    <span className="resq-driver-ping-ring absolute inset-0 rounded-full bg-[#10B981]" />
                  )}
                  <span
                    className={`relative h-2 w-2 rounded-full ${
                      isOnline
                        ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                        : 'bg-slate-400'
                    }`}
                  />
                </span>
                <span>{isOnline ? 'Online' : 'Offline'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Floating Non-Shifting Pill Toast */}
        {tripToast && (
          <div
            role="status"
            className="pointer-events-none fixed inset-x-4 top-[62px] z-40 flex justify-center"
          >
            <div
              className={`resq-fade-up inline-flex items-center justify-center gap-2 rounded-full border px-4 py-1.5 text-[12.5px] font-semibold backdrop-blur-md ${
                tripToast.tone === 'success'
                  ? 'border-emerald-200/90 bg-emerald-50/95 text-emerald-950 shadow-[0_10px_24px_-8px_rgba(5,150,105,0.32)]'
                  : 'border-slate-300/70 bg-[#0F172A]/92 text-white shadow-[0_10px_24px_-8px_rgba(15,23,42,0.42)]'
              }`}
            >
              {tripToast.tone === 'success' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              )}
              <span>{tripToast.message}</span>
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-4 pt-1.5 pb-2.5 sm:px-6">

          {activeTab === 'requests' ? (
            <div className="my-auto w-full">
              {/* Active Trip State */}
              {activeTrip && activeStepMeta ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                  {/* Left Column (Desktop) / Top (Mobile): Double-Stepped Smoked-Glass Live Map Preview */}
                  <section
                    aria-label="Live trip route preview"
                    className="lg:col-span-6 rounded-[26px] p-[4px]"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(255,255,255,0.58) 0%, rgba(30,41,59,0.18) 44%, rgba(15,23,42,0.34) 100%)',
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.62)',
                      boxShadow:
                        '0 14px 32px -10px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.7)',
                    }}
                  >
                    <div className="relative overflow-hidden rounded-[22px] bg-[#0D1117] p-[2px]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{ opacity: 0.55 }}
                      >
                        <div
                          className="resq-driver-prism-spin"
                          style={{
                            position: 'absolute',
                            left: '50%',
                            top: '50%',
                            width: '155%',
                            minWidth: '520px',
                            aspectRatio: '1 / 1',
                            background: DRIVER_MAP_PRISM_GRADIENT,
                          }}
                        />
                      </div>

                      <div
                        className="relative z-10 overflow-hidden rounded-[20px] bg-[#080A0E] p-4 text-white"
                        style={{
                          boxShadow:
                            'inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.2)',
                        }}
                      >
                        <svg
                          viewBox="0 0 360 150"
                          preserveAspectRatio="xMidYMid slice"
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                          <defs>
                            <filter
                              id={mapGlowFilterId}
                              filterUnits="userSpaceOnUse"
                              x="-40"
                              y="-40"
                              width="440"
                              height="230"
                            >
                              <feGaussianBlur stdDeviation="1.4" />
                            </filter>
                          </defs>
                          <rect width="360" height="150" fill="#07090E" />
                          {DARK_CITY_BLOCKS.map((block, idx) => (
                            <rect
                              key={idx}
                              x={block.x}
                              y={block.y}
                              width={block.w}
                              height={block.h}
                              rx="2"
                              fill={block.fill}
                            />
                          ))}
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="7.5"
                            strokeOpacity="0.25"
                            strokeLinecap="round"
                            filter={`url(#${mapGlowFilterId})`}
                          />
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#E0F2FE"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            pathLength={100}
                            strokeDasharray="16 84"
                            className="resq-driver-route-pulse"
                          />
                          {(() => {
                            const markerCoords = [
                              { x: 64, y: 75 },
                              { x: 158, y: 63 },
                              { x: 224, y: 47 },
                              { x: 280, y: 40 },
                            ][activeStepMeta.index] ?? { x: 64, y: 75 };
                            return (
                              <g transform={`translate(${markerCoords.x}, ${markerCoords.y})`}>
                                <circle r="14" fill="rgba(225,25,32,0.3)" />
                                <circle
                                  r="7"
                                  fill="#E11920"
                                  stroke="#FFFFFF"
                                  strokeWidth="2.2"
                                />
                              </g>
                            );
                          })()}
                          <g transform="translate(304, 38)">
                            <circle r="11" fill="rgba(56,189,248,0.26)" />
                            <circle
                              r="5.5"
                              fill="#38BDF8"
                              stroke="#FFFFFF"
                              strokeWidth="2"
                            />
                          </g>
                        </svg>

                        <div className="relative z-10 flex min-h-[164px] flex-col justify-between">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[12px] font-semibold text-sky-300 backdrop-blur-sm">
                              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="tabular-nums">
                                {activeTrip.distanceKm} km · {activeTrip.etaMinutes} min
                              </span>
                            </span>
                            <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm">
                              {activeTrip.fareLabel}
                            </span>
                          </div>

                          <div className="mt-14 flex items-end justify-between gap-4">
                            <div className="min-w-0 flex-1 pr-2">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300">
                                {activeStepMeta.index < 3 ? 'Pickup target' : 'Hospital drop-off'}
                              </p>
                              <p className="truncate text-[15px] font-bold text-white">
                                {activeStepMeta.index < 3
                                  ? activeTrip.pickupLabel
                                  : activeTrip.hospitalName}
                              </p>
                            </div>

                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                                activeStepMeta.index < 3
                                  ? `${activeTrip.pickupLat},${activeTrip.pickupLng}`
                                  : activeTrip.hospitalName
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 text-[12.5px] font-bold text-[#0F172A] shadow-md transition-transform active:scale-[0.97] whitespace-nowrap"
                            >
                              <span>Open Maps</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Right Column (Desktop) / Bottom (Mobile): Frosted Active Trip Controls */}
                  <section
                    aria-label="Active trip progress"
                    className="lg:col-span-6 rounded-[28px] p-[4px]"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.28) 52%, rgba(255,255,255,0.62) 100%)',
                      border: '1px solid rgba(255,255,255,0.72)',
                      boxShadow:
                        '0 16px 36px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.82)',
                    }}
                  >
                    <div className="rounded-[24px] bg-white/92 p-5 backdrop-blur-xl">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                            TIER_BADGE_META[activeTrip.tier].badgeClass
                          }`}
                        >
                          {TIER_BADGE_META[activeTrip.tier].short}
                        </span>
                        <span className="rounded-full border border-slate-200/80 bg-slate-100/90 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#475569]">
                          Step {activeStepMeta.index + 1} of 4
                        </span>
                      </div>

                      <div aria-hidden="true" className="mt-3 grid grid-cols-4 gap-1.5">
                        {TRIP_STEPS.map((stepItem, idx) => (
                          <div
                            key={stepItem.stage}
                            className={`h-2 rounded-full transition-colors ${
                              idx <= activeStepMeta.index
                                ? 'bg-[#E11920] shadow-[0_0_8px_rgba(225,25,32,0.35)]'
                                : 'bg-slate-200/85'
                            }`}
                          />
                        ))}
                      </div>

                      <h2 className="mt-4 font-[family-name:var(--font-display)] text-[19px] font-bold tracking-tight text-[#0F172A]">
                        {activeStepMeta.step.statusTitle}
                      </h2>

                      <div className="mt-4 space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                              Patient
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2">
                              <p className="truncate text-[16px] font-bold text-[#0F172A]">
                                {activeTrip.patientName}
                              </p>
                              {activeTrip.bloodGroup && activeTrip.bloodGroup !== 'Unknown' && (
                                <span className="inline-flex items-center rounded-full border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                                  Blood {activeTrip.bloodGroup}
                                </span>
                              )}
                            </div>
                          </div>

                          <a
                            href={sanitizeTelHref(activeTrip.patientPhone)}
                            aria-label={`Call ${activeTrip.patientName}`}
                            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                            style={{
                              background:
                                'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                              boxShadow:
                                'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                            }}
                          >
                            <PhoneCall className="h-5 w-5" aria-hidden="true" />
                          </a>
                        </div>

                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex items-stretch gap-3">
                          <div className="flex flex-col items-center py-1" aria-hidden="true">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#E11920] ring-4 ring-red-500/15" />
                            <span className="my-1 w-px flex-1 border-l-2 border-dashed border-[#CBD5E1]" />
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#059669] ring-4 ring-emerald-500/15" />
                          </div>
                            <div className="min-w-0 flex-1 space-y-2.5 text-[13.5px]">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Pickup
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.pickupLabel}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Hospital Drop-off
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.hospitalName}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAdvanceTripStage(activeTrip)}
                        className="mt-4 flex min-h-[56px] w-full items-center justify-between rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                        style={{
                          background:
                            activeStepMeta.index === 3
                              ? 'linear-gradient(180deg, #059669 0%, #047857 100%)'
                              : 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                          boxShadow:
                            activeStepMeta.index === 3
                              ? 'inset 0 1px 0 rgba(255,255,255,0.24), 0 12px 26px -6px rgba(5,150,105,0.4)'
                              : 'inset 0 1px 0 rgba(255,255,255,0.2), 0 12px 26px -6px rgba(15,23,42,0.32)',
                        }}
                      >
                        <span>{activeStepMeta.step.actionLabel}</span>
                        <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                </div>
              ) : !isOnline ? (
                /* Offline State — Calm Double-Stepped Frosted Glass Card */
                <section
                  aria-label="Driver offline status"
                  className="mx-auto w-full max-w-2xl rounded-[30px] p-[4px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                    border: '1px solid rgba(255,255,255,0.75)',
                    boxShadow:
                      '0 18px 40px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="rounded-[26px] bg-white/88 p-6 sm:p-8 backdrop-blur-xl">
                    <div className="flex items-center justify-between gap-4">
                      <div className="relative flex h-20 w-24 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/90 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <svg
                          viewBox="0 0 96 68"
                          className="h-16 w-20"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="48" cy="34" r="30" stroke="rgba(15,23,42,0.07)" strokeWidth="1" />
                          <circle cx="48" cy="34" r="20" stroke="rgba(15,23,42,0.10)" strokeWidth="1" strokeDasharray="3 3" />
                          <path
                            d="M16 40V27C16 24.8 17.8 23 20 23H53C55.2 23 57 24.8 57 27V44H18C16.9 44 16 43.1 16 42Z"
                            fill="#0F172A"
                          />
                          <path
                            d="M57 29H68.5C70.2 29 71.8 29.9 72.7 31.4L77.2 38.6C77.7 39.4 78 40.3 78 41.3V44H57V29Z"
                            fill="#1E293B"
                          />
                          <path
                            d="M60 32H67.5L71.2 37.5H60V32Z"
                            fill="#CBD5E1"
                          />
                          <rect x="44" y="19.5" width="9" height="3.5" rx="1.75" fill="#E11920" />
                          <path
                            d="M35.5 29V38M31 33.5H40"
                            stroke="#E11920"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <circle cx="29" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                          <circle cx="66" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                        </svg>
                      </div>

                      <div className="text-right">
                        <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100/90 px-3 py-1 text-[12px] font-bold tracking-wide tabular-nums text-[#334155]">
                          {vehiclePlate}
                        </span>
                        <p className="mt-1.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                          Standby · Shift Paused
                        </p>
                      </div>
                    </div>

                    <h1 className="mt-5 font-[family-name:var(--font-display)] text-[24px] sm:text-[26px] font-bold tracking-tight text-[#0F172A]">
                      Ready to start shift, {driverName.split(' ')[0]}?
                    </h1>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-[#475569]">
                      You are currently offline. Go online to receive nearby emergency and scheduled ambulance requests.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                          Today’s Trips
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#0F172A]">
                          {todayStats.count}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(5,150,105,0.06)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#047857]">
                          Today’s Earnings
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#059669]">
                          {todayStats.earningsLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsOnline(true)}
                      className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 26px -6px rgba(15,23,42,0.32)',
                      }}
                    >
                      <Power className="h-5 w-5 text-[#22C55E]" aria-hidden="true" />
                      <span>Go Online to Receive Requests</span>
                    </button>
                  </div>
                </section>
              ) : incomingRequest && incomingCardMeta ? (
                /* Online — Hero Incoming Dispatch Card with Real 15s Countdown & Micro-Components */
                <section
                  key={incomingRequest.id}
                  aria-label="Incoming dispatch request"
                  className={`mx-auto w-full max-w-2xl rounded-[30px] p-[4px] ${
                    cardTransition === 'exiting'
                      ? 'resq-driver-card-exit'
                      : cardTransition === 'entering'
                        ? 'resq-driver-card-enter'
                        : ''
                  }`}
                  style={{
                    background: `linear-gradient(155deg, ${countdownTheme.frameBorderTint} 0%, rgba(255,255,255,0.82) 28%, rgba(148,163,184,0.28) 68%, rgba(255,255,255,0.72) 100%)`,
                    border: '1px solid rgba(255,255,255,0.78)',
                    boxShadow: `0 -6px 26px -10px ${countdownTheme.frameShadowGlow}, 0 20px 44px -14px rgba(15,23,42,0.24), inset 0 1px 0 rgba(255,255,255,0.88)`,
                  }}
                >
                  <div className="relative overflow-hidden rounded-[26px] bg-white/94 backdrop-blur-xl">
                    {/* E30-Poster-Inspired Editorial Ground Sweep + Huge Front-3/4 Vehicle Entering From Right (opacity 0.87) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                    >
                      <div
                        className="absolute inset-x-0 bottom-[102px] sm:bottom-[104px] h-[220px]"
                        style={{
                          background:
                            'radial-gradient(85% 95% at 78% 92%, rgba(15,23,42,0.08) 0%, rgba(15,23,42,0.025) 54%, transparent 100%)',
                        }}
                      />
                      <div
                        key={`${incomingRequest.id}-${incomingRequest.tier}`}
                        style={{ opacity: 0.87 }}
                        className="resq-poster-vehicle-enter absolute bottom-[106px] sm:bottom-[108px] -right-[4%] sm:-right-[2%] w-[88%] sm:w-[66%] max-w-[445px] select-none"
                      >
                        <PosterVehicleArtwork tier={incomingRequest.tier} />
                      </div>
                    </div>

                    {/* Soft top-left editorial legibility feather (keeps lower-right vehicle 100% rich & uncovered) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-[1]"
                      style={{
                        background:
                          'radial-gradient(78% 72% at 14% 28%, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.52) 48%, transparent 82%)',
                      }}
                    />

                    {/* Subtle urgency ambient glow on top edge (emerald -> amber -> signal red) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-20 transition-opacity duration-300"
                      style={{
                        background: `radial-gradient(85% 100% at 50% 0%, ${countdownTheme.topEdgeGlow} 0%, transparent 100%)`,
                      }}
                    />

                    {/* Real 15-second continuous countdown bar (emerald -> amber -> signal red) */}
                    <div
                      role="progressbar"
                      aria-label="Dispatch response time remaining"
                      aria-valuemin={0}
                      aria-valuemax={REQUEST_COUNTDOWN_SECONDS}
                      aria-valuenow={secondsLeft}
                      className="relative z-10 h-1.5 w-full overflow-hidden bg-slate-200/75"
                    >
                      <div
                        className="resq-driver-countdown-bar h-full"
                        style={{
                          width: `${(Math.max(0, secondsLeft) / REQUEST_COUNTDOWN_SECONDS) * 100}%`,
                          backgroundColor: countdownTheme.barColor,
                          transition: 'background-color 1000ms linear, width 1000ms linear',
                        }}
                      />
                    </div>

                    <div className="relative z-10 p-3.5 sm:p-5">
                      {/* Card Header Depth: Tier + Priority + Monospace Dispatch ID + Live 15s->0s Counter */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                              TIER_BADGE_META[incomingRequest.tier].badgeClass
                            }`}
                          >
                            {TIER_BADGE_META[incomingRequest.tier].short}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold tracking-[0.06em] uppercase ${
                              PRIORITY_BADGE_CLASS[incomingCardMeta.priority]
                            }`}
                          >
                            {incomingCardMeta.priority}
                          </span>
                          <span className="font-mono text-[11.5px] font-semibold text-[#64748B]">
                            {incomingCardMeta.code}
                          </span>
                        </div>

                        <div
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-extrabold tabular-nums"
                          style={{
                            backgroundColor: countdownTheme.pillBg,
                            border: `1px solid ${countdownTheme.pillBorder}`,
                            color: countdownTheme.pillText,
                            transition:
                              'background-color 1000ms linear, border-color 1000ms linear, color 1000ms linear',
                          }}
                        >
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{secondsLeft}s</span>
                        </div>
                      </div>

                      {/* Recessed Softly-Tinted Metric Tiles: DISTANCE · ETA · FARE */}
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
                        <div className="rounded-2xl border border-slate-200/80 bg-slate-100/80 px-2.5 py-1.5 text-center shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] backdrop-blur-[2px]">
                          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                            Distance
                          </p>
                          <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#0F172A]">
                            {incomingRequest.distanceKm} km
                          </p>
                        </div>

                        <div className="rounded-2xl border border-red-200/70 bg-red-50/82 px-2.5 py-1.5 text-center shadow-[inset_0_1px_2px_rgba(225,25,32,0.06)] backdrop-blur-[2px]">
                          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#991B1B]">
                            ETA
                          </p>
                          <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#E11920]">
                            {incomingRequest.etaMinutes} min
                          </p>
                        </div>

                        <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/82 px-2.5 py-1.5 text-center shadow-[inset_0_1px_2px_rgba(5,150,105,0.06)] backdrop-blur-[2px]">
                          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#065F46]">
                            Fare
                          </p>
                          <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#059669]">
                            {incomingRequest.fareLabel}
                          </p>
                        </div>
                      </div>

                      {/* Editorial Left Column on Desktop + Clean Vehicle Showcase Space on Mobile */}
                      <div className="pb-[128px] sm:max-w-[49%] sm:pb-5">
                        {/* Pickup Location & Drop-off Hospital with HomeScreen-unified route markers */}
                        <div className="mt-2.5 flex items-stretch gap-3">
                          <div className="flex flex-col items-center py-1" aria-hidden="true">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#E11920] ring-4 ring-red-500/15" />
                            <span className="my-1 w-px flex-1 border-l-2 border-dashed border-[#CBD5E1]" />
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#059669] ring-4 ring-emerald-500/15" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div>
                              <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                                Pickup Location
                              </p>
                              <h2 className="mt-0.5 text-[16px] sm:text-[17.5px] font-bold leading-snug text-[#0F172A]">
                                {incomingRequest.pickupLabel}
                              </h2>
                            </div>

                            <div>
                              <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                                Drop-off Hospital
                              </p>
                              <p className="mt-0.5 text-[13.5px] font-semibold text-[#1E293B]">
                                {incomingRequest.hospitalName}
                              </p>

                              {/* 2 Ultra-Compact Scene / Prep Chips matching HomeScreen icon pairing */}
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {incomingCardMeta.sceneTags.map((tag, tagIdx) => (
                                  <span
                                    key={tag}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] backdrop-blur-[2px]"
                                  >
                                    {tagIdx === 0 ? (
                                      <HeartPulse className="h-3 w-3 shrink-0 text-[#E11920]" aria-hidden="true" />
                                    ) : (
                                      <ShieldCheck className="h-3 w-3 shrink-0 text-[#047857]" aria-hidden="true" />
                                    )}
                                    <span>{tag}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Patient Row + Crisp Emerald-Gradient Circular Call Button */}
                        <div className="mt-2.5 flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/85 bg-white/80 px-3 py-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-[4px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#0F172A] shadow-xs">
                              <UserIcon className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-[14.5px] font-bold text-[#0F172A]">
                                {incomingRequest.patientName}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                {incomingRequest.bloodGroup &&
                                incomingRequest.bloodGroup !== 'Unknown' ? (
                                  <span className="inline-flex items-center rounded-full border border-red-200/85 bg-red-50 px-2 py-0.5 text-[10.5px] font-bold text-[#B91C1C]">
                                    Blood {incomingRequest.bloodGroup}
                                  </span>
                                ) : (
                                  <span className="text-[12px] font-medium text-[#475569]">
                                    Patient ready for pickup
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <a
                            href={sanitizeTelHref(incomingRequest.patientPhone)}
                            aria-label={`Call ${incomingRequest.patientName}`}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                            style={{
                              background:
                                'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                              boxShadow:
                                'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                            }}
                          >
                            <PhoneCall className="h-4 w-4" aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      {/* Tactile Primary Accept + Frosted Skip Pill Underneath */}
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(pendingAcceptDispatch)}
                          onClick={() => handleAcceptDispatch(incomingRequest)}
                          className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[15.5px] font-extrabold uppercase tracking-[0.06em] text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                          style={{
                            background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                            boxShadow:
                              'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 28px -8px rgba(225,25,32,0.38), 0 6px 16px -4px rgba(15,23,42,0.32)',
                          }}
                        >
                          <span>ACCEPT DISPATCH</span>
                          <ArrowRight className="h-5 w-5 text-[#E11920]" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(pendingAcceptDispatch)}
                          onClick={() => handleSkipDispatch(incomingRequest)}
                          className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-slate-200/80 bg-white/70 px-5 text-[14px] font-semibold text-[#475569] backdrop-blur-sm transition-colors hover:bg-white hover:text-[#0F172A] active:scale-[0.98] disabled:pointer-events-none cursor-pointer"
                        >
                          Skip
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                /* Online — Waiting for Requests (Double-Stepped Frosted Glass Card) */
                <section
                  aria-label="Listening for dispatch requests"
                  className="mx-auto w-full max-w-2xl rounded-[30px] p-[4px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                    border: '1px solid rgba(255,255,255,0.75)',
                    boxShadow:
                      '0 16px 38px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="rounded-[26px] bg-white/88 p-6 sm:p-8 text-center backdrop-blur-xl">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50/90 text-[#059669] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                      <HomeStyleSirenIcon className="h-7 w-7 shrink-0" />
                    </div>
                    <h2 className="mt-4 font-[family-name:var(--font-display)] text-[21px] font-bold text-[#0F172A]">
                      Listening for nearby dispatches
                    </h2>
                    <p className="mt-1.5 text-[14px] text-[#475569]">
                      Unit {unitCode} is online. New requests from patients or the dispatch grid will appear here right away.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const next = pickRandomizedStandby(lastPoolIndexRef.current);
                        lastPoolIndexRef.current = next.index;
                        setStandbyMeta(next.meta);
                        setStandbyRequest(next.dispatch);
                        setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
                      }}
                      className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-5 text-[14px] font-semibold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] cursor-pointer"
                    >
                      <span>Refresh Nearby Queue</span>
                    </button>
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* Tab 2: Today's Trips + Earnings + Switch / Sign Out */
            <div className="mx-auto w-full max-w-3xl space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-5 backdrop-blur-xl">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Trips
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#0F172A]">
                      {todayStats.count}
                    </p>
                  </div>
                </div>

                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(16,185,129,0.2) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-5 backdrop-blur-xl">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Earnings
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#059669]">
                      {todayStats.earningsLabel}
                    </p>
                  </div>
                </div>
              </div>

              <section
                aria-label="Completed trips history"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    Recent completed trips
                  </h2>
                  {completedTrips.length === 0 ? (
                    <p className="mt-3 text-[13.5px] text-[#64748B]">
                      No trips completed yet today. Go online on the Requests tab to accept a dispatch.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-200/70">
                      {completedTrips.slice(0, 8).map((trip) => (
                        <li
                          key={trip.id}
                          className="flex items-center justify-between gap-3 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                              {trip.pickupLabel}
                            </p>
                            <p className="truncate text-[12.5px] text-[#64748B]">
                              {trip.hospitalName} · {TIER_BADGE_META[trip.tier].short} ·{' '}
                              {formatClockTime(trip.completedAtMs)}
                            </p>
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-[#059669]">
                            {trip.fareLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* Easy Testing Role Switch & Sign Out */}
              <section
                aria-label="Account and portal mode"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="space-y-3 rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <div>
                    <p className="text-[14.5px] font-bold text-[#0F172A]">{driverName}</p>
                    <p className="text-[12.5px] text-[#64748B]">
                      {user.email} · Unit {unitCode}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onSwitchToUserMode}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 18px -5px rgba(15,23,42,0.28)',
                      }}
                    >
                      <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>Switch to User mode</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-4 text-[14.5px] font-bold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Frosted Glassmorphism 2-Tab Bottom Dock */}
        <div
          style={{
            backgroundColor: 'rgba(221, 228, 238, 0.68)',
            backdropFilter: 'blur(16px) saturate(160%)',
            WebkitBackdropFilter: 'blur(16px) saturate(160%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.72)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.52), 0 -10px 30px -12px rgba(15, 23, 42, 0.16)',
          }}
          className="sticky bottom-0 z-30 mt-auto shrink-0 rounded-t-[26px] px-4 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
        >
          <nav
            aria-label="Driver navigation"
            className="mx-auto grid max-w-md grid-cols-2 gap-2 rounded-[20px] border border-white/65 bg-white/40 p-1.5 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              aria-current={activeTab === 'requests' ? 'page' : undefined}
              style={
                activeTab === 'requests'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'requests'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <HomeStyleSirenIcon className="h-4 w-4 shrink-0" />
              <span>Requests</span>
              {(incomingRequest || activeTrip) && activeTab !== 'requests' && (
                <span
                  aria-label="Active request available"
                  className="h-2.5 w-2.5 rounded-full bg-[#E11920] shadow-[0_0_6px_rgba(225,25,32,0.55)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('trips')}
              aria-current={activeTab === 'trips' ? 'page' : undefined}
              style={
                activeTab === 'trips'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'trips'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <HomeStyleClockIcon className="h-4 w-4 shrink-0" />
              <span>Trips</span>
            </button>
          </nav>
        </div>
      </main>

      {pendingAcceptDispatch && (
        <AcceptDispatchTransition
          onMidpointSwap={handleAcceptMidpointSwap}
          onComplete={handleAcceptTransitionComplete}
        />
      )}
    </div>
  );
};
