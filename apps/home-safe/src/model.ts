import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export const limits = {
  planNameMin: 3,
  planNameMax: 80,
  lineMax: 20,
  zoneNameMin: 3,
  zoneNameMax: 40,
  riderNameMax: 100,
  driverNameMax: 100,
  accessNoteMax: 200,
  subMax: 64,
} as const;

export type RideMode = 'shuttle' | 'voucher' | 'walk-buddy' | 'driver' | 'none';
export type RequestStatus = 'requested' | 'assigned' | 'waitlisted' | 'boarded' | 'home' | 'cancelled';
export type TripStatus = 'planned' | 'rolling' | 'done';

export interface NightPlan {
  id: string;
  planName: string;
  partyEndsAt: string;
  lastShuttleAt: string;
  seatsPerShuttle: number;
  voucherBudget: number;
  voucherCap: number;
  dispatcherSub: string;
}

export interface Zone {
  id: string;
  planId: string;
  line: string;
  name: string;
  stopOrder: number;
  minutesFromPrev: number;
  drawX: number;
  drawY: number;
  dispatcherSub: string;
}

export interface Request {
  id: string;
  planId: string;
  riderSub: string;
  riderName: string;
  zoneId: string;
  leaveAfter: string;
  mode: RideMode;
  status: RequestStatus;
  tripId: string | null;
  accessNote: string | null;
  homeAt: string | null;
  buddySub: string | null;
}

export interface Trip {
  id: string;
  planId: string;
  line: string;
  departsAt: string;
  driverSub: string | null;
  driverName: string;
  status: TripStatus;
  dispatcherSub: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  NightPlan: NightPlan;
  Zone: Zone;
  Request: Request;
  Trip: Trip;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  NightPlan: {
    name: 'NightPlan',
    fields: {
      id: 'uuid',
      planName: 'text',
      partyEndsAt: 'date',
      lastShuttleAt: 'date',
      seatsPerShuttle: 'int',
      voucherBudget: 'decimal',
      voucherCap: 'decimal',
      dispatcherSub: 'text',
    },
  },
  Zone: {
    name: 'Zone',
    fields: {
      id: 'uuid',
      planId: 'uuid',
      line: 'text',
      name: 'text',
      stopOrder: 'int',
      minutesFromPrev: 'int',
      drawX: 'int',
      drawY: 'int',
      dispatcherSub: 'text',
    },
  },
  Request: {
    name: 'Request',
    fields: {
      id: 'uuid',
      planId: 'uuid',
      riderSub: 'text',
      riderName: 'text',
      zoneId: 'uuid',
      leaveAfter: 'date',
      mode: 'set',
      status: 'set',
      tripId: 'uuid',
      accessNote: 'text',
      homeAt: 'date',
      buddySub: 'text',
    },
  },
  Trip: {
    name: 'Trip',
    fields: {
      id: 'uuid',
      planId: 'uuid',
      line: 'text',
      departsAt: 'date',
      driverSub: 'text',
      driverName: 'text',
      status: 'set',
      dispatcherSub: 'text',
    },
  },
};
