import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  appId: 'home-safe',
  title: 'Home Safe — Safe-Ride Dispatch',
  scenes: [
    {
      name: 'compass',
      path: '/',
      steps: [
        { say: 'The winter gala just wrapped, and everyone needs a safe way home.' },
        { say: 'Home Safe turns a static shuttle sign-up sheet into a live polar dispatch compass.' },
        { say: 'Three lantern spokes radiate from the venue doorway across 15, 30, and 45 minute rings.' },
        { say: 'Each zone sits at its real travel time, with waiting riders clustered around the stop.' },
        { say: 'Amber arcs on the west side show taxi vouchers branching off where shuttles cannot serve.' },
      ],
    },
    {
      name: 'lenses-and-today',
      path: '/',
      steps: [
        {
          say: 'Switch to the Trip load lens to spot shuttles running over ninety percent capacity.',
          act: async (page) => {
            await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Trip load/i }).click();
          },
        },
        {
          say: 'Switch to Vouchers to inspect who is covered by the budget and who is waitlisted.',
          act: async (page) => {
            await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Vouchers/i }).click();
          },
        },
        {
          say: 'In the Today panel, overdue riders past the thirty-minute grace period surface first.',
          act: async (page) => {
            await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Safe arrival/i }).click();
            await page.getByRole('button', { name: /overdue/i }).first().click();
          },
        },
        {
          say: 'Focusing an overdue rider highlights their station pulsing amber on the compass.',
        },
      ],
    },
    {
      name: 'view-as-rider',
      path: '/',
      steps: [
        {
          say: 'Use View as Rider to see the stripped-down view each guest gets on their phone.',
          act: async (page) => {
            await page.getByRole('radio', { name: 'Rider' }).click();
          },
        },
        {
          say: 'Riders see only their own stop, their assigned shuttle, and a one-tap confirmation button.',
        },
      ],
    },
    {
      name: 'taxi-rank',
      path: '/taxi-rank',
      steps: [
        { say: 'In the Taxi rank, vouchers are ranked after-midnight first, then solo riders and accessibility notes.' },
        { say: 'Spend never exceeds the budget, and the shortfall is shown in dollars right next to the waitlist.' },
      ],
    },
    {
      name: 'checkin',
      path: '/checkin',
      steps: [
        { say: 'On Text me when home, dispatchers can chase overdue riders and clear confirmations in one tap.' },
        { say: 'Every guest accounted for, every shuttle within forty-five minutes, and every dollar tracked.' },
      ],
    },
  ],
};
