/**
 * Domain constants and thresholds for Home Safe (Day 5.3).
 */
export const DISPATCH_CONFIG = {
  /** Maximum minutes after the first rider in a batch to group into the same shuttle trip. */
  BATCH_WINDOW_MIN: 20,
  /** Maximum in-vehicle ride time in minutes from the first stop to a rider's stop. */
  MAX_RIDE_MIN: 45,
  /** Default ETA offset in minutes for taxi voucher trips. */
  VOUCHER_ETA_MIN: 25,
  /** Hour (24h local) after which walk-buddy requests require a partner in the same zone. */
  BUDDY_AFTER_HOUR: 22,
  /** Maximum departure time difference in minutes for two walk-buddy riders to pair up. */
  BUDDY_WINDOW_MIN: 15,
  /** Grace period in minutes after ETA before an unconfirmed rider escalates to overdue. */
  CHECKIN_GRACE_MIN: 30,
  /** Load ratio threshold above which a trip is flagged as high-load in Today. */
  HIGH_LOAD_RATIO: 0.9,
  /** Minimum minutes between a driver's trip and any other trip they ride on. */
  DRIVER_CONFLICT_WINDOW_MIN: 60,
  /** Travel-time ring intervals (minutes) on the dispatch compass. */
  COMPASS_RINGS_MIN: [15, 30, 45] as const,
} as const;
