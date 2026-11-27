import { describe, expect, it } from 'vitest';

import type { NightPlan, Request, Trip, Zone } from '../model';
import { DISPATCH_CONFIG } from './config';
import {
  allocateVouchers,
  batchShuttleRequests,
  computeZoneTravelMinutes,
  evaluateSafeArrivals,
  evaluateWalkBuddies,
  filterRequestsForRole,
  validateDriverConstraints,
} from './rules';

const basePlan: NightPlan = {
  id: 'plan-1',
  planName: 'Winter Gala',
  partyEndsAt: '2026-12-18T23:00:00.000Z',
  lastShuttleAt: '2026-12-19T01:00:00.000Z',
  seatsPerShuttle: 8,
  voucherBudget: 180,
  voucherCap: 30,
  dispatcherSub: 'disp-1',
};

const zones: Zone[] = [
  { id: 'z-n1', planId: 'plan-1', line: 'North', name: 'Harbour Bridge', stopOrder: 1, minutesFromPrev: 12, drawX: 0, drawY: -1, dispatcherSub: 'disp-1' },
  { id: 'z-n2', planId: 'plan-1', line: 'North', name: 'Pinecrest', stopOrder: 2, minutesFromPrev: 14, drawX: 0, drawY: -2, dispatcherSub: 'disp-1' },
  { id: 'z-n3', planId: 'plan-1', line: 'North', name: 'Northgate', stopOrder: 3, minutesFromPrev: 16, drawX: 0, drawY: -3, dispatcherSub: 'disp-1' },
  { id: 'z-n4', planId: 'plan-1', line: 'North', name: 'Far Ridge', stopOrder: 4, minutesFromPrev: 10, drawX: 0, drawY: -4, dispatcherSub: 'disp-1' }, // 52 min > 45
  { id: 'z-e1', planId: 'plan-1', line: 'East', name: 'Riverfront', stopOrder: 1, minutesFromPrev: 10, drawX: 1, drawY: 0, dispatcherSub: 'disp-1' },
  { id: 'z-none', planId: 'plan-1', line: 'None', name: 'Hilltop', stopOrder: 1, minutesFromPrev: 35, drawX: -1, drawY: 1, dispatcherSub: 'disp-1' },
];

function makeReq(overrides: Partial<Request> & { id: string }): Request {
  return {
    planId: 'plan-1',
    riderSub: `sub-${overrides.id}`,
    riderName: `Rider ${overrides.id}`,
    zoneId: 'z-n1',
    leaveAfter: '2026-12-18T23:10:00.000Z',
    mode: 'shuttle',
    status: 'requested',
    tripId: null,
    accessNote: null,
    homeAt: null,
    buddySub: null,
    ...overrides,
  };
}

