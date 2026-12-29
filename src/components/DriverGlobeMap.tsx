import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
} from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { Crosshair, Globe2, ZoomIn, ZoomOut } from 'lucide-react';
import type { AmbulanceTierId } from '../types/dispatch';

export interface GlobeDispatchMarker {
  id: string;
  lat: number;
  lng: number;
  tier: AmbulanceTierId;
  fareLabel: string;
  etaMinutes: number;
  title: string;
  isLive?: boolean;
}

interface DriverGlobeMapProps {
  unitCode: string;
  unitLocation: { lat: number; lng: number };
  requests: GlobeDispatchMarker[];
  selectedRequestId: string | null;
  onSelectRequest: (id: string) => void;
  isOnline: boolean;
}

const TIER_SHORT_LABEL: Record<AmbulanceTierId, string> = {
  bls: 'BLS',
  als: 'Cardiac ALS',
  icu: 'ICU',
};

const REFERENCE_CITIES: ReadonlyArray<{
  name: string;
  lng: number;
  lat: number;
  priority?: boolean;
}> = [
  { name: 'Pune', lng: 73.8567, lat: 18.5204, priority: true },
  { name: 'Mumbai', lng: 72.8777, lat: 19.076, priority: true },
  { name: 'Bengaluru', lng: 77.5946, lat: 12.9716 },
  { name: 'Delhi', lng: 77.209, lat: 28.6139 },
  { name: 'Hyderabad', lng: 78.4867, lat: 17.385 },
  { name: 'Dubai', lng: 55.2708, lat: 25.2048 },
  { name: 'Singapore', lng: 103.8198, lat: 1.3521 },
  { name: 'London', lng: -0.1276, lat: 51.5072 },
  { name: 'Tokyo', lng: 139.6503, lat: 35.6762 },
];

