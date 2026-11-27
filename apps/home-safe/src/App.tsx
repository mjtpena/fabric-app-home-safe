import { Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { BoardPage } from './pages/BoardPage';
import { CheckinPage } from './pages/CheckinPage';
import { HomePage } from './pages/HomePage';
import { RequestPage } from './pages/RequestPage';
import { TaxiRankPage } from './pages/TaxiRankPage';
import { TimetablePage } from './pages/TimetablePage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/timetable" element={<TimetablePage />} />
      <Route path="/taxi-rank" element={<TaxiRankPage />} />
      <Route path="/board" element={<BoardPage />} />
      <Route path="/request" element={<RequestPage />} />
      <Route path="/checkin" element={<CheckinPage />} />
      <Route path="/about" element={<AboutPage />} />
    </Routes>
  );
}
