import React, { useEffect, useRef, useState } from 'react';

export interface ResqLaunchSequenceProps {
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

const LOGO_W = 172.8;
const LOGO_H = 194.4;
const HANDOFF_MS = 2200;
const FADE_OUT_MS = 220;

const LAUNCH_KEYFRAMES = `
@keyframes resqLaunchRingFadeIn {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.96); }
  100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}
@keyframes resqLaunchPinOuterIn {
  0% { opacity: 0; transform: scale(0.86); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes resqLaunchDomeStroke {
  0% { opacity: 0; stroke-dashoffset: 100; }
  14% { opacity: 1; }
  74% { opacity: 1; stroke-dashoffset: 0; }
  100% { opacity: 0; stroke-dashoffset: 0; }
}
@keyframes resqLaunchDomeFillReveal {
  0% { opacity: 0; clip-path: inset(54% 0% 46% 0%); }
  16% { opacity: 1; }
  100% { opacity: 1; clip-path: inset(30% 0% 45% 0%); }
}
@keyframes resqLaunchGlintStroke {
  0% { opacity: 0; stroke-dashoffset: 100; }
  18% { opacity: 1; }
  72% { opacity: 1; stroke-dashoffset: 0; }
  100% { opacity: 0; stroke-dashoffset: 0; }
}
@keyframes resqLaunchGlintFillReveal {
  0% { opacity: 0; clip-path: inset(33% 0% 67% 0%); }
  20% { opacity: 1; }
  100% { opacity: 1; clip-path: inset(33% 0% 52% 0%); }
}
@keyframes resqLaunchExit {
  0% { opacity: 1; }
  100% { opacity: 0; }
}
.resq-ring-1 { animation: resqLaunchRingFadeIn 680ms cubic-bezier(0.22, 1, 0.36, 1) 60ms both; }
.resq-ring-2 { animation: resqLaunchRingFadeIn 720ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both; }
.resq-ring-3 { animation: resqLaunchRingFadeIn 760ms cubic-bezier(0.22, 1, 0.36, 1) 200ms both; }
.resq-logo-outer { animation: resqLaunchPinOuterIn 450ms cubic-bezier(0.22, 1, 0.36, 1) 800ms both; transform-origin: center; }
.resq-dome-stroke { animation: resqLaunchDomeStroke 520ms cubic-bezier(0.22, 1, 0.36, 1) 1150ms both; }
.resq-dome-fill { animation: resqLaunchDomeFillReveal 400ms cubic-bezier(0.22, 1, 0.36, 1) 1280ms both; }
.resq-glint-stroke { animation: resqLaunchGlintStroke 340ms cubic-bezier(0.22, 1, 0.36, 1) 1400ms both; }
.resq-glint-fill { animation: resqLaunchGlintFillReveal 280ms cubic-bezier(0.22, 1, 0.36, 1) 1470ms both; }
.resq-launch-exit { animation: resqLaunchExit ${FADE_OUT_MS}ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .resq-ring-1, .resq-ring-2, .resq-ring-3, .resq-logo-outer, .resq-dome-fill, .resq-glint-fill {
    animation: none !important; opacity: 1 !important; clip-path: none !important;
  }
  .resq-ring-1, .resq-ring-2, .resq-ring-3 { transform: translate(-50%, -50%) scale(1) !important; }
  .resq-logo-outer { transform: scale(1) !important; }
  .resq-dome-stroke, .resq-glint-stroke { animation: none !important; opacity: 0 !important; }
}
`;

export const ResqLaunchSequence: React.FC<ResqLaunchSequenceProps> = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hold = reduced ? 120 : HANDOFF_MS;

    const exitTimer = window.setTimeout(() => setExiting(true), hold);
    const doneTimer = window.setTimeout(() => doneRef.current(), hold + FADE_OUT_MS);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={exiting ? 'resq-launch-exit' : undefined}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        backgroundColor: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        pointerEvents: exiting ? 'none' : 'auto',
      }}
    >
      <style>{LAUNCH_KEYFRAMES}</style>
      <div className="resq-ring-1" style={{ position: 'absolute', left: '50%', top: '50%', width: 216, height: 216, borderRadius: '9999px', border: '1px solid rgba(0,0,0,0.04)' }} />
      <div className="resq-ring-2" style={{ position: 'absolute', left: '50%', top: '50%', width: 340, height: 340, borderRadius: '9999px', border: '1px solid rgba(0,0,0,0.04)' }} />
      <div className="resq-ring-3" style={{ position: 'absolute', left: '50%', top: '50%', width: 468, height: 468, borderRadius: '9999px', border: '1px solid rgba(0,0,0,0.035)' }} />

      <div className="resq-logo-outer" style={{ position: 'relative', width: LOGO_W, height: LOGO_H }}>
        <svg width={LOGO_W} height={LOGO_H} viewBox="0 0 128 144" style={{ position: 'absolute', inset: 0 }}>
          <path d={PIN_PATH} fill="#E11920" />
        </svg>
        <svg width={LOGO_W} height={LOGO_H} viewBox="0 0 128 144" style={{ position: 'absolute', inset: 0 }}>
          <path className="resq-dome-stroke" d={SIREN_DOME_PATH} pathLength={100} fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="100" />
        </svg>
        <div className="resq-dome-fill" style={{ position: 'absolute', inset: 0 }}>
          <svg width={LOGO_W} height={LOGO_H} viewBox="0 0 128 144"><path d={SIREN_DOME_PATH} fill="#FFFFFF" /></svg>
        </div>
        <svg width={LOGO_W} height={LOGO_H} viewBox="0 0 128 144" style={{ position: 'absolute', inset: 0 }}>
          <path className="resq-glint-stroke" d={SIREN_GLINT_PATH} pathLength={100} fill="none" stroke="#E11920" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="100" />
        </svg>
        <div className="resq-glint-fill" style={{ position: 'absolute', inset: 0 }}>
          <svg width={LOGO_W} height={LOGO_H} viewBox="0 0 128 144"><path d={SIREN_GLINT_PATH} fill="#E11920" /></svg>
        </div>
      </div>
    </div>
  );
};

export default ResqLaunchSequence;