describe('Home Safe domain rules', () => {
  it('Rule 1 (property): no trip exceeds seatsPerShuttle or MAX_RIDE_MIN and every shuttle rider is assigned or waitlisted', () => {
    const reqs: Request[] = [];
    for (let i = 0; i < 30; i++) {
      const zoneId = i % 10 === 9 ? 'z-n4' : i % 3 === 0 ? 'z-n1' : i % 3 === 1 ? 'z-n2' : 'z-e1';
      const minOffset = (i % 6) * 8;
      const leaveAfter = new Date(new Date('2026-12-18T23:00:00.000Z').getTime() + minOffset * 60_000).toISOString();
      reqs.push(makeReq({ id: `r-${i}`, zoneId, leaveAfter }));
    }

    const res = batchShuttleRequests(reqs, zones, basePlan);
    const travel = computeZoneTravelMinutes(zones);

    for (const trip of res.trips) {
      expect(trip.riderIds.length).toBeLessThanOrEqual(basePlan.seatsPerShuttle);
      expect(trip.maxRideMin).toBeLessThanOrEqual(DISPATCH_CONFIG.MAX_RIDE_MIN);
      for (const rid of trip.riderIds) {
        const r = reqs.find((x) => x.id === rid)!;
        expect(travel[r.zoneId]).toBeLessThanOrEqual(DISPATCH_CONFIG.MAX_RIDE_MIN);
      }
    }

    // Every shuttle request is either assigned or waitlisted (and never both)
    for (const r of reqs) {
      const inAssigned = res.assignedIds.has(r.id);
      const inWaitlist = res.waitlistedIds.includes(r.id);
      expect(inAssigned !== inWaitlist).toBe(true);
    }
    // z-n4 (52 min > 45 min) must be waitlisted
    expect(res.waitlistedIds).toContain('r-9');
  });

  it('Rule 1: opens a new trip when BATCH_WINDOW_MIN (20 min) is exceeded', () => {
    const r1 = makeReq({ id: 'a', leaveAfter: '2026-12-18T23:00:00.000Z' });
    const r2 = makeReq({ id: 'b', leaveAfter: '2026-12-18T23:20:00.000Z' }); // exactly 20 min -> same trip
    const r3 = makeReq({ id: 'c', leaveAfter: '2026-12-18T23:21:00.000Z' }); // 21 min -> new trip

    const res = batchShuttleRequests([r1, r2, r3], zones, basePlan);
    expect(res.trips).toHaveLength(2);
    expect(res.trips[0].riderIds).toEqual(['a', 'b']);
    expect(res.trips[1].riderIds).toEqual(['c']);
  });

  it('Rule 2: voucher spend never exceeds budget and waitlist is in priority order', () => {
    const plan = { ...basePlan, voucherBudget: 60, voucherCap: 30 }; // covers 2 of 4
    const reqs = [
      makeReq({ id: 'v-early-paired', mode: 'voucher', leaveAfter: '2026-12-18T23:10:00', buddySub: 'b1' }),
      makeReq({ id: 'v-after-midnight', mode: 'voucher', leaveAfter: '2026-12-19T00:15:00' }),
      makeReq({ id: 'v-alone-access', mode: 'voucher', leaveAfter: '2026-12-18T23:20:00', accessNote: 'Wheelchair taxi' }),
      makeReq({ id: 'v-alone-plain', mode: 'voucher', leaveAfter: '2026-12-18T23:05:00' }),
    ];

    const res = allocateVouchers(reqs, zones, plan);
    expect(res.spent).toBeLessThanOrEqual(plan.voucherBudget);
    expect(res.allocated.map((r) => r.id)).toEqual(['v-after-midnight', 'v-alone-access']);
    expect(res.waitlisted.map((r) => r.id)).toEqual(['v-alone-plain', 'v-early-paired']);
    expect(res.shortfall).toBe(60);
  });

  it('Rule 3: walk-buddy after 22:00 without partner is flagged alone; adding partner clears it', () => {
    const solo = makeReq({
      id: 'w1',
      mode: 'walk-buddy',
      zoneId: 'z-e1',
      leaveAfter: '2026-12-18T22:30:00',
    });
    const before = evaluateWalkBuddies([solo]);
    expect(before[0].isAlone).toBe(true);

    const partner = makeReq({
      id: 'w2',
      riderSub: 'sub-w2',
      mode: 'walk-buddy',
      zoneId: 'z-e1',
      leaveAfter: '2026-12-18T22:42:00', // 12 min <= 15 min
    });
    const after = evaluateWalkBuddies([solo, partner]);
    expect(after.every((b) => !b.isAlone)).toBe(true);
    expect(after[0].partnerSub).toBe('sub-w2');
  });

  it('Rule 4: rider overdue past CHECKIN_GRACE_MIN (30 min) of ETA escalates', () => {
    const trip: Trip = {
      id: 't1',
      planId: 'plan-1',
      line: 'North',
      departsAt: '2026-12-18T23:00:00.000Z',
      driverSub: 'drv-1',
      driverName: 'Sam Driver',
      status: 'rolling',
      dispatcherSub: 'disp-1',
    };
    const req = makeReq({
      id: 'r-overdue',
      zoneId: 'z-n1', // 12 min ride -> ETA 23:12
      status: 'boarded',
      tripId: 't1',
    });
    // At 23:42 (30 min past ETA) -> still en-route
    const atBoundary = evaluateSafeArrivals([req], [trip], zones, new Date('2026-12-18T23:42:00.000Z'));
    expect(atBoundary[0].state).toBe('en-route');

    // At 23:43 (31 min past ETA) -> overdue
    const pastGrace = evaluateSafeArrivals([req], [trip], zones, new Date('2026-12-18T23:43:00.000Z'));
    expect(pastGrace[0].state).toBe('overdue');
  });

  it('Rule 5: driver cannot hold a shuttle seat or voucher, nor ride on another trip within 60 min', () => {
    const reqs = [
      makeReq({ id: 'd1', riderSub: 'sub-d', mode: 'driver', status: 'assigned' }),
      makeReq({ id: 'd2', riderSub: 'sub-d', mode: 'voucher', status: 'requested' }),
      makeReq({ id: 'd3', riderSub: 'drv-1', mode: 'shuttle', status: 'assigned', tripId: 't2' }),
    ];
    const trips: Trip[] = [
      { id: 't1', planId: 'plan-1', line: 'North', departsAt: '2026-12-18T23:00:00.000Z', driverSub: 'drv-1', driverName: 'Pat', status: 'planned', dispatcherSub: 'disp-1' },
      { id: 't2', planId: 'plan-1', line: 'East', departsAt: '2026-12-18T23:45:00.000Z', driverSub: 'drv-2', driverName: 'Lee', status: 'planned', dispatcherSub: 'disp-1' },
    ];
    const conflicts = validateDriverConstraints(reqs, trips);
    expect(conflicts).toHaveLength(2);
  });

  it('Role filtering: rider sees only their own request', () => {
    const reqs = [
      makeReq({ id: '1', riderSub: 'rider-a' }),
      makeReq({ id: '2', riderSub: 'rider-b' }),
    ];
    expect(filterRequestsForRole(reqs, 'rider', 'rider-a').map((r) => r.id)).toEqual(['1']);
    expect(filterRequestsForRole(reqs, 'dispatcher', 'disp-1')).toHaveLength(2);
  });
});
