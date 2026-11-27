import { date, decimal, entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.dispatcherSub),
  exclude: ['dispatcherSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
export class NightPlan {
  @uuid() id!: string;
  @text({ min: 3, max: 80 }) planName!: string;
  @date() partyEndsAt!: Date;
  @date() lastShuttleAt!: Date;
  @int() seatsPerShuttle!: number;
  @decimal() voucherBudget!: number;
  @decimal() voucherCap!: number;
  @text({ max: 64 }) dispatcherSub!: string;
}
