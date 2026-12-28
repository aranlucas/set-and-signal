import { z } from "zod";

// Only the release matrix owns a disposable emulator for testing production IDs.
// All ordinary clearState calls must leave the installed training log alone.
const serial = z.string().optional().parse(process.env.E2E_DEVICE);

export const androidPackage =
  serial && /^emulator-\d+$/.test(serial) && process.env.FIVEFOLD_MATRIX_DEVICE === serial
    ? "app.fivefold.lifts"
    : "app.fivefold.lifts.qa";
