
export interface User {
  id: string;
  name: string;
  color: string; // Tailwind text color class for the name
  pin: string;
  defaultPin: string; // The pin to revert to when reset
}

export interface Reservation {
  date: string; // YYYY-MM-DD
  userId: string;
  timestamp: number;
}

export interface DaySlot {
  date: string; // YYYY-MM-DD
  dayName: string; // e.g. "今天 (Today)"
  formattedDate: string; // e.g. "12月6日 · 周六"
  reservation?: Reservation;
}

export const DEFAULT_USERS: User[] = [
  { id: 'master', name: 'Master Room', color: 'text-indigo-600', pin: '1111', defaultPin: '1111' },
  { id: 'danny', name: 'Room (Danny)', color: 'text-blue-600', pin: '2222', defaultPin: '2222' },
  { id: 'cheng', name: 'Room (Cheng & Yx)', color: 'text-pink-600', pin: '3333', defaultPin: '3333' },
];

export const LOCAL_STORAGE_KEY = '79A_LAUNDRY_RESERVATIONS_V2';
export const USERS_STORAGE_KEY = '79A_LAUNDRY_USERS_V1';
export const APP_TITLE_STORAGE_KEY = '79A_LAUNDRY_TITLE_V1';