// Deterministic radial offsets so nearby Indian corridor pills stay legible and never stack
const PILL_SLOT_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: 14, dy: -36 },
  { dx: -138, dy: 16 },
  { dx: 16, dy: 18 },
  { dx: -146, dy: -34 },
];

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let delta = ((toDeg - fromDeg + 180) % 360) - 180;
  if (delta < -180) delta += 360;
  return delta;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export const DriverGlobeMap: React.FC<DriverGlobeMapProps> = ({
  unitCode,
  unitLocation,
  requests,
  selectedRequestId,
  onSelectRequest,
  isOnline,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const unitPillRef = useRef<HTMLButtonElement | null>(null);
  const requestPillRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [zoomFactor, setZoomFactor] = useState<number>(1.38);
  const [isDraggingUI, setIsDraggingUI] = useState(false);

  const propsRef = useRef({
    unitCode,
    unitLocation,
    requests,
    selectedRequestId,
    isOnline,
    zoomFactor,
  });
  propsRef.current = {
    unitCode,
    unitLocation,
    requests,
    selectedRequestId,
    isOnline,
    zoomFactor,
  };

  const sizeRef = useRef({ width: 520, height: 340 });
  const hoverPauseRef = useRef(false);

  const animRef = useRef<{
    rotation: [number, number, number];
    velocity: [number, number];
    scaleCurrent: number;
    isDragging: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
    dragDist: number;
    tween: {
      startRot: [number, number, number];
      targetRot: [number, number, number];
      startTime: number;
      duration: number;
    } | null;
  }>({
    rotation: [-unitLocation.lng, -unitLocation.lat, 0],
    velocity: [0, 0],
    scaleCurrent: 1.38,
    isDragging: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    dragDist: 0,
    tween: null,
  });

  // Precompute vector world landmasses and country borders once
  const worldData = useMemo(() => {
    const topology = countriesAtlas as unknown as Parameters<typeof feature>[0] & {
      objects: {
        countries: Parameters<typeof feature>[1] & Parameters<typeof mesh>[1];
      };
    };
    const countries = feature(topology, topology.objects.countries);
    const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b);
    const graticule = geoGraticule10();
    return { countries, borders, graticule };
  }, []);

  const rotateToTarget = useCallback((lat: number, lng: number, nextZoom?: number) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const clampedLat = Math.max(-68, Math.min(68, lat));
    const targetRot: [number, number, number] = [-lng, -clampedLat, 0];

    if (typeof nextZoom === 'number') {
      setZoomFactor(nextZoom);
    }

    animRef.current.velocity = [0, 0];

    if (prefersReducedMotion) {
      animRef.current.rotation = targetRot;
      animRef.current.tween = null;
      return;
    }

    animRef.current.tween = {
      startRot: [...animRef.current.rotation] as [number, number, number],
      targetRot,
      startTime: performance.now(),
      duration: 640,
    };
  }, []);

  // Track container dimensions smoothly with ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        sizeRef.current = { width: rect.width, height: rect.height };
      }
    };
    syncSize();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  // Smoothly focus when selectedRequestId changes externally
  const prevSelectedIdRef = useRef<string | null>(selectedRequestId);
  useEffect(() => {
    if (!selectedRequestId || selectedRequestId === prevSelectedIdRef.current) return;
    prevSelectedIdRef.current = selectedRequestId;
    const match = requests.find((r) => r.id === selectedRequestId);
    if (match) {
      rotateToTarget(match.lat, match.lng);
    }
  }, [requests, rotateToTarget, selectedRequestId]);

  // Main 60fps Canvas Render & DOM Pin Sync Loop
  useEffect(() => {
    let rafId = 0;
    const reducedMotionQuery =
      typeof window !== 'undefined'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPixelW = Math.max(1, Math.round(width * dpr));
      const targetPixelH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const prefersReduced = reducedMotionQuery?.matches ?? false;
      const anim = animRef.current;
      const currentProps = propsRef.current;

      // Smooth zoom interpolation
      if (prefersReduced) {
        anim.scaleCurrent = currentProps.zoomFactor;
      } else {
        anim.scaleCurrent += (currentProps.zoomFactor - anim.scaleCurrent) * 0.14;
      }

      // Update rotation: tween -> inertia -> idle gentle spin
      if (anim.tween) {
        const elapsed = now - anim.tween.startTime;
        const progress = Math.min(1, elapsed / anim.tween.duration);
        const eased = easeOutCubic(progress);
        const dLng = shortestAngleDelta(anim.tween.startRot[0], anim.tween.targetRot[0]);
        const dLat = anim.tween.targetRot[1] - anim.tween.startRot[1];
        anim.rotation = [
          anim.tween.startRot[0] + dLng * eased,
          anim.tween.startRot[1] + dLat * eased,
          0,
        ];
        if (progress >= 1) {
          anim.tween = null;
        }
      } else if (!anim.isDragging) {
        const speedSq = anim.velocity[0] * anim.velocity[0] + anim.velocity[1] * anim.velocity[1];
        if (speedSq > 0.0004) {
          anim.rotation = [
            anim.rotation[0] + anim.velocity[0],
            Math.max(-68, Math.min(68, anim.rotation[1] + anim.velocity[1])),
            0,
          ];
          anim.velocity[0] *= 0.93;
          anim.velocity[1] *= 0.93;
        } else if (!prefersReduced && !hoverPauseRef.current) {
          // Gentle studio auto-orbit when idle
          anim.rotation = [anim.rotation[0] + 0.032, anim.rotation[1], 0];
        }
      }

      const cx = width * 0.5;
      const cy = height * 0.52;
      const baseRadius = Math.min(width * 0.44, height * 0.45);
      const radius = baseRadius * anim.scaleCurrent;

      const projection = geoOrthographic()
        .translate([cx, cy])
        .scale(radius)
        .clipAngle(90)
        .rotate(anim.rotation);

      const path = geoPath(projection, ctx);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Pure white outer studio background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // 2. Delicate glowing atmospheric rim halo around the sphere
      const haloGrad = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.88,
        cx,
        cy,
        radius * 1.18
      );
      haloGrad.addColorStop(0, 'rgba(203, 234, 242, 0.52)');
      haloGrad.addColorStop(0.55, 'rgba(226, 244, 248, 0.24)');
      haloGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // 3. Soft icy-blue / cyan ocean sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const oceanGrad = ctx.createRadialGradient(
        cx - radius * 0.3,
        cy - radius * 0.32,
        radius * 0.08,
        cx,
        cy,
        radius * 1.05
      );
      oceanGrad.addColorStop(0, '#EDF9FC');
      oceanGrad.addColorStop(0.45, '#E2F4F8');
      oceanGrad.addColorStop(1, '#CBEAF2');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(cx - radius - 2, cy - radius - 2, radius * 2 + 4, radius * 2 + 4);

      // Subtle latitude/longitude graticule
      ctx.beginPath();
      path(worldData.graticule);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.10)';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Pale off-white/slate landmasses (#F8FAFC)
      ctx.beginPath();
      path(worldData.countries);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // Crisp ultra-subtle country borders
      ctx.beginPath();
      path(worldData.borders);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      // Subtle 3D specular dome sheen & limb crispness inside sphere
      const domeGrad = ctx.createRadialGradient(
        cx - radius * 0.36,
        cy - radius * 0.38,
        radius * 0.02,
        cx - radius * 0.15,
        cy - radius * 0.18,
        radius * 0.95
      );
      domeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      domeGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
      domeGrad.addColorStop(1, 'rgba(14, 116, 144, 0.08)');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 4. Minimal crisp city labels on visible hemisphere
      const centerGeo: [number, number] = [-anim.rotation[0], -anim.rotation[1]];
      ctx.font = '600 10px Inter, system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (const city of REFERENCE_CITIES) {
        const dist = geoDistance(centerGeo, [city.lng, city.lat]);
        if (dist > Math.PI / 2 - 0.18) continue;
        const pt = projection([city.lng, city.lat]);
        if (!pt) continue;

        const fade = Math.min(1, (Math.PI / 2 - 0.18 - dist) / 0.25);
        ctx.save();
        ctx.globalAlpha = fade * (city.priority ? 0.72 : 0.5);
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], city.priority ? 2.1 : 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.strokeText(city.name, pt[0] + 5, pt[1]);
        ctx.fillText(city.name, pt[0] + 5, pt[1]);
        ctx.restore();
      }

      // 5. Geodesic corridor arc between ALS-04 and selected incoming request
      const selectedReq =
        currentProps.requests.find((r) => r.id === currentProps.selectedRequestId) ??
        currentProps.requests[0] ??
        null;

      if (selectedReq) {
        const interp = geoInterpolate(
          [currentProps.unitLocation.lng, currentProps.unitLocation.lat],
          [selectedReq.lng, selectedReq.lat]
        );
        const arcCoords: [number, number][] = [];
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          arcCoords.push(interp(i / steps));
        }

        ctx.save();
        ctx.beginPath();
        let started = false;
        for (const coord of arcCoords) {
          if (geoDistance(centerGeo, coord) > Math.PI / 2 - 0.02) {
            started = false;
            continue;
          }
          const pt = projection(coord);
          if (!pt) continue;
          if (!started) {
            ctx.moveTo(pt[0], pt[1]);
            started = true;
          } else {
            ctx.lineTo(pt[0], pt[1]);
          }
        }
        ctx.strokeStyle = 'rgba(225, 25, 32, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();

        if (!prefersReduced) {
          const pulseT = (now % 2200) / 2200;
          const pulseCoord = interp(pulseT);
          if (geoDistance(centerGeo, pulseCoord) < Math.PI / 2 - 0.03) {
            const pulsePt = projection(pulseCoord);
            if (pulsePt) {
              ctx.setLineDash([]);
              ctx.fillStyle = '#E11920';
              ctx.beginPath();
              ctx.arc(pulsePt[0], pulsePt[1], 3.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      // 6. Pulsing concentric radar pins on canvas for ALS-04 & requests (clipped inside sphere)
      const pulsePhase = prefersReduced ? 0.35 : (now % 2400) / 2400;

      // Unit ALS-04 concentric radar pin
      const unitDist = geoDistance(centerGeo, [
        currentProps.unitLocation.lng,
        currentProps.unitLocation.lat,
      ]);
      const unitVisible = unitDist < Math.PI / 2 - 0.04;
      const unitPt = unitVisible
        ? projection([currentProps.unitLocation.lng, currentProps.unitLocation.lat])
        : null;

      if (unitPt && unitVisible) {
        const horizonAlpha = Math.min(1, (Math.PI / 2 - 0.04 - unitDist) / 0.16);
        const unitColor = currentProps.isOnline ? '5, 150, 105' : '100, 116, 139';
        ctx.save();
        ctx.globalAlpha = horizonAlpha;
        if (!prefersReduced && currentProps.isOnline) {
          const ringR = 8 + pulsePhase * 22;
          ctx.beginPath();
          ctx.arc(unitPt[0], unitPt[1], ringR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${unitColor}, ${(1 - pulsePhase) * 0.6})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(unitPt[0], unitPt[1], 11, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${unitColor}, 0.18)`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(unitPt[0], unitPt[1], 5.5, 0, Math.PI * 2);
        ctx.fillStyle = currentProps.isOnline ? '#059669' : '#64748B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Track placed pill rectangles to prevent overlapping labels at any zoom
      const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

      // Sync ALS-04 DOM pill transform
      if (unitPillRef.current) {
        if (unitPt && unitVisible) {
          const horizonAlpha = Math.min(1, (Math.PI / 2 - 0.04 - unitDist) / 0.16);
          const ux = Math.max(10, Math.min(width - 96, unitPt[0] - 88));
          const uy = Math.max(46, Math.min(height - 42, unitPt[1] + 12));
          unitPillRef.current.style.transform = `translate3d(${ux}px, ${uy}px, 0)`;
          unitPillRef.current.style.opacity = String(horizonAlpha);
          unitPillRef.current.style.pointerEvents = horizonAlpha > 0.25 ? 'auto' : 'none';
          placedBoxes.push({ x: ux, y: uy, w: 86, h: 36 });
        } else {
          unitPillRef.current.style.opacity = '0';
          unitPillRef.current.style.pointerEvents = 'none';
        }
      }

      // Request concentric signal-red pins + floating pill sync with screen-space separation
      currentProps.requests.forEach((req, idx) => {
        const reqDist = geoDistance(centerGeo, [req.lng, req.lat]);
        const isVisible = reqDist < Math.PI / 2 - 0.04;
        const pt = isVisible ? projection([req.lng, req.lat]) : null;
        const isSelected = req.id === currentProps.selectedRequestId;
        const horizonAlpha = isVisible
          ? Math.min(1, (Math.PI / 2 - 0.04 - reqDist) / 0.16)
          : 0;

        if (pt && isVisible) {
          ctx.save();
          ctx.globalAlpha = horizonAlpha;

          if (!prefersReduced) {
            const p = ((now + idx * 650) % 2200) / 2200;
            const ringR = 7 + p * (isSelected ? 26 : 19);
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], ringR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(225, 25, 32, ${(1 - p) * (isSelected ? 0.72 : 0.48)})`;
            ctx.lineWidth = isSelected ? 1.8 : 1.3;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(pt[0], pt[1], isSelected ? 12 : 9, 0, Math.PI * 2);
          ctx.fillStyle = isSelected
            ? 'rgba(225, 25, 32, 0.22)'
            : 'rgba(225, 25, 32, 0.14)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(pt[0], pt[1], isSelected ? 6 : 4.8, 0, Math.PI * 2);
          ctx.fillStyle = '#E11920';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        const pillEl = requestPillRefs.current[req.id];
        if (pillEl) {
          if (pt && isVisible) {
            const pillW = 166;
            const pillH = 38;
            const baseOffset = PILL_SLOT_OFFSETS[idx % PILL_SLOT_OFFSETS.length];
            let clampedX = Math.max(10, Math.min(width - pillW - 10, pt[0] + baseOffset.dx));
            let clampedY = Math.max(48, Math.min(height - pillH - 12, pt[1] + baseOffset.dy));

            for (let pass = 0; pass < 3; pass++) {
              const hit = placedBoxes.find(
                (b) =>
                  clampedX < b.x + b.w + 6 &&
                  clampedX + pillW + 6 > b.x &&
                  clampedY < b.y + b.h + 6 &&
                  clampedY + pillH + 6 > b.y
              );
              if (!hit) break;
              const altUp = hit.y - pillH - 8;
              const altDown = hit.y + hit.h + 8;
              if (altUp >= 48) {
                clampedY = altUp;
              } else if (altDown <= height - pillH - 12) {
                clampedY = altDown;
              } else {
                clampedX = Math.max(10, Math.min(width - pillW - 10, clampedX + 44));
              }
            }

            placedBoxes.push({ x: clampedX, y: clampedY, w: pillW, h: pillH });
            pillEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
            pillEl.style.opacity = String(horizonAlpha);
            pillEl.style.pointerEvents = horizonAlpha > 0.25 ? 'auto' : 'none';
          } else {
            pillEl.style.opacity = '0';
            pillEl.style.pointerEvents = 'none';
          }
        }
      });

      ctx.restore(); // end sphere clip

      // Crisp outer sphere edge highlight
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [worldData]);

  // Pointer/touch drag rotation with gentle inertia
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const anim = animRef.current;
    anim.isDragging = true;
    anim.pointerId = e.pointerId;
    anim.lastX = e.clientX;
    anim.lastY = e.clientY;
    anim.dragDist = 0;
    anim.velocity = [0, 0];
    anim.tween = null;
    setIsDraggingUI(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture failures
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const anim = animRef.current;
    if (!anim.isDragging || anim.pointerId !== e.pointerId) return;

    const dx = e.clientX - anim.lastX;
    const dy = e.clientY - anim.lastY;
    anim.lastX = e.clientX;
    anim.lastY = e.clientY;
    anim.dragDist += Math.hypot(dx, dy);

    const sensitivity = 0.26 / Math.max(1, propsRef.current.zoomFactor * 0.78);
    const dLng = dx * sensitivity;
    const dLat = -dy * sensitivity;

    anim.rotation = [
      anim.rotation[0] + dLng,
      Math.max(-68, Math.min(68, anim.rotation[1] + dLat)),
      0,
    ];
    anim.velocity = [dLng * 0.68, dLat * 0.68];
  };

  const endPointerDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const anim = animRef.current;
    if (!anim.isDragging || anim.pointerId !== e.pointerId) return;
    anim.isDragging = false;
    anim.pointerId = null;
    setIsDraggingUI(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  return (
    <div
      className="relative w-full rounded-[30px] p-[4px]"
      style={{
        background:
          'linear-gradient(145deg, rgba(255,255,255,0.88) 0%, rgba(148,163,184,0.24) 55%, rgba(255,255,255,0.78) 100%)',
        border: '1px solid rgba(255,255,255,0.86)',
        boxShadow:
          '0 18px 42px -14px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.92)',
      }}
    >
      <div
        ref={containerRef}
        onMouseEnter={() => {
          hoverPauseRef.current = true;
        }}
        onMouseLeave={() => {
          hoverPauseRef.current = false;
        }}
        className="relative h-[290px] sm:h-[330px] lg:h-[360px] w-full overflow-hidden rounded-[26px] bg-white select-none"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerDrag}
          onPointerCancel={endPointerDrag}
          aria-label="Interactive 3D emergency dispatch globe radar"
          className={`block h-full w-full touch-none ${
            isDraggingUI ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />

        {/* Top-left Radar Studio Tag */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-[#0F172A] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.12)] backdrop-blur-md">
            <Globe2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>3D Dispatch Radar</span>
          </span>
        </div>

        {/* Top-right Zoom & Recenter Controls */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomFactor((z) => Math.max(0.95, Number((z - 0.25).toFixed(2))))}
            aria-label="Zoom out globe"
            title="Zoom out"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-white/88 text-[#334155] shadow-[0_4px_12px_-4px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all hover:bg-white hover:text-[#0F172A] active:scale-95 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setZoomFactor((z) => Math.min(2.15, Number((z + 0.25).toFixed(2))))}
            aria-label="Zoom in globe"
            title="Zoom in"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-white/88 text-[#334155] shadow-[0_4px_12px_-4px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all hover:bg-white hover:text-[#0F172A] active:scale-95 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => rotateToTarget(unitLocation.lat, unitLocation.lng, 1.38)}
            aria-label={`Center globe on ${unitCode}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 text-[11.5px] font-bold text-[#0F172A] shadow-[0_4px_12px_-4px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all hover:bg-white active:scale-95 cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span className="hidden sm:inline">{unitCode}</span>
          </button>
        </div>

        {/* Bottom-left subtle drag hint */}
        <div className="pointer-events-none absolute bottom-2.5 left-3.5 z-10">
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#64748B] backdrop-blur-sm">
            Drag to orbit · Tap a pin
          </span>
        </div>

        {/* Anchored Floating Glassmorphic Pill: Your Unit (ALS-04) */}
        <button
          ref={unitPillRef}
          type="button"
          onClick={() => rotateToTarget(unitLocation.lat, unitLocation.lng)}
          aria-label={`Unit ${unitCode} current location`}
          style={{
            transform: 'translate3d(-999px, -999px, 0)',
            opacity: 0,
            boxShadow:
              '0 8px 20px -6px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.24)',
          }}
          className="absolute top-0 left-0 z-20 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/60 bg-[#0B0F17]/90 px-3 py-1 text-[11.5px] font-bold tracking-wide text-white backdrop-blur-md transition-shadow hover:bg-[#0B0F17] active:scale-95 cursor-pointer whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              isOnline ? 'bg-[#10B981] shadow-[0_0_6px_#10B981]' : 'bg-slate-400'
            }`}
          />
          <span className="tabular-nums">{unitCode}</span>
        </button>

        {/* Anchored Floating Glassmorphic Pills: Incoming / Active Requests */}
        {requests.map((req) => {
          const isSelected = req.id === selectedRequestId;
          return (
            <button
              key={req.id}
              ref={(el) => {
                requestPillRefs.current[req.id] = el;
              }}
              type="button"
              onClick={() => {
                onSelectRequest(req.id);
                rotateToTarget(req.lat, req.lng);
              }}
              aria-pressed={isSelected}
              style={{
                transform: 'translate3d(-999px, -999px, 0)',
                opacity: 0,
                boxShadow: isSelected
                  ? '0 10px 24px -6px rgba(225,25,32,0.34), 0 0 0 2px rgba(225,25,32,0.28), inset 0 1px 0 rgba(255,255,255,0.9)'
                  : '0 8px 18px -6px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.9)',
              }}
              className={`absolute top-0 left-0 z-20 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-bold backdrop-blur-md transition-colors active:scale-95 cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'border-[#E11920]/60 bg-white/95 text-[#0F172A]'
                  : 'border-slate-200/90 bg-white/88 text-[#334155] hover:bg-white'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-[#E11920]"
              />
              <span>{TIER_SHORT_LABEL[req.tier]}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums text-[#059669]">{req.fareLabel}</span>
              <span className="tabular-nums text-[#E11920]">{req.etaMinutes}m</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
