import { PermissionError, RuleError, type DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import { limits, type NightPlan, type Request, type RideMode, type Schema, type Trip, type TripStatus, type Zone } from '../model';

export interface DispatchSnapshot {
  plan: NightPlan | null;
  zones: Zone[];
  requests: Request[];
  trips: Trip[];
}

export async function loadDispatch(store: DataStore<Schema>): Promise<DispatchSnapshot> {
  const [plans, zones, requests, trips] = await Promise.all([
    store.repo('NightPlan').list(),
    store.repo('Zone').list(),
    store.repo('Request').list(),
    store.repo('Trip').list(),
  ]);
  return {
    plan: plans[0] ?? null,
    zones: [...zones].sort((a, b) => a.line.localeCompare(b.line) || a.stopOrder - b.stopOrder),
    requests: [...requests].sort((a, b) => new Date(a.leaveAfter).getTime() - new Date(b.leaveAfter).getTime()),
    trips: [...trips].sort((a, b) => new Date(a.departsAt).getTime() - new Date(b.departsAt).getTime()),
  };
}

export interface CreateRequestInput {
  planId: string;
  zoneId: string;
  leaveAfter: string;
  mode: RideMode;
  accessNote?: string;
}

export async function createRideRequest(
  store: DataStore<Schema>,
  user: Person,
  input: CreateRequestInput,
): Promise<Request> {
  if (!input.zoneId) throw new RuleError('Choose a destination zone.');
  if (!input.leaveAfter) throw new RuleError('Choose a departure time.');
  const note = input.accessNote?.trim() || null;
  if (note && note.length > limits.accessNoteMax) {
    throw new RuleError(`Access note must be at most ${limits.accessNoteMax} characters.`);
  }

  const reqRepo = store.repo('Request');
  const existing = await reqRepo.list();
  const userReqs = existing.filter((r) => r.riderSub === user.sub && r.status !== 'cancelled');
  const isDriver = userReqs.some((r) => r.mode === 'driver');
  if (isDriver && (input.mode === 'shuttle' || input.mode === 'voucher')) {
    throw new RuleError('Designated drivers cannot also hold a shuttle seat or taxi voucher.');
  }
  if (input.mode === 'driver' && userReqs.some((r) => r.mode === 'shuttle' || r.mode === 'voucher')) {
    throw new RuleError('Cancel your shuttle or voucher request before registering as a designated driver.');
  }

  return reqRepo.create({
    planId: input.planId,
    riderSub: user.sub,
    riderName: user.displayName,
    zoneId: input.zoneId,
    leaveAfter: input.leaveAfter,
    mode: input.mode,
    status: 'requested',
    tripId: null,
    accessNote: note,
    homeAt: null,
    buddySub: null,
  });
}

export async function confirmHomeSafe(
  store: DataStore<Schema>,
  user: Person,
  requestId: string,
  now = new Date(),
): Promise<Request> {
  const reqRepo = store.repo('Request');
  const req = await reqRepo.get(requestId);
  if (!req) throw new RuleError('Request not found.');
  if (!user.isAdmin && req.riderSub !== user.sub) {
    throw new PermissionError('You can only confirm your own safe arrival.');
  }
  return reqRepo.update(requestId, {
    status: 'home',
    homeAt: now.toISOString(),
  });
}

export async function cancelRideRequest(
  store: DataStore<Schema>,
  user: Person,
  requestId: string,
): Promise<Request> {
  const reqRepo = store.repo('Request');
  const req = await reqRepo.get(requestId);
  if (!req) throw new RuleError('Request not found.');
  if (!user.isAdmin && req.riderSub !== user.sub) {
    throw new PermissionError('You can only cancel your own request.');
  }
  return reqRepo.update(requestId, { status: 'cancelled', tripId: null });
}

export async function updateTripStatus(
  store: DataStore<Schema>,
  user: Person,
  tripId: string,
  status: TripStatus,
): Promise<Trip> {
  const tripRepo = store.repo('Trip');
  const trip = await tripRepo.get(tripId);
  if (!trip) throw new RuleError('Trip not found.');
  if (!user.isAdmin && trip.driverSub !== user.sub) {
    throw new PermissionError('Only the dispatcher or assigned driver can update trip status.');
  }
  const updated = await tripRepo.update(tripId, { status });

  if (status === 'rolling') {
    const reqRepo = store.repo('Request');
    const reqs = await reqRepo.list();
    const onTrip = reqs.filter((r) => r.tripId === tripId && r.status === 'assigned');
    await Promise.all(onTrip.map((r) => reqRepo.update(r.id, { status: 'boarded' })));
  }
  return updated;
}

export async function offerVoucherForRequest(
  store: DataStore<Schema>,
  user: Person,
  requestId: string,
): Promise<Request> {
  if (!user.isAdmin) throw new PermissionError('Only dispatchers can reassign a rider to a voucher.');
  return store.repo('Request').update(requestId, { mode: 'voucher', status: 'assigned', tripId: null });
}
