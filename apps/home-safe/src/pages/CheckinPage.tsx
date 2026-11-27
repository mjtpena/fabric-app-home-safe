import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Callout,
  DataState,
  EmptyState,
  InlineError,
  PageHeader,
  Section,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { confirmHomeSafe, loadDispatch } from '../domain/dispatch';
import { evaluateSafeArrivals } from '../domain/rules';
import type { Schema } from '../model';

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function CheckinPage() {
  const { store, me } = useApp<Schema>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );
  usePolling(state.reload, 5000);

  const now = useMemo(() => new Date(), [state.data]);

  async function handleConfirm(requestId: string) {
    setErr(null);
    setBusyId(requestId);
    try {
      await confirmHomeSafe(store, me, requestId);
      await state.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell>
      <PageHeader title="Text me when home" />
      <InlineError error={err} />
      <DataState state={state} isEmpty={(d) => !d.plan} empty={<EmptyState title="No check-in data" />}>
        {(data) => {
          const arrivals = evaluateSafeArrivals(data.requests, data.trips, data.zones, now);
          const zoneMap = new Map(data.zones.map((z) => [z.id, z]));
          const myActive = data.requests.find((r) => r.riderSub === me.sub && r.status !== 'cancelled');
          const overdueList = arrivals.filter((a) => a.state === 'overdue');

          return (
            <div className="space-y-6">
              <Section title="Your safe-arrival confirmation">
                {!myActive ? (
                  <p className="text-sm text-muted">No active ride found for {me.displayName}.</p>
                ) : myActive.status === 'home' ? (
                  <Callout tone="ok" title={`Confirmed home safe at ${fmtTime(myActive.homeAt)}`} />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4">
                    <div>
                      <div className="font-medium text-fg">{myActive.riderName}</div>
                      <div className="text-sm text-muted">
                        {zoneMap.get(myActive.zoneId)?.name ?? 'Zone'} · {myActive.mode}
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      className="min-h-[44px]"
                      onClick={() => handleConfirm(myActive.id)}
                      disabled={busyId === myActive.id}
                    >
                      {busyId === myActive.id ? 'Confirming…' : "I'm home safe"}
                    </Button>
                  </div>
                )}
              </Section>

              {me.isAdmin && (
                <Section title={`Overdue nudge list (${overdueList.length})`}>
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Rider</Th>
                          <Th>Zone</Th>
                          <Th numeric>ETA</Th>
                          <Th numeric>Past ETA</Th>
                          <Th>Status</Th>
                          <Th>Action</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {overdueList.map((o) => (
                          <Tr key={o.requestId}>
                            <Td className="font-medium">{o.riderName}</Td>
                            <Td>{zoneMap.get(o.zoneId)?.name ?? '—'}</Td>
                            <Td numeric>{fmtTime(o.eta)}</Td>
                            <Td numeric>+{o.minutesPastEta}m</Td>
                            <Td>
                              <Badge tone="warn">Overdue</Badge>
                            </Td>
                            <Td>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleConfirm(o.requestId)}
                                disabled={busyId === o.requestId}
                              >
                                Confirm home
                              </Button>
                            </Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>
              )}
            </div>
          );
        }}
      </DataState>
    </AppShell>
  );
}
