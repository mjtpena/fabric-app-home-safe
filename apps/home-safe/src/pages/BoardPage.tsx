import { useCallback, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import { Badge, Button, DataState, EmptyState, InlineError, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { loadDispatch, offerVoucherForRequest, updateTripStatus } from '../domain/dispatch';
import { evaluateWalkBuddies } from '../domain/rules';
import type { Schema, TripStatus } from '../model';

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function BoardPage() {
  const { store, me } = useApp<Schema>();
  const [actionErr, setActionErr] = useState<string | null>(null);
  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );
  usePolling(state.reload, 5000);

  async function handleTripStatus(tripId: string, status: TripStatus) {
    setActionErr(null);
    try {
      await updateTripStatus(store, me, tripId, status);
      await state.reload();
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleOfferVoucher(requestId: string) {
    setActionErr(null);
    try {
      await offerVoucherForRequest(store, me, requestId);
      await state.reload();
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <AppShell>
      <PageHeader title="Dispatcher's board" />
      <InlineError error={actionErr} />
      <DataState state={state} isEmpty={(d) => !d.plan} empty={<EmptyState title="No active trips" />}>
        {(data) => {
          const plan = data.plan!;
          const buddies = evaluateWalkBuddies(data.requests);
          const zoneMap = new Map(data.zones.map((z) => [z.id, z]));

          return (
            <div className="space-y-6">
              <Section title="Live shuttle trips">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Line</Th>
                        <Th>Departs</Th>
                        <Th>Driver</Th>
                        <Th numeric>Riders</Th>
                        <Th>Status</Th>
                        <Th>Action</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {data.trips.map((trip) => {
                        const count = data.requests.filter((r) => r.tripId === trip.id && r.status !== 'cancelled').length;
                        const canManage = me.isAdmin || trip.driverSub === me.sub;
                        return (
                          <Tr key={trip.id}>
                            <Td className="font-medium">{trip.line}</Td>
                            <Td numeric>{fmtTime(trip.departsAt)}</Td>
                            <Td>{trip.driverName}</Td>
                            <Td numeric>
                              {count}/{plan.seatsPerShuttle}
                            </Td>
                            <Td>
                              <Badge tone={trip.status === 'rolling' ? 'info' : trip.status === 'done' ? 'ok' : 'neutral'}>
                                {trip.status}
                              </Badge>
                            </Td>
                            <Td>
                              {canManage && trip.status === 'planned' && (
                                <Button size="sm" variant="primary" onClick={() => handleTripStatus(trip.id, 'rolling')}>
                                  Mark rolling
                                </Button>
                              )}
                              {canManage && trip.status === 'rolling' && (
                                <Button size="sm" variant="secondary" onClick={() => handleTripStatus(trip.id, 'done')}>
                                  Mark done
                                </Button>
                              )}
                            </Td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </TableWrap>
              </Section>

              <Section title="Walk-home buddies">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Rider</Th>
                        <Th>Zone</Th>
                        <Th>Partner</Th>
                        <Th>Status</Th>
                        <Th>Action</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {buddies.map((b) => (
                        <Tr key={b.requestId}>
                          <Td className="font-medium">{b.riderName}</Td>
                          <Td>{zoneMap.get(b.zoneId)?.name ?? '—'}</Td>
                          <Td>{b.partnerName ?? '—'}</Td>
                          <Td>
                            <Badge tone={b.isAlone ? 'warn' : 'ok'}>{b.isAlone ? 'Alone' : 'Paired'}</Badge>
                          </Td>
                          <Td>
                            {b.isAlone && me.isAdmin && (
                              <Button size="sm" variant="secondary" onClick={() => handleOfferVoucher(b.requestId)}>
                                Offer voucher
                              </Button>
                            )}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              </Section>
            </div>
          );
        }}
      </DataState>
    </AppShell>
  );
}
