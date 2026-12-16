import { DayOfWeekKey } from '../types/planner';

const DAY_KEYS: DayOfWeekKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function getTodayISO(): string {
  const now = new Date();
  return formatDateISO(now);
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function getDayOfWeekKey(iso: string): DayOfWeekKey {
  const dt = parseISODate(iso);
  return DAY_KEYS[dt.getDay()];
}

export function formatDisplayDate(iso: string): string {
  const dt = parseISODate(iso);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const dt = parseISODate(iso);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function addHoursToTime(startHHMM: string, hoursToAdd: number): string {
  const [hh, mm] = startHHMM.split(':').map(Number);
  const totalMinutes = (hh || 0) * 60 + (mm || 0) + Math.round(hoursToAdd * 60);
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const outH = String(Math.floor(clamped / 60)).padStart(2, '0');
  const outM = String(clamped % 60).padStart(2, '0');
  return `${outH}:${outM}`;
}

export function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}

export function listDatesBetween(startISO: string, endISO: string): string[] {
  if (startISO > endISO) return [];
  const dates: string[] = [];
  let cursor = startISO;
  let guard = 0;
  while (cursor <= endISO && guard < 365) {
    dates.push(cursor);
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return dates;
}
