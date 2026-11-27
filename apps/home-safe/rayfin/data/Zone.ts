import { entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.dispatcherSub),
  exclude: ['dispatcherSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.dispatcherSub) })
export class Zone {
  @uuid() id!: string;
  @uuid() planId!: string;
  @text({ max: 20 }) line!: string;
  @text({ min: 3, max: 40 }) name!: string;
  @int() stopOrder!: number;
  @int() minutesFromPrev!: number;
  @int() drawX!: number;
  @int() drawY!: number;
  @text({ max: 64 }) dispatcherSub!: string;
}
