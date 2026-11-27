/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-admin', name: 'Alex Rivera', email: 'alex@example.com', isAdmin: true, role: 'Dispatcher' },
  { sub: 'demo-rider', name: 'Sam Taylor', email: 'sam@example.com', isAdmin: false, role: 'Rider' },
  { sub: 'demo-driver', name: 'Devon Brooks', email: 'devon@example.com', isAdmin: false, role: 'Driver' },
];

export const config: AppConfig<Schema> = {
  appId: 'home-safe',
  title: 'Home Safe',
  tagline: 'Safe-ride dispatch & duty-of-care compass',
  accent: 'jade',
  logoPaths: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20Z',
    'M12 6v2M12 16v2M6 12h2M16 12h2',
    'M15.5 8.5L13 13l-4.5 2.5L11 11l4.5-2.5Z',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Compass', end: true },
    { to: '/timetable', label: 'Timetable' },
    { to: '/taxi-rank', label: 'Taxi rank' },
    { to: '/board', label: "Dispatcher's board" },
    { to: '/request', label: 'Request a ride' },
    { to: '/checkin', label: 'Text me when home' },
    { to: '/about', label: 'About' },
  ],
};
