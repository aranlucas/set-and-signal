export type RecoveryDay = {
  date: string;
  sleepSeconds: number | null;
  hrvMs: number | null;
  restingHeartRate: number | null;
};

export type RecoveryRange = {
  availability: "available" | "not_received" | "permission_denied";
  days: RecoveryDay[];
};
