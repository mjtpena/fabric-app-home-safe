import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.dispatcherSub),
  exclude: ['dispatcherSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
export class Trip {
  @uuid() id!: string;
  @uuid() planId!: string;
  @text({ max: 20 }) line!: string;
  @date() departsAt!: Date;
  @text({ max: 64, optional: true }) driverSub?: string;
  @text({ max: 100 }) driverName!: string;
  @set('planned', 'rolling', 'done')
  status!: 'planned' | 'rolling' | 'done';
  @text({ max: 64 }) dispatcherSub!: string;
}
