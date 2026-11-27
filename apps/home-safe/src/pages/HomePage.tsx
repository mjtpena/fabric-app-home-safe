import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
  Button,
  DataState,
  EmptyState,
  FloatingPanel,
  Legend,
  LensBar,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  type LegendItem,
  type LensOption,
  type TodayItem,
} from '@x10/shared/ui';

import { DispatchCompass, type CompassLens } from '../compass/DispatchCompass';
import { DISPATCH_CONFIG } from '../domain/config';
import { confirmHomeSafe, loadDispatch } from '../domain/dispatch';
import { allocateVouchers, evaluateSafeArrivals, filterRequestsForRole } from '../domain/rules';
import type { Schema } from '../model';

const LENSES: LensOption<CompassLens>[] = [
  { value: 'waiting', label: 'Waiting', swatch: 'var(--accent-9)' },
  { value: 'load', label: 'Trip load', swatch: 'var(--info-solid)' },
  { value: 'voucher', label: 'Vouchers', swatch: 'var(--warn-solid)' },
  { value: 'arrival', label: 'Safe arrival', swatch: 'var(--ok-solid)' },
  { value: 'time', label: 'Departure time', swatch: 'var(--gray-9)' },
];

const ROLES = [
  { value: 'dispatcher' as const, label: 'Dispatcher' },
  { value: 'rider' as const, label: 'Rider' },
];

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<CompassLens>('arrival');
  const [roleView, setRoleView] = useState<'dispatcher' | 'rider'>(me.isAdmin ? 'dispatcher' : 'rider');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const effectiveRole: 'dispatcher' | 'rider' = me.isAdmin ? roleView : 'rider';

  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );
  usePolling(state.reload, 5000);

  const now = useMemo(() => new Date(), [state.data]);

  const legendItems: LegendItem[] = [
    { label: 'Shuttle spoke / capsule', color: 'var(--accent-9)', shape: 'line' },
    { label: 'Voucher arc / overdue pulse', color: 'var(--warn-solid)', shape: 'ring' },
    { label: 'Confirmed home safe', color: 'var(--ok-solid)', shape: 'dot' },
  ];

  async function handleConfirmMyHome(requestId: string) {
    setConfirming(true);
    try {
      await confirmHomeSafe(store, me, requestId);
      await state.reload();
    } finally {
      setConfirming(false);
    }
  }

  return (
    <AppShell immersive>
      <DataState
        state={state}
        isEmpty={(d) => !d.plan}
        empty={<EmptyState title="No night plan loaded" />}
      >
        {(data) => {
          const plan = data.plan!;
          const { zones, requests, trips } = data;
          const zoneMap = new Map(zones.map((z) => [z.id, z]));
          const arrivals = evaluateSafeArrivals(requests, trips, zones, now);
          const vouchers = allocateVouchers(requests, zones, plan);
          const overdue = arrivals.filter((a) => a.state === 'overdue');
          const highLoadTrips = trips.filter((t) => {
            const count = requests.filter((r) => r.tripId === t.id && r.status !== 'cancelled').length;
            return count / plan.seatsPerShuttle >= DISPATCH_CONFIG.HIGH_LOAD_RATIO;
          });

          const scopedRequests = filterRequestsForRole(requests, effectiveRole, me.sub);
          const myRequest = requests.find((r) => r.riderSub === me.sub && r.status !== 'cancelled') ?? null;

          const today: TodayItem[] = [];
          if (effectiveRole === 'rider') {
            if (myRequest) {
              const z = zoneMap.get(myRequest.zoneId);
              today.push({
                id: myRequest.id,
                title: `Your ride to ${z?.name ?? 'destination'}`,
                value: myRequest.status,
                meta: `${myRequest.mode} · leave after ${fmtTime(myRequest.leaveAfter)}`,
                severity: myRequest.status === 'home' ? 'ok' : 'info',
              });
            }
          } else {
            for (const o of overdue.slice(0, 3)) {
              const z = zoneMap.get(o.zoneId);
              today.push({
                id: o.zoneId,
                title: `${o.riderName} overdue`,
                value: `+${o.minutesPastEta}m`,
                meta: z ? `${z.line} · ${z.name}` : 'Unconfirmed',
                severity: 'warn',
              });
            }
            if (vouchers.waitlisted.length > 0) {
              today.push({
                id: vouchers.waitlisted[0].id,
                title: `${vouchers.waitlisted.length} voucher riders waitlisted`,
                value: `$${vouchers.shortfall}`,
                meta: `$${vouchers.remainingBudget} budget left`,
                severity: 'warn',
              });
            }
            if (highLoadTrips.length > 0) {
              today.push({
                id: highLoadTrips[0].id,
                title: `${highLoadTrips.length} trips over 90% full`,
                meta: `${highLoadTrips[0].line} at ${fmtTime(highLoadTrips[0].departsAt)}`,
                severity: 'info',
              });
            }
          }

          return (
            <StagePage
              label="Dispatch compass"
              view={view}
              title="Dispatch compass"
              meta={`${trips.length} trips · ${overdue.length} overdue · $${vouchers.remainingBudget} voucher budget left`}
              breadcrumb={[{ label: plan.planName, onClick: () => setFocusId(null) }]}
              topRight={<ViewToggle value={view} onChange={setView} stageLabel="Compass" glass={view === 'stage'} />}
              lenses={<LensBar lenses={LENSES} value={lens} onChange={setLens} />}
              legend={<Legend title="Compass key" items={legendItems} collapsible />}
              bottomRight={
                me.isAdmin ? (
                  <ViewAsSwitch options={ROLES} value={effectiveRole} onChange={setRoleView} />
                ) : undefined
              }
              side={
                <TodayPanel
                  bare
                  items={today.slice(0, 5)}
                  activeId={focusId}
                  onSelect={(item) => setFocusId(item.id)}
                />
              }
              sideCount={Math.min(today.length, 5)}
              stage={
                <div className="relative h-full w-[calc(100%-var(--side-w,0px))]">
                  <DispatchCompass
                    plan={plan}
                    zones={zones}
                    requests={requests}
                    trips={trips}
                    lens={lens}
                    roleView={effectiveRole}
                    riderSub={me.sub}
                    focusId={focusId}
                    onFocus={setFocusId}
                    now={now}
                  />
                  {effectiveRole === 'rider' && myRequest && myRequest.status !== 'home' && (
                    <div className="pointer-events-auto absolute bottom-20 left-4 z-20">
                      <FloatingPanel>
                        <div className="flex items-center gap-3">
                          <div className="text-sm">
                            <div className="font-medium text-fg">{myRequest.riderName}</div>
                            <div className="text-xs text-muted">
                              {zoneMap.get(myRequest.zoneId)?.name ?? 'Zone'} · {myRequest.mode}
                            </div>
                          </div>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleConfirmMyHome(myRequest.id)}
                            disabled={confirming}
                          >
                            {confirming ? 'Saving…' : "I'm home safe"}
                          </Button>
                        </div>
                      </FloatingPanel>
                    </div>
                  )}
                </div>
              }
              list={
                <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Rider</Th>
                          <Th>Zone</Th>
                          <Th>Mode</Th>
                          <Th>Leave after</Th>
                          <Th>Status</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {scopedRequests.map((req) => {
                          const zone = zoneMap.get(req.zoneId);
                          const arr = arrivals.find((a) => a.requestId === req.id);
                          return (
                            <Tr key={req.id}>
                              <Td className="font-medium">{req.riderName}</Td>
                              <Td>{zone ? `${zone.line} · ${zone.name}` : '—'}</Td>
                              <Td>{req.mode}</Td>
                              <Td numeric>{fmtTime(req.leaveAfter)}</Td>
                              <Td>
                                <Badge
                                  tone={
                                    arr?.state === 'overdue'
                                      ? 'warn'
                                      : arr?.state === 'home'
                                        ? 'ok'
                                        : 'neutral'
                                  }
                                >
                                  {arr?.state === 'overdue' ? `Overdue (+${arr.minutesPastEta}m)` : req.status}
                                </Badge>
                              </Td>
                            </Tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  </TableWrap>
                </div>
              }
            />
          );
        }}
      </DataState>
    </AppShell>
  );
}
