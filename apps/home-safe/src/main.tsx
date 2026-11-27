import { mountApp } from '@x10/shared/runtime';
import { Bus, CarTaxiFront, CheckCircle2, Compass, Info, PlusCircle, Radio } from 'lucide-react';
import type { ReactNode } from 'react';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons: Record<string, ReactNode> = {
  '/': <Compass />,
  '/timetable': <Bus />,
  '/taxi-rank': <CarTaxiFront />,
  '/board': <Radio />,
  '/request': <PlusCircle />,
  '/checkin': <CheckCircle2 />,
  '/about': <Info />,
};

const nav = config.nav.map((item) => ({
  ...item,
  icon: icons[item.to],
}));

mountApp({ ...config, nav }, <App />);
