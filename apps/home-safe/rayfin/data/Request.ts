import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.riderSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.riderSub),
  exclude: ['riderSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.riderSub) })
export class Request {
  @uuid() id!: string;
  @uuid() planId!: string;
  @text({ max: 64 }) riderSub!: string;
  @text({ max: 100 }) riderName!: string;
  @uuid() zoneId!: string;
  @date() leaveAfter!: Date;
  @set('shuttle', 'voucher', 'walk-buddy', 'driver', 'none')
  mode!: 'shuttle' | 'voucher' | 'walk-buddy' | 'driver' | 'none';
  @set('requested', 'assigned', 'waitlisted', 'boarded', 'home', 'cancelled')
  status!: 'requested' | 'assigned' | 'waitlisted' | 'boarded' | 'home' | 'cancelled';
  @uuid({ optional: true }) tripId?: string;
  @text({ max: 200, optional: true }) accessNote?: string;
  @date({ optional: true }) homeAt?: Date;
  @text({ max: 64, optional: true }) buddySub?: string;
}
