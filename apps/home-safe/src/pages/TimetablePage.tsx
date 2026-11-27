import { useCallback } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import { Badge, DataState, EmptyState, PageHeader, Section, Stat, StatStrip, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { loadDispatch } from '../domain/dispatch';
import { computeZoneTravelMinutes } from '../domain/rules';
import type { Schema } from '../model';

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function TimetablePage() {
  const { store, me } = useApp<Schema>();
  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );
  usePolling(state.reload, 5000);

  return (
    <AppShell>
      <PageHeader title="Timetable" />
      <DataState state={state} isEmpty={(d) => !d.plan} empty={<EmptyState title="No timetable available" />}>
        {(data) => {
          const plan = data.plan!;
          const travelMap = computeZoneTravelMinutes(data.zones);
          const myTripIds = new Set(
            data.requests.filter((r) => r.riderSub === me.sub && r.tripId).map((r) => r.tripId),
          );
          const visibleTrips = me.isAdmin
            ? data.trips
            : data.trips.filter((t) => myTripIds.has(t.id) || t.driverSub === me.sub);

          return (
            <div className="space-y-6">
              <StatStrip>
                <Stat label="Planned departures" value={String(data.trips.length)} />
                <Stat label="Seats per shuttle" value={String(plan.seatsPerShuttle)} />
                <Stat label="Last shuttle" value={fmtTime(plan.lastShuttleAt)} />
              </StatStrip>

              <Section title="Shuttle departures">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Line</Th>
                        <Th>Departs</Th>
                        <Th>Driver</Th>
                        <Th>Stops</Th>
                        <Th numeric>Load</Th>
                        <Th>Status</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {visibleTrips.map((trip) => {
                        const riders = data.requests.filter((r) => r.tripId === trip.id && r.status !== 'cancelled');
                        const stops = data.zones
                          .filter((z) => z.line === trip.line)
                          .map((z) => `${z.name} (${travelMap[z.id] ?? 0}m)`)
                          .join(' → ');
                        return (
                          <Tr key={trip.id}>
                            <Td className="font-medium">{trip.line}</Td>
                            <Td numeric>{fmtTime(trip.departsAt)}</Td>
                            <Td>{trip.driverName}</Td>
                            <Td className="text-muted">{stops}</Td>
                            <Td numeric>
                              {riders.length}/{plan.seatsPerShuttle}
                            </Td>
                            <Td>
                              <Badge tone={trip.status === 'rolling' ? 'info' : trip.status === 'done' ? 'ok' : 'neutral'}>
                                {trip.status}
                              </Badge>
                            </Td>
                          </Tr>
                        );
                      })}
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
