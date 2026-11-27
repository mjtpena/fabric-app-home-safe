import type { NightPlan, Request, Trip, Zone } from '../model';
import { DISPATCH_CONFIG } from './config';

export interface ZoneTravelMap {
  [zoneId: string]: number;
}

/**
 * Computes cumulative in-vehicle travel time (minutes) from the venue doorway
 * to each zone along its shuttle line.
 */
export function computeZoneTravelMinutes(zones: Zone[]): ZoneTravelMap {
  const byLine = new Map<string, Zone[]>();
  for (const z of zones) {
    if (!z.line || z.line === 'None') continue;
    const list = byLine.get(z.line) ?? [];
    list.push(z);
    byLine.set(z.line, list);
  }
  const map: ZoneTravelMap = {};
  for (const [, list] of byLine) {
    list.sort((a, b) => a.stopOrder - b.stopOrder);
    let acc = 0;
    for (const z of list) {
      acc += z.minutesFromPrev;
      map[z.id] = acc;
    }
  }
  for (const z of zones) {
    if (map[z.id] === undefined) {
      map[z.id] = z.minutesFromPrev;
    }
  }
  return map;
}

export interface BatchedTrip {
  line: string;
  departsAt: string;
  riderIds: string[];
  maxRideMin: number;
}

export interface BatchingResult {
  trips: BatchedTrip[];
  assignedIds: Set<string>;
  waitlistedIds: string[];
}

/**
 * Rule 1: Batch shuttle requests into departures.
 * - Sort shuttle requests by leaveAfter.
 * - Open a trip at the earliest unassigned request on a line.
 * - Add riders on the same line until seatsPerShuttle or BATCH_WINDOW_MIN (20 min) after the first rider.
 * - A rider whose in-vehicle time exceeds MAX_RIDE_MIN (45 min) starts a new trip (or is waitlisted if their stop alone exceeds MAX_RIDE_MIN).
 */
