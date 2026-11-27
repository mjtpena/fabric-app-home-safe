import { useCallback, useState, type FormEvent } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Callout,
  DataState,
  EmptyState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  TextArea,
} from '@x10/shared/ui';

import { cancelRideRequest, createRideRequest, loadDispatch } from '../domain/dispatch';
import { evaluateWalkBuddies } from '../domain/rules';
import type { RideMode, Schema } from '../model';

export function RequestPage() {
  const { store, me } = useApp<Schema>();
  const state = useAsync(
    useCallback(() => loadDispatch(store), [store]),
    [store],
  );

  const [zoneId, setZoneId] = useState('');
  const [mode, setMode] = useState<RideMode>('shuttle');
  const [leaveTime, setLeaveTime] = useState('23:30');
  const [accessNote, setAccessNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function onSubmit(e: FormEvent, planId: string, partyEndsAt: string, fallbackZoneId: string) {
    e.preventDefault();
    setFormErr(null);
    setSavedMsg(null);
    setSubmitting(true);
    try {
      const targetZone = zoneId || fallbackZoneId;
      const base = new Date(partyEndsAt);
      const [hh, mm] = leaveTime.split(':').map(Number);
      const leaveDate = new Date(base);
      leaveDate.setHours(hh, mm, 0, 0);
      if (hh < 6 && base.getHours() >= 18) {
        leaveDate.setDate(leaveDate.getDate() + 1);
      }

      await createRideRequest(store, me, {
        planId,
        zoneId: targetZone,
        leaveAfter: leaveDate.toISOString(),
        mode,
        accessNote,
      });
      setAccessNote('');
      setSavedMsg('Ride request recorded.');
      await state.reload();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(id: string) {
    setFormErr(null);
    try {
      await cancelRideRequest(store, me, id);
      await state.reload();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <AppShell>
      <PageHeader title="Request a ride" />
      <DataState state={state} isEmpty={(d) => !d.plan} empty={<EmptyState title="No active night plan" />}>
        {(data) => {
          const plan = data.plan!;
          const myRequests = data.requests.filter((r) => r.riderSub === me.sub && r.status !== 'cancelled');
          const buddies = evaluateWalkBuddies(data.requests);
          const zoneMap = new Map(data.zones.map((z) => [z.id, z]));

          return (
            <div className="grid gap-6 lg:grid-cols-2">
              <Section title="New ride request">
                <form
                  onSubmit={(e) => onSubmit(e, plan.id, plan.partyEndsAt, data.zones[0]?.id ?? '')}
                  className="space-y-4"
                >
                  <InlineError error={formErr} />
                  {savedMsg && <Callout tone="ok" title={savedMsg} />}

                  <Field label="Destination zone" htmlFor="req-zone">
                    <Select
                      id="req-zone"
                      value={zoneId || data.zones[0]?.id || ''}
                      onChange={(e) => setZoneId(e.target.value)}
                    >
                      {data.zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.line} — {z.name}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Travel mode" htmlFor="req-mode">
                    <Select id="req-mode" value={mode} onChange={(e) => setMode(e.target.value as RideMode)}>
                      <option value="shuttle">Shuttle bus</option>
                      <option value="voucher">Taxi voucher</option>
                      <option value="walk-buddy">Walk-home buddy</option>
                      <option value="driver">Designated driver</option>
                    </Select>
                  </Field>

                  <Field label="Leave after (24h)" htmlFor="req-time">
                    <Input
                      id="req-time"
                      type="time"
                      value={leaveTime}
                      onChange={(e) => setLeaveTime(e.target.value)}
                      required
                    />
                  </Field>

                  <Field label="Accessibility or seat note" htmlFor="req-note">
                    <TextArea
                      id="req-note"
                      value={accessNote}
                      onChange={(e) => setAccessNote(e.target.value)}
                      placeholder="Optional: step-free taxi, front seat, quiet cabin..."
                      rows={3}
                    />
                  </Field>

                  <Button type="submit" variant="primary" disabled={submitting} className="min-h-[44px] w-full sm:w-auto">
                    {submitting ? 'Submitting…' : 'Submit request'}
                  </Button>
                </form>
              </Section>

              <Section title="Your active requests">
                {myRequests.length === 0 ? (
                  <p className="text-sm text-muted">No active ride requests for {me.displayName}.</p>
                ) : (
                  <div className="space-y-3">
                    {myRequests.map((req) => {
                      const buddy = buddies.find((b) => b.requestId === req.id);
                      const zone = zoneMap.get(req.zoneId);
                      return (
                        <div key={req.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-fg">{zone?.name ?? 'Zone'}</span>
                              <Badge tone={buddy?.isAlone ? 'warn' : req.status === 'home' ? 'ok' : 'info'}>
                                {buddy?.isAlone ? 'Alone — needs buddy' : req.status}
                              </Badge>
                            </div>
                            <div className="text-xs text-muted">
                              {req.mode} · leave after{' '}
                              {new Date(req.leaveAfter).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                            </div>
                          </div>
                          {req.status !== 'home' && (
                            <Button size="sm" variant="ghost" onClick={() => handleCancel(req.id)}>
                              Cancel
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>
            </div>
          );
        }}
      </DataState>
    </AppShell>
  );
}
