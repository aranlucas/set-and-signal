import type { Weekday } from "./types";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const weekdayOf = (date: Date): Weekday => WEEKDAYS[date.getDay()] ?? 0;

export const weekdayFromNumber = (value: number): Weekday | null =>
  WEEKDAYS.find((weekday) => weekday === value) ?? null;

export const isoOf = (date: Date): string =>
  date.getFullYear() +
  "-" +
  String(date.getMonth() + 1).padStart(2, "0") +
  "-" +
  String(date.getDate()).padStart(2, "0");

export const todayISO = () => isoOf(new Date());
