import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import type { Schema } from './model';

function roundToHalfHour(d: Date): Date {
  const ms = 30 * 60_000;
  return new Date(Math.round(d.getTime() / ms) * ms);
}

function addMin(base: Date, mins: number): string {
  return new Date(base.getTime() + mins * 60_000).toISOString();
}

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const [admin] = ctx.people;
  const dispatcherSub = admin.sub;
  const partyEndsAt = roundToHalfHour(new Date(ctx.now.getTime() - 40 * 60_000));
  const lastShuttleAt = new Date(partyEndsAt.getTime() + 120 * 60_000);

  const plan = await store.repo('NightPlan').create({
    planName: 'Winter Solstice Gala — Safe-Ride Dispatch',
    partyEndsAt: partyEndsAt.toISOString(),
    lastShuttleAt: lastShuttleAt.toISOString(),
    seatsPerShuttle: 8,
    voucherBudget: 180,
    voucherCap: 30,
    dispatcherSub,
  });

  const zoneSpecs = [
    { line: 'North', name: 'Harbour Bridge', stopOrder: 1, minutesFromPrev: 10, drawX: 0, drawY: -1 },
    { line: 'North', name: 'Pinecrest', stopOrder: 2, minutesFromPrev: 11, drawX: 0, drawY: -2 },
    { line: 'North', name: 'Northgate', stopOrder: 3, minutesFromPrev: 12, drawX: 0, drawY: -3 },
    { line: 'North', name: 'Cedar Heights', stopOrder: 4, minutesFromPrev: 10, drawX: 0, drawY: -4 },
    { line: 'East', name: 'Riverfront', stopOrder: 1, minutesFromPrev: 9, drawX: 1, drawY: 0 },
    { line: 'East', name: 'Old Foundry', stopOrder: 2, minutesFromPrev: 11, drawX: 2, drawY: 0 },
    { line: 'East', name: 'Maple Commons', stopOrder: 3, minutesFromPrev: 10, drawX: 3, drawY: 0 },
    { line: 'East', name: 'Eastview', stopOrder: 4, minutesFromPrev: 12, drawX: 4, drawY: 0 },
    { line: 'South', name: 'Station Square', stopOrder: 1, minutesFromPrev: 8, drawX: 0, drawY: 1 },
    { line: 'South', name: 'Lantern Park', stopOrder: 2, minutesFromPrev: 12, drawX: 0, drawY: 2 },
    { line: 'South', name: 'Southbay', stopOrder: 3, minutesFromPrev: 14, drawX: 0, drawY: 3 },
  ];

  const zoneRepo = store.repo('Zone');
  const zones = await Promise.all(
    zoneSpecs.map((z) =>
      zoneRepo.create({
        planId: plan.id,
        ...z,
        dispatcherSub,
      }),
    ),
  );
  const zByName = new Map(zones.map((z) => [z.name, z.id]));

  const tripSpecs = [
    { line: 'North', departsAt: addMin(partyEndsAt, -25), driverSub: 'demo-driver', driverName: 'Devon Brooks', status: 'rolling' as const },
    { line: 'East', departsAt: addMin(partyEndsAt, -20), driverSub: 'driver-2', driverName: 'Priya Nair', status: 'rolling' as const },
    { line: 'South', departsAt: addMin(partyEndsAt, 15), driverSub: 'driver-3', driverName: 'Owen Gallagher', status: 'planned' as const },
    { line: 'North', departsAt: addMin(partyEndsAt, 30), driverSub: 'demo-driver', driverName: 'Devon Brooks', status: 'planned' as const },
    { line: 'East', departsAt: addMin(partyEndsAt, 45), driverSub: 'driver-2', driverName: 'Priya Nair', status: 'planned' as const },
  ];

  const tripRepo = store.repo('Trip');
  const trips = await Promise.all(
    tripSpecs.map((t) =>
      tripRepo.create({
        planId: plan.id,
        ...t,
        dispatcherSub,
      }),
    ),
  );

  const [tNorth1, tEast1, tSouth1, tNorth2, tEast2] = trips;

  const shuttleRiders: Array<{
    sub: string;
    name: string;
    zone: string;
    offsetMin: number;
    tripId: string;
    status: 'assigned' | 'boarded' | 'home';
    homeAt?: string | null;
    accessNote?: string | null;
  }> = [
    { sub: 'rider-01', name: 'Hannah Lind', zone: 'Harbour Bridge', offsetMin: -30, tripId: tNorth1.id, status: 'boarded' },
    { sub: 'rider-02', name: 'Marcus Bell', zone: 'Pinecrest', offsetMin: -28, tripId: tNorth1.id, status: 'boarded' },
    { sub: 'rider-03', name: 'Claire Wu', zone: 'Harbour Bridge', offsetMin: -28, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, -10) },
    { sub: 'rider-04', name: 'Tariq Hassan', zone: 'Pinecrest', offsetMin: -26, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, 0) },
    { sub: 'rider-05', name: 'Nora Svensson', zone: 'Northgate', offsetMin: -26, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, 12) },
    { sub: 'rider-06', name: 'Benji Cho', zone: 'Northgate', offsetMin: -25, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, 14) },
    { sub: 'rider-07', name: 'Freya Patel', zone: 'Cedar Heights', offsetMin: -25, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, 22) },
    { sub: 'rider-08', name: 'Lucas Novak', zone: 'Cedar Heights', offsetMin: -25, tripId: tNorth1.id, status: 'home', homeAt: addMin(partyEndsAt, 24) },

    { sub: 'rider-09', name: 'Elena Morales', zone: 'Riverfront', offsetMin: -25, tripId: tEast1.id, status: 'boarded' },
    { sub: 'rider-10', name: 'Gavin Osei', zone: 'Riverfront', offsetMin: -24, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, -8) },
    { sub: 'rider-11', name: 'Sora Takahashi', zone: 'Old Foundry', offsetMin: -23, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 2) },
    { sub: 'rider-12', name: 'Liam Kowalski', zone: 'Old Foundry', offsetMin: -22, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 4) },
    { sub: 'rider-13', name: 'Amina Diallo', zone: 'Maple Commons', offsetMin: -22, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 13) },
    { sub: 'rider-14', name: 'Theo Laurent', zone: 'Maple Commons', offsetMin: -21, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 15) },
    { sub: 'rider-15', name: 'Maya Reyes', zone: 'Eastview', offsetMin: -20, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 24) },
    { sub: 'rider-16', name: 'Oscar Lindqvist', zone: 'Eastview', offsetMin: -20, tripId: tEast1.id, status: 'home', homeAt: addMin(partyEndsAt, 26) },

    { sub: 'demo-rider', name: 'Sam Taylor', zone: 'Lantern Park', offsetMin: 10, tripId: tSouth1.id, status: 'assigned', accessNote: 'Front seat preferred' },
    { sub: 'rider-18', name: 'Zoe Mercer', zone: 'Station Square', offsetMin: 10, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-19', name: 'Caleb Frost', zone: 'Station Square', offsetMin: 12, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-20', name: 'Ivy Chen', zone: 'Lantern Park', offsetMin: 12, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-21', name: 'Mateo Silva', zone: 'Southbay', offsetMin: 14, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-22', name: 'Ruby Vance', zone: 'Southbay', offsetMin: 15, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-23', name: 'Noah Park', zone: 'Lantern Park', offsetMin: 15, tripId: tSouth1.id, status: 'assigned' },
    { sub: 'rider-24', name: 'Keira Doyle', zone: 'Southbay', offsetMin: 15, tripId: tSouth1.id, status: 'assigned' },

    { sub: 'rider-25', name: 'Julian Grant', zone: 'Harbour Bridge', offsetMin: 25, tripId: tNorth2.id, status: 'assigned' },
    { sub: 'rider-26', name: 'Tessa Abbott', zone: 'Pinecrest', offsetMin: 28, tripId: tNorth2.id, status: 'assigned' },
    { sub: 'rider-27', name: 'Dante Rossi', zone: 'Northgate', offsetMin: 30, tripId: tNorth2.id, status: 'assigned' },
    { sub: 'rider-28', name: 'Yuki Sato', zone: 'Cedar Heights', offsetMin: 30, tripId: tNorth2.id, status: 'assigned' },

    { sub: 'rider-29', name: 'Alec Fraser', zone: 'Riverfront', offsetMin: 40, tripId: tEast2.id, status: 'assigned' },
    { sub: 'rider-30', name: 'Nadia Al-Mansoor', zone: 'Maple Commons', offsetMin: 45, tripId: tEast2.id, status: 'assigned' },
  ];

  const voucherRiders = [
    { sub: 'v-01', name: 'Eleanor Vance', zone: 'Cedar Heights', offsetMin: 130, status: 'assigned' as const, accessNote: 'Step-free taxi' },
    { sub: 'v-02', name: 'Kofi Mensah', zone: 'Southbay', offsetMin: 135, status: 'assigned' as const, accessNote: null },
    { sub: 'v-03', name: 'Anika Sharma', zone: 'Eastview', offsetMin: 140, status: 'assigned' as const, accessNote: 'Quiet cabin' },
    { sub: 'v-04', name: 'Felix Gruber', zone: 'Northgate', offsetMin: 145, status: 'assigned' as const, accessNote: null },
    { sub: 'v-05', name: 'Mina Kwon', zone: 'Maple Commons', offsetMin: 150, status: 'assigned' as const, accessNote: null },
    { sub: 'v-06', name: 'Rory Brennan', zone: 'Pinecrest', offsetMin: 155, status: 'assigned' as const, accessNote: null },
    { sub: 'v-07', name: 'Sienna Ortiz', zone: 'Old Foundry', offsetMin: 160, status: 'waitlisted' as const, accessNote: null },
    { sub: 'v-08', name: 'Arjun Verma', zone: 'Lantern Park', offsetMin: 165, status: 'waitlisted' as const, accessNote: null },
  ];

  const buddyRiders = [
    { sub: 'b-01', name: 'Chloe Martin', zone: 'Station Square', offsetMin: 20, buddySub: 'b-02' },
    { sub: 'b-02', name: 'Evan Wright', zone: 'Station Square', offsetMin: 25, buddySub: 'b-01' },
    { sub: 'b-03', name: 'Grace Kim', zone: 'Riverfront', offsetMin: 30, buddySub: 'b-04' },
    { sub: 'b-04', name: 'Daniel Cruz', zone: 'Riverfront', offsetMin: 35, buddySub: 'b-03' },
    { sub: 'b-05', name: 'Harper Scott', zone: 'Harbour Bridge', offsetMin: 40, buddySub: 'b-06' },
    { sub: 'b-06', name: 'Leo Bennett', zone: 'Harbour Bridge', offsetMin: 45, buddySub: 'b-05' },
    { sub: 'b-07', name: 'Isla Reid', zone: 'Station Square', offsetMin: 50, buddySub: 'b-08' },
    { sub: 'b-08', name: 'Owen Hughes', zone: 'Station Square', offsetMin: 55, buddySub: 'b-07' },
  ];

  const driverRiders = [
    { sub: 'drv-dd-1', name: 'Morgan Ellis', zone: 'Pinecrest', offsetMin: 15 },
    { sub: 'drv-dd-2', name: 'Casey Jordan', zone: 'Old Foundry', offsetMin: 20 },
  ];

  const reqRepo = store.repo('Request');
  await Promise.all([
    ...shuttleRiders.map((r) =>
      reqRepo.create({
        planId: plan.id,
        riderSub: r.sub,
        riderName: r.name,
        zoneId: zByName.get(r.zone)!,
        leaveAfter: addMin(partyEndsAt, r.offsetMin),
        mode: 'shuttle',
        status: r.status,
        tripId: r.tripId,
        accessNote: r.accessNote ?? null,
        homeAt: r.homeAt ?? null,
        buddySub: null,
      }),
    ),
    ...voucherRiders.map((r) =>
      reqRepo.create({
        planId: plan.id,
        riderSub: r.sub,
        riderName: r.name,
        zoneId: zByName.get(r.zone)!,
        leaveAfter: addMin(partyEndsAt, r.offsetMin),
        mode: 'voucher',
        status: r.status,
        tripId: null,
        accessNote: r.accessNote,
        homeAt: null,
        buddySub: null,
      }),
    ),
    ...buddyRiders.map((r) =>
      reqRepo.create({
        planId: plan.id,
        riderSub: r.sub,
        riderName: r.name,
        zoneId: zByName.get(r.zone)!,
        leaveAfter: addMin(partyEndsAt, r.offsetMin),
        mode: 'walk-buddy',
        status: 'assigned',
        tripId: null,
        accessNote: null,
        homeAt: null,
        buddySub: r.buddySub,
      }),
    ),
    ...driverRiders.map((r) =>
      reqRepo.create({
        planId: plan.id,
        riderSub: r.sub,
        riderName: r.name,
        zoneId: zByName.get(r.zone)!,
        leaveAfter: addMin(partyEndsAt, r.offsetMin),
        mode: 'driver',
        status: 'assigned',
        tripId: null,
        accessNote: 'Designated driver',
        homeAt: null,
        buddySub: null,
      }),
    ),
  ]);
}
