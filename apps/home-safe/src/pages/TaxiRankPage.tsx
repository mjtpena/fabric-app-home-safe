import { useCallback } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import { Badge, DataState, EmptyState, PageHeader, Section, Stat, StatStrip, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { loadDispatch } from '../domain/dispatch';
import { allocateVouchers } from '../domain/rules';
import type { Schema } from '../model';

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function TaxiRankPage() {
  const { store } = useApp<Schema>();
  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );
  usePolling(state.reload, 5000);

  return (
    <AppShell>
      <PageHeader title="Taxi rank" />
      <DataState state={state} isEmpty={(d) => !d.plan} empty={<EmptyState title="No voucher queue" />}>
        {(data) => {
          const plan = data.plan!;
          const alloc = allocateVouchers(data.requests, data.zones, plan);
          const zoneMap = new Map(data.zones.map((z) => [z.id, z]));

          return (
            <div className="space-y-6">
              <StatStrip>
                <Stat label="Voucher budget" value={`$${plan.voucherBudget}`} />
                <Stat label="Allocated" value={`${alloc.allocated.length} ($${alloc.spent})`} />
                <Stat label="Waitlisted" value={String(alloc.waitlisted.length)} />
                <Stat label="Shortfall" value={`$${alloc.shortfall}`} />
              </StatStrip>

              <Section title="Voucher queue (priority order)">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th numeric>#</Th>
                        <Th>Rider</Th>
                        <Th>Zone</Th>
                        <Th>Leave after</Th>
                        <Th>Access note</Th>
                        <Th>Allocation</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {[...alloc.allocated, ...alloc.waitlisted].map((req, idx) => {
                        const isAllocated = idx < alloc.allocated.length;
                        const zone = zoneMap.get(req.zoneId);
                        return (
                          <Tr key={req.id}>
                            <Td numeric>{idx + 1}</Td>
                            <Td className="font-medium">{req.riderName}</Td>
                            <Td>{zone?.name ?? '—'}</Td>
                            <Td numeric>{fmtTime(req.leaveAfter)}</Td>
                            <Td className="text-muted">{req.accessNote ?? '—'}</Td>
                            <Td>
                              <Badge tone={isAllocated ? 'ok' : 'warn'}>
                                {isAllocated ? `Voucher ($${plan.voucherCap})` : 'Waitlisted'}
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
