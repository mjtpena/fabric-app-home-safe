import { useMemo } from 'react';
import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import type { NightPlan, Request, Trip, Zone } from '../model';
import { DISPATCH_CONFIG } from '../domain/config';
import {
  allocateVouchers,
  computeZoneTravelMinutes,
  evaluateSafeArrivals,
  type SafeArrivalStatus,
} from '../domain/rules';

export type CompassLens = 'waiting' | 'load' | 'voucher' | 'arrival' | 'time';

interface DispatchCompassProps {
  plan: NightPlan;
  zones: Zone[];
  requests: Request[];
  trips: Trip[];
  lens: CompassLens;
  roleView: 'dispatcher' | 'rider';
  riderSub: string;
  focusId: string | null;
  onFocus: (id: string | null) => void;
  now: Date;
}

const LINE_ANGLES: Record<string, number> = {
  North: -90,
  East: 15,
  South: 145,
};

const CX = 400;
const CY = 350;
const MAX_R = 270;

function polar(angleDeg: number, r: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + Math.cos(rad) * r, y: CY + Math.sin(rad) * r };
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function DispatchCompass({
  plan,
  zones,
  requests,
  trips,
  lens,
  roleView,
  riderSub,
  focusId,
  onFocus,
  now,
}: DispatchCompassProps) {
  const reducedMotion = useReducedMotion();
  const colors = useThemeColors();

  const travelMap = useMemo(() => computeZoneTravelMinutes(zones), [zones]);
  const arrivals = useMemo(
    () => evaluateSafeArrivals(requests, trips, zones, now),
    [requests, trips, zones, now],
  );
  const arrivalByReq = useMemo(
    () => new Map<string, SafeArrivalStatus>(arrivals.map((a) => [a.requestId, a])),
    [arrivals],
  );
  const voucherAlloc = useMemo(
    () => allocateVouchers(requests, zones, plan),
    [requests, zones, plan],
  );

  const visibleRequests = useMemo(() => {
    if (roleView === 'rider') {
      return requests.filter((r) => r.riderSub === riderSub && r.status !== 'cancelled');
    }
    return requests.filter((r) => r.status !== 'cancelled');
  }, [requests, roleView, riderSub]);

  const myTripId = useMemo(() => {
    if (roleView !== 'rider') return null;
    return visibleRequests.find((r) => r.tripId)?.tripId ?? null;
  }, [roleView, visibleRequests]);

  const visibleTrips = useMemo(() => {
    if (roleView === 'rider') {
      return myTripId ? trips.filter((t) => t.id === myTripId) : [];
    }
    return trips;
  }, [trips, roleView, myTripId]);

  const zonesByLine = useMemo(() => {
    const map = new Map<string, Zone[]>();
    for (const z of zones) {
      if (!z.line || z.line === 'None') continue;
      const arr = map.get(z.line) ?? [];
      arr.push(z);
      map.set(z.line, arr);
    }
    for (const [, arr] of map) arr.sort((a, b) => a.stopOrder - b.stopOrder);
    return map;
  }, [zones]);

  // Subtle compass tick marks every 15 degrees
  const ticks = useMemo(() => {
    return Array.from({ length: 24 }, (_, i) => {
      const deg = i * 15;
      const major = deg % 90 === 0;
      const p1 = polar(deg, MAX_R + (major ? 4 : 8));
      const p2 = polar(deg, MAX_R + (major ? 16 : 13));
      return { deg, major, p1, p2 };
    });
  }, []);

  const accent = colors.accent[9] || 'var(--accent-9)';
  const accentSoft = colors.accent[7] || 'var(--accent-7)';
  const warn = colors.warn || 'var(--warn-solid)';
  const ok = colors.ok || 'var(--ok-solid)';
  const fg = colors.text || 'var(--text)';
  const muted = colors.muted || 'var(--muted)';
  const border = colors.line || 'var(--line)';
  const surface = colors.surface || 'var(--surface)';

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      data-testid="dispatch-compass"
    >
      <svg
        viewBox="0 0 800 700"
        className="h-full max-h-[700px] w-full max-w-[820px]"
        role="img"
        aria-label="Home Safe dispatch compass showing shuttle lines, travel-time rings, departures, and safe-arrival status"
      >
        <defs>
          <radialGradient id="compass-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
            <stop offset="45%" stopColor={accent} stopOpacity="0.06" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <filter id="lantern-blur" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ambient lantern glow from venue doorway */}
        <circle cx={CX} cy={CY} r={MAX_R + 30} fill="url(#compass-glow)" />

        {/* Concentric 15 / 30 / 45 min travel-time rings */}
        {DISPATCH_CONFIG.COMPASS_RINGS_MIN.map((min) => {
          const r = (min / DISPATCH_CONFIG.MAX_RIDE_MIN) * MAX_R;
          return (
            <g key={min}>
              <circle
                cx={CX}
                cy={CY}
                r={r}
                fill="none"
                stroke={border}
                strokeWidth={min === 45 ? 1.5 : 1}
                strokeDasharray={min === 45 ? undefined : '4 5'}
                opacity={0.75}
              />
              <text
                x={CX + r * Math.cos((-45 * Math.PI) / 180) + 6}
                y={CY + r * Math.sin((-45 * Math.PI) / 180) - 4}
                fill={muted}
                fontSize="11"
                fontFamily="var(--font-mono, monospace)"
              >
                {min}m
              </text>
            </g>
          );
        })}

        {/* Compass rose ticks & cardinal labels */}
        {ticks.map((t) => (
          <line
            key={t.deg}
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            stroke={t.major ? muted : border}
            strokeWidth={t.major ? 1.5 : 1}
          />
        ))}
        {[
          { label: 'N', deg: -90 },
          { label: 'E', deg: 0 },
          { label: 'S', deg: 90 },
          { label: 'W', deg: 180 },
        ].map((c) => {
          const pos = polar(c.deg, MAX_R + 28);
          return (
            <text
              key={c.label}
              x={pos.x}
              y={pos.y + 4}
              textAnchor="middle"
              fill={muted}
              fontSize="11"
              fontWeight="600"
              fontFamily="var(--font-mono, monospace)"
            >
              {c.label}
            </text>
          );
        })}

        {/* Taxi voucher amber arcs branching into the West quadrant */}
        {roleView === 'dispatcher' &&
          [...voucherAlloc.allocated, ...voucherAlloc.waitlisted].map((req, idx) => {
            const isWaitlisted = voucherAlloc.waitlisted.some((w) => w.id === req.id);
            const deg = -168 + idx * 9;
            const r = isWaitlisted ? 145 : 185;
            const end = polar(deg, r);
            const ctrl = polar(deg - 8, r * 0.55);
            const focused = focusId === req.id;
            const dim = lens !== 'voucher' && lens !== 'waiting' && lens !== 'arrival' && !focused;
            return (
              <g
                key={req.id}
                onClick={() => onFocus(focused ? null : req.id)}
                className="cursor-pointer"
                opacity={dim ? 0.25 : 0.95}
              >
                <path
                  d={`M ${CX} ${CY} Q ${ctrl.x} ${ctrl.y} ${end.x} ${end.y}`}
                  fill="none"
                  stroke={warn}
                  strokeWidth={focused ? 3 : isWaitlisted ? 1.5 : 2}
                  strokeDasharray={isWaitlisted ? '4 4' : undefined}
                />
                <circle
                  cx={end.x}
                  cy={end.y}
                  r={focused ? 6 : 4}
                  fill={isWaitlisted ? surface : warn}
                  stroke={warn}
                  strokeWidth={1.5}
                />
                {(lens === 'voucher' || focused) && (
                  <text
                    x={end.x - 8}
                    y={end.y + 3}
                    textAnchor="end"
                    fill={fg}
                    fontSize="10"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {req.riderName.split(' ')[0]} {isWaitlisted ? '(wait)' : `$${plan.voucherCap}`}
                  </text>
                )}
              </g>
            );
          })}

        {/* Shuttle lantern spokes */}
        {Array.from(zonesByLine.entries()).map(([line, lineZones]) => {
          const deg = LINE_ANGLES[line] ?? -90;
          const maxMin = Math.max(...lineZones.map((z) => travelMap[z.id] ?? 15));
          const endR = (Math.min(maxMin, DISPATCH_CONFIG.MAX_RIDE_MIN) / DISPATCH_CONFIG.MAX_RIDE_MIN) * MAX_R;
          const end = polar(deg, endR);
          const labelPos = polar(deg, endR + 24);
          const dimSpoke = lens === 'voucher';

          return (
            <g key={line} opacity={dimSpoke ? 0.3 : 1}>
              <line
                x1={CX}
                y1={CY}
                x2={end.x}
                y2={end.y}
                stroke={accent}
                strokeWidth={3.5}
                strokeLinecap="round"
                opacity={0.75}
                filter="url(#lantern-blur)"
              />
              <line
                x1={CX}
                y1={CY}
                x2={end.x}
                y2={end.y}
                stroke={accent}
                strokeWidth={1.75}
                strokeLinecap="round"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 4}
                textAnchor="middle"
                fill={accent}
                fontSize="12"
                fontWeight="700"
                letterSpacing="0.08em"
              >
                {line.toUpperCase()}
              </text>
            </g>
          );
        })}

        {/* Zones at travel-time ring intersections + clustered rider dots */}
        {zones.map((zone) => {
          const deg = LINE_ANGLES[zone.line];
          if (deg === undefined) return null;
          const min = travelMap[zone.id] ?? 15;
          const r = (Math.min(min, DISPATCH_CONFIG.MAX_RIDE_MIN) / DISPATCH_CONFIG.MAX_RIDE_MIN) * MAX_R;
          const pos = polar(deg, r);

          const zoneReqs = visibleRequests.filter((req) => req.zoneId === zone.id);
          const overdueCount = zoneReqs.filter((req) => arrivalByReq.get(req.id)?.state === 'overdue').length;
          const homeCount = zoneReqs.filter((req) => arrivalByReq.get(req.id)?.state === 'home').length;
          const focused = focusId === zone.id || zoneReqs.some((r) => r.id === focusId);

          // Offset label perpendicular to spoke
          const perpDeg = deg + 90;
          const labelOff = polar(perpDeg, 16);
          const lx = pos.x + (labelOff.x - CX);
          const ly = pos.y + (labelOff.y - CY);

          return (
            <g
              key={zone.id}
              onClick={() => onFocus(focused ? null : zone.id)}
              className="cursor-pointer"
              data-testid={`compass-zone-${zone.id}`}
            >
              {/* Overdue amber pulse ring */}
              {overdueCount > 0 && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={16}
                  fill={warn}
                  opacity={0.22}
                  className={reducedMotion ? undefined : 'animate-pulse'}
                  data-testid="overdue-station-pulse"
                />
              )}

              {/* Station node */}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={focused ? 8 : 6}
                fill={overdueCount > 0 ? warn : surface}
                stroke={overdueCount > 0 ? warn : accent}
                strokeWidth={focused ? 2.5 : 2}
              />

              {/* Rider dots clustered around the stop */}
              {zoneReqs.slice(0, 8).map((req, idx) => {
                const st = arrivalByReq.get(req.id)?.state ?? 'waiting';
                const dotAngle = deg - 90 + (idx - (Math.min(zoneReqs.length, 8) - 1) / 2) * 18;
                const dotPos = polar(dotAngle, 15);
                const dx = pos.x + (dotPos.x - CX);
                const dy = pos.y + (dotPos.y - CY);
                const dotFill =
                  st === 'overdue'
                    ? warn
                    : st === 'home'
                      ? ok
                      : req.riderSub === riderSub
                        ? accent
                        : accentSoft;
                return (
                  <circle
                    key={req.id}
                    cx={dx}
                    cy={dy}
                    r={req.riderSub === riderSub ? 4.5 : 3}
                    fill={dotFill}
                    stroke={surface}
                    strokeWidth={0.8}
                  />
                );
              })}

              {/* Zone label */}
              <text
                x={lx}
                y={ly}
                textAnchor={deg === 15 ? 'start' : deg === 145 ? 'end' : 'start'}
                fill={overdueCount > 0 ? warn : fg}
                fontSize="11"
                fontWeight={focused || overdueCount > 0 ? '600' : '500'}
              >
                {zone.name}
              </text>
              <text
                x={lx}
                y={ly + 12}
                textAnchor={deg === 15 ? 'start' : deg === 145 ? 'end' : 'start'}
                fill={muted}
                fontSize="9.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {lens === 'arrival'
                  ? `${homeCount}/${zoneReqs.length} home${overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}`
                  : `${min}m · ${zoneReqs.length} riders`}
              </text>
            </g>
          );
        })}

        {/* Shuttle departure capsules gliding along spokes */}
        {visibleTrips.map((trip, idx) => {
          const deg = LINE_ANGLES[trip.line] ?? -90;
          const riders = requests.filter((r) => r.tripId === trip.id && r.status !== 'cancelled');
          const loadPct = Math.round((riders.length / plan.seatsPerShuttle) * 100);
          const elapsedMin = Math.max(0, (now.getTime() - new Date(trip.departsAt).getTime()) / 60_000);
          const progressMin =
            trip.status === 'rolling'
              ? Math.min(elapsedMin, 36)
              : trip.status === 'done'
                ? 42
                : 4 + (idx % 3) * 4;
          const r = (progressMin / DISPATCH_CONFIG.MAX_RIDE_MIN) * MAX_R;
          const pos = polar(deg, r);
          const focused = focusId === trip.id;
          const highLoad = loadPct >= DISPATCH_CONFIG.HIGH_LOAD_RATIO * 100;

          return (
            <g
              key={trip.id}
              transform={`translate(${pos.x}, ${pos.y}) rotate(${deg})`}
              onClick={() => onFocus(focused ? null : trip.id)}
              className="cursor-pointer"
              data-testid={`compass-trip-${trip.id}`}
            >
              <rect
                x={-14}
                y={-6}
                width={28}
                height={12}
                rx={6}
                fill={trip.status === 'rolling' ? accent : surface}
                stroke={highLoad && lens === 'load' ? warn : accent}
                strokeWidth={focused ? 2.5 : 1.5}
              />
              {/* Segmented seat bars inside capsule */}
              {Array.from({ length: 4 }, (_, s) => {
                const filled = (s + 1) * 2 <= riders.length;
                return (
                  <rect
                    key={s}
                    x={-9 + s * 5}
                    y={-2.5}
                    width={3.5}
                    height={5}
                    rx={1}
                    fill={
                      filled
                        ? trip.status === 'rolling'
                          ? surface
                          : accent
                        : border
                    }
                  />
                );
              })}
              {(lens === 'load' || lens === 'time' || focused) && (
                <text
                  x={0}
                  y={-10}
                  transform={`rotate(${-deg})`}
                  textAnchor="middle"
                  fill={highLoad && lens === 'load' ? warn : fg}
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {lens === 'load' ? `${loadPct}%` : fmtTime(trip.departsAt)}
                </text>
              )}
            </g>
          );
        })}

        {/* Venue doorway centrepiece */}
        <g onClick={() => onFocus(null)} className="cursor-pointer">
          <circle cx={CX} cy={CY} r={24} fill={surface} stroke={accent} strokeWidth={2.5} />
          <circle cx={CX} cy={CY} r={14} fill={accent} opacity={0.18} />
          <circle cx={CX} cy={CY} r={5} fill={accent} />
          <text
            x={CX}
            y={CY + 38}
            textAnchor="middle"
            fill={fg}
            fontSize="11"
            fontWeight="600"
            letterSpacing="0.06em"
          >
            VENUE DOOR
          </text>
        </g>
      </svg>
    </div>
  );
}