export function batchShuttleRequests(
  requests: Request[],
  zones: Zone[],
  plan: Pick<NightPlan, 'seatsPerShuttle' | 'lastShuttleAt'>,
): BatchingResult {
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const travelMap = computeZoneTravelMinutes(zones);
  const lastShuttleMs = new Date(plan.lastShuttleAt).getTime();

  const shuttleReqs = requests
    .filter((r) => r.mode === 'shuttle' && r.status !== 'cancelled')
    .sort((a, b) => {
      const diff = new Date(a.leaveAfter).getTime() - new Date(b.leaveAfter).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

  const byLine = new Map<string, Request[]>();
  const waitlistedIds: string[] = [];

  for (const req of shuttleReqs) {
    const zone = zoneMap.get(req.zoneId);
    const reqMs = new Date(req.leaveAfter).getTime();
    if (!zone || !zone.line || zone.line === 'None' || reqMs > lastShuttleMs) {
      waitlistedIds.push(req.id);
      continue;
    }
    const rideMin = travelMap[zone.id] ?? 0;
    if (rideMin > DISPATCH_CONFIG.MAX_RIDE_MIN) {
      waitlistedIds.push(req.id);
      continue;
    }
    const list = byLine.get(zone.line) ?? [];
    list.push(req);
    byLine.set(zone.line, list);
  }

  const trips: BatchedTrip[] = [];
  const assignedIds = new Set<string>();

  for (const [line, lineReqs] of byLine) {
    let current: BatchedTrip | null = null;
    let currentStartMs = 0;

    for (const req of lineReqs) {
      const reqMs = new Date(req.leaveAfter).getTime();
      const rideMin = travelMap[req.zoneId] ?? 0;

      const canJoin =
        current !== null &&
        current.riderIds.length < plan.seatsPerShuttle &&
        (reqMs - currentStartMs) / 60_000 <= DISPATCH_CONFIG.BATCH_WINDOW_MIN &&
        Math.max(current.maxRideMin, rideMin) <= DISPATCH_CONFIG.MAX_RIDE_MIN;

      if (canJoin && current) {
        current.riderIds.push(req.id);
        current.maxRideMin = Math.max(current.maxRideMin, rideMin);
        assignedIds.add(req.id);
      } else {
        current = {
          line,
          departsAt: req.leaveAfter,
          riderIds: [req.id],
          maxRideMin: rideMin,
        };
        currentStartMs = reqMs;
        trips.push(current);
        assignedIds.add(req.id);
      }
    }
  }

  trips.sort((a, b) => new Date(a.departsAt).getTime() - new Date(b.departsAt).getTime());
  return { trips, assignedIds, waitlistedIds };
}

export interface VoucherAllocation {
  allocated: Request[];
  waitlisted: Request[];
  spent: number;
  remainingBudget: number;
  shortfall: number;
}

function isAfterMidnight(iso: string): boolean {
  const h = new Date(iso).getHours();
  return h < 6;
}

/**
 * Rule 2: Allocate taxi vouchers up to voucherBudget at voucherCap each.
 * Eligible: mode === 'voucher', or shuttle requests after lastShuttleAt or in a zone with no line.
 * Priority: after-midnight first, then travelling alone, then accessibility notes, then earliest leaveAfter.
 */
export function allocateVouchers(
  requests: Request[],
  zones: Zone[],
  plan: Pick<NightPlan, 'lastShuttleAt' | 'voucherBudget' | 'voucherCap'>,
): VoucherAllocation {
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const lastShuttleMs = new Date(plan.lastShuttleAt).getTime();

  const eligible = requests.filter((r) => {
    if (r.status === 'cancelled') return false;
    if (r.mode === 'voucher') return true;
    if (r.mode === 'shuttle') {
      const z = zoneMap.get(r.zoneId);
      const afterLast = new Date(r.leaveAfter).getTime() > lastShuttleMs;
      const noLine = !z || !z.line || z.line === 'None';
      return afterLast || noLine;
    }
    return false;
  });

  const sorted = [...eligible].sort((a, b) => {
    const aMid = isAfterMidnight(a.leaveAfter) ? 1 : 0;
    const bMid = isAfterMidnight(b.leaveAfter) ? 1 : 0;
    if (aMid !== bMid) return bMid - aMid;

    const aAlone = !a.buddySub ? 1 : 0;
    const bAlone = !b.buddySub ? 1 : 0;
    if (aAlone !== bAlone) return bAlone - aAlone;

    const aAccess = a.accessNote && a.accessNote.trim().length > 0 ? 1 : 0;
    const bAccess = b.accessNote && b.accessNote.trim().length > 0 ? 1 : 0;
    if (aAccess !== bAccess) return bAccess - aAccess;

    const timeDiff = new Date(a.leaveAfter).getTime() - new Date(b.leaveAfter).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  const allocated: Request[] = [];
  const waitlisted: Request[] = [];
  let spent = 0;

  for (const req of sorted) {
    if (spent + plan.voucherCap <= plan.voucherBudget) {
      allocated.push(req);
      spent += plan.voucherCap;
    } else {
      waitlisted.push(req);
    }
  }

  const remainingBudget = Math.max(0, plan.voucherBudget - spent);
  const shortfall = Math.max(0, waitlisted.length * plan.voucherCap - remainingBudget);

  return { allocated, waitlisted, spent, remainingBudget, shortfall };
}

export interface BuddyEvaluation {
  requestId: string;
  riderSub: string;
  riderName: string;
  zoneId: string;
  isAlone: boolean;
  partnerSub: string | null;
  partnerName: string | null;
  requiresBuddy: boolean;
}

/**
 * Rule 3: After BUDDY_AFTER_HOUR (22:00), a walk-buddy request needs a partner
 * in the same zone within BUDDY_WINDOW_MIN (15 min), otherwise flagged "alone".
 */
export function evaluateWalkBuddies(requests: Request[]): BuddyEvaluation[] {
  const walkReqs = requests.filter((r) => r.mode === 'walk-buddy' && r.status !== 'cancelled');
  return walkReqs.map((req) => {
    const hour = new Date(req.leaveAfter).getHours();
    const requiresBuddy = hour >= DISPATCH_CONFIG.BUDDY_AFTER_HOUR || hour < 6;
    const reqMs = new Date(req.leaveAfter).getTime();

    const partner = walkReqs.find((other) => {
      if (other.id === req.id || other.riderSub === req.riderSub) return false;
      if (other.zoneId !== req.zoneId) return false;
      const diffMin = Math.abs(new Date(other.leaveAfter).getTime() - reqMs) / 60_000;
      return diffMin <= DISPATCH_CONFIG.BUDDY_WINDOW_MIN;
    });

    return {
      requestId: req.id,
      riderSub: req.riderSub,
      riderName: req.riderName,
      zoneId: req.zoneId,
      isAlone: requiresBuddy && !partner,
      partnerSub: partner?.riderSub ?? null,
      partnerName: partner?.riderName ?? null,
      requiresBuddy,
    };
  });
}

export type ArrivalState = 'home' | 'en-route' | 'overdue' | 'waiting' | 'cancelled';

export interface SafeArrivalStatus {
  requestId: string;
  riderSub: string;
  riderName: string;
  zoneId: string;
  tripId: string | null;
  eta: string | null;
  minutesPastEta: number;
  state: ArrivalState;
}

/**
 * Rule 4: Safe-arrival ETA & overdue escalation.
 * Every assigned/boarded rider has an ETA (departure + ride time, or +25 min for vouchers).
 * No homeAt within CHECKIN_GRACE_MIN (30 min) of ETA escalates to overdue.
 */
export function evaluateSafeArrivals(
  requests: Request[],
  trips: Trip[],
  zones: Zone[],
  now: Date,
): SafeArrivalStatus[] {
  const tripMap = new Map(trips.map((t) => [t.id, t]));
  const travelMap = computeZoneTravelMinutes(zones);
  const nowMs = now.getTime();

  return requests.map((req) => {
    if (req.status === 'cancelled') {
      return {
        requestId: req.id,
        riderSub: req.riderSub,
        riderName: req.riderName,
        zoneId: req.zoneId,
        tripId: req.tripId,
        eta: null,
        minutesPastEta: 0,
        state: 'cancelled',
      };
    }
    if (req.status === 'home' || req.homeAt) {
      return {
        requestId: req.id,
        riderSub: req.riderSub,
        riderName: req.riderName,
        zoneId: req.zoneId,
        tripId: req.tripId,
        eta: req.homeAt,
        minutesPastEta: 0,
        state: 'home',
      };
    }

    let etaMs: number | null = null;
    if (req.mode === 'shuttle' && req.tripId) {
      const trip = tripMap.get(req.tripId);
      if (trip) {
        const rideMin = travelMap[req.zoneId] ?? 15;
        etaMs = new Date(trip.departsAt).getTime() + rideMin * 60_000;
      }
    } else if (req.mode === 'voucher' && (req.status === 'assigned' || req.status === 'boarded')) {
      etaMs = new Date(req.leaveAfter).getTime() + DISPATCH_CONFIG.VOUCHER_ETA_MIN * 60_000;
    } else if (req.mode === 'walk-buddy' && (req.status === 'assigned' || req.status === 'boarded')) {
      const walkMin = travelMap[req.zoneId] ?? 20;
      etaMs = new Date(req.leaveAfter).getTime() + walkMin * 60_000;
    }

    if (etaMs === null) {
      return {
        requestId: req.id,
        riderSub: req.riderSub,
        riderName: req.riderName,
        zoneId: req.zoneId,
        tripId: req.tripId,
        eta: null,
        minutesPastEta: 0,
        state: 'waiting',
      };
    }

    const minutesPastEta = Math.round((nowMs - etaMs) / 60_000);
    const isOverdue = minutesPastEta > DISPATCH_CONFIG.CHECKIN_GRACE_MIN;

    return {
      requestId: req.id,
      riderSub: req.riderSub,
      riderName: req.riderName,
      zoneId: req.zoneId,
      tripId: req.tripId,
      eta: new Date(etaMs).toISOString(),
      minutesPastEta,
      state: isOverdue ? 'overdue' : 'en-route',
    };
  });
}

export interface DriverConflict {
  driverSub: string;
  reason: string;
}

/**
 * Rule 5: Driver conflict validation.
 * - A rider in `driver` mode cannot also hold a shuttle seat or voucher.
 * - A trip's driverSub must not appear as a rider on another trip departing within the same hour.
 */
export function validateDriverConstraints(requests: Request[], trips: Trip[]): DriverConflict[] {
  const conflicts: DriverConflict[] = [];
  const active = requests.filter((r) => r.status !== 'cancelled');
  const driverSubs = new Set(active.filter((r) => r.mode === 'driver').map((r) => r.riderSub));

  for (const req of active) {
    if ((req.mode === 'shuttle' || req.mode === 'voucher') && driverSubs.has(req.riderSub)) {
      conflicts.push({
        driverSub: req.riderSub,
        reason: `${req.riderName} is registered as a designated driver and cannot also hold a ${req.mode}.`,
      });
    }
  }

  const tripMap = new Map(trips.map((t) => [t.id, t]));
  for (const trip of trips) {
    if (!trip.driverSub) continue;
    const tripMs = new Date(trip.departsAt).getTime();
    for (const req of active) {
      if (req.riderSub !== trip.driverSub || !req.tripId || req.tripId === trip.id) continue;
      const otherTrip = tripMap.get(req.tripId);
      if (!otherTrip) continue;
      const diffMin = Math.abs(new Date(otherTrip.departsAt).getTime() - tripMs) / 60_000;
      if (diffMin <= DISPATCH_CONFIG.DRIVER_CONFLICT_WINDOW_MIN) {
        conflicts.push({
          driverSub: trip.driverSub,
          reason: `${trip.driverName} drives ${trip.line} and cannot ride on ${otherTrip.line} within ${DISPATCH_CONFIG.DRIVER_CONFLICT_WINDOW_MIN} min.`,
        });
      }
    }
  }

  return conflicts;
}

/**
 * Filter requests for the current user view (rider sees only their own request; dispatcher sees all).
 */
export function filterRequestsForRole(
  requests: Request[],
  role: 'dispatcher' | 'rider' | 'driver',
  userSub: string,
): Request[] {
  if (role === 'dispatcher' || role === 'driver') return requests;
  return requests.filter((r) => r.riderSub === userSub);
}
