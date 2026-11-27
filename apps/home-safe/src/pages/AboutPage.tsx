import { AppShell } from '@x10/shared/runtime';
import { Callout, PageHeader, Section } from '@x10/shared/ui';

import { DISPATCH_CONFIG } from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <PageHeader title="About Home Safe" />
      <div className="max-w-3xl space-y-6 text-sm leading-relaxed text-fg">
        <Section title="What it solves">
          <p>
            After a work party, a static shuttle sign-up sheet does not show who rides when, how many taxi vouchers the
            budget covers, or whether everyone actually arrived home. Home Safe batches riders into shuttle departures
            along fixed lines, allocates taxi vouchers in priority order, pairs walk-home buddies, and tracks safe-arrival
            confirmations.
          </p>
        </Section>

        <Section title="Dispatch rules & thresholds">
          <ul className="list-disc space-y-1.5 pl-5 text-muted">
            <li>
              <strong>Shuttle batching:</strong> riders on the same line are grouped within{' '}
              <code>{DISPATCH_CONFIG.BATCH_WINDOW_MIN} min</code> up to shuttle seat capacity and a maximum in-vehicle
              ride time of <code>{DISPATCH_CONFIG.MAX_RIDE_MIN} min</code>.
            </li>
            <li>
              <strong>Taxi vouchers:</strong> allocated within the night&apos;s voucher budget, prioritising after-midnight
              departures, solo travellers, and accessibility notes. Default voucher ETA is{' '}
              <code>+{DISPATCH_CONFIG.VOUCHER_ETA_MIN} min</code>.
            </li>
            <li>
              <strong>Walk-home buddy rule:</strong> after <code>{DISPATCH_CONFIG.BUDDY_AFTER_HOUR}:00</code>, a walk-buddy
              request requires a partner in the same zone within <code>{DISPATCH_CONFIG.BUDDY_WINDOW_MIN} min</code>, or
              it is flagged alone and offered a shuttle or voucher.
            </li>
            <li>
              <strong>Safe-arrival escalation:</strong> riders without confirmation within{' '}
              <code>{DISPATCH_CONFIG.CHECKIN_GRACE_MIN} min</code> of their ETA escalate to the dispatcher and pulse amber
              on the compass.
            </li>
            <li>
              <strong>Designated drivers:</strong> drivers cannot hold a shuttle seat or voucher, and trip drivers cannot
              ride on another trip departing within <code>{DISPATCH_CONFIG.DRIVER_CONFLICT_WINDOW_MIN} min</code>.
            </li>
          </ul>
        </Section>

        <Callout tone="neutral" title="Duty-of-care support only">
          Home Safe supports event transport coordination and check-in tracking. It is not an emergency dispatch service
          or legal compliance advice.
        </Callout>
      </div>
    </AppShell>
  );
}
