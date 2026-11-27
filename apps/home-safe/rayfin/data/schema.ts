import { AppMarker } from './AppMarker.js';
import { NightPlan } from './NightPlan.js';
import { Person } from './Person.js';
import { Request } from './Request.js';
import { Trip } from './Trip.js';
import { Zone } from './Zone.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  NightPlan: NightPlan;
  Zone: Zone;
  Request: Request;
  Trip: Trip;
};

export const schema = [Person, AppMarker, NightPlan, Zone, Request, Trip];
