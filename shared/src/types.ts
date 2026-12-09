import type { Goal } from './goals';

/** Types shared by the API server and the web client. */

export const CATEGORY_KINDS = ['rating', 'boolean', 'text', 'tags'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** How a rating is entered: a row of number buttons or a slider. */
export const RATING_STYLES = ['buttons', 'slider'] as const;
export type RatingStyle = (typeof RATING_STYLES)[number];

/** One choice of a `tags` category, e.g. "gym" in Activities. */
export interface TagOption {
  id: number;
  name: string;
  /** Optional MDI icon name. */
  icon: string | null;
  /** Optional colour, one of `TAG_COLORS` (shared/colors.ts). */
  color: string | null;
  sortOrder: number;
  /** Archived options are hidden from the day page but keep their stored values. */
  archived: boolean;
}

export interface Category {
  id: number;
  name: string;
  /** MDI icon name, e.g. `mdi-sleep`. */
  icon: string;
  kind: CategoryKind;
  /** Rating only. */
  minValue: number | null;
  /** Rating only. */
  maxValue: number | null;
  /** Text only: example text shown in the empty field. */
  placeholder: string | null;
  /** Text only: the text category this one reflects on (previous day's value). */
  reflectsCategoryId: number | null;
  /** The group the category is shown in, or null for ungrouped. */
  groupId: number | null;
  /** Rating only: buttons or a slider. Ranges over 11 steps always use a slider. Other kinds: `buttons`. */
  ratingStyle: RatingStyle;
  /** Use the full width of its container (the day page or a full-width group) instead of half. */
  fullWidth: boolean;
  /** Must be filled in every day: reminders say which required ones are missing. */
  required: boolean;
  /** Tags only: the options to choose from, archived ones included, in display order. Other kinds: empty. */
  options: TagOption[];
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A user-defined group of categories, shown as one collapsible card. */
export interface CategoryGroup {
  id: number;
  name: string;
  /** Use the full width of the day page; its categories can then sit side by side. */
  fullWidth: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * A recorded value. `null` means "not recorded". Tags are an array of option
 * ids, sorted ascending and never empty when stored.
 */
export type EntryValue = number | boolean | string | number[] | null;
export type RecordedValue = Exclude<EntryValue, null>;

export interface Reflection {
  /** The date the reflected value belongs to (the previous day). */
  date: string;
  value: string | null;
}

export interface DayResponse {
  date: string;
  /** Keyed by category id, for every active category. */
  values: Record<string, EntryValue>;
  /** Keyed by the id of each active reflecting category. */
  reflections: Record<string, Reflection>;
}

export interface DaySummary {
  date: string;
  /** Only recorded values, keyed by category id. */
  values: Record<string, RecordedValue>;
}

export interface HistoryResponse {
  days: DaySummary[];
  /** Pass as `before` to fetch the next (older) page, or null when done. */
  nextBefore: string | null;
}

export interface SummaryResponse {
  trackingStartDate: string | null;
  /** True when no start date was set and the first recorded day is used. */
  trackingStartIsDefault: boolean;
  today: string;
  /** Days from the start date up to and including yesterday. */
  countedDays: number;
  filledDays: number;
  /** Newest first. */
  missingDates: string[];
  /** Whether today already has a value (today never counts as missing). */
  todayFilled: boolean;
}

export interface ValuePoint {
  date: string;
  value: RecordedValue;
}

export interface ValuesResponse {
  categoryId: number;
  from: string;
  to: string;
  points: ValuePoint[];
}

export interface PeriodAverage {
  days: number;
  average: number | null;
  count: number;
}

export interface StatsResponse {
  today: string;
  averages: { categoryId: number; periods: PeriodAverage[] }[];
}

export interface CategoryUsage {
  valueCount: number;
  /** Rating only: values outside the (proposed) range. */
  outOfRangeCount: number;
}

export interface SettingsResponse {
  trackingStartDate: string | null;
  /** `default`: the built-in password, which must be changed before use. */
  passwordSource: 'env' | 'app' | 'default' | null;
}

export interface AuthStatus {
  authenticated: boolean;
  passwordConfigured: boolean;
  /** Signed in with the built-in default password: only a password change is allowed. */
  mustChangePassword: boolean;
}

export interface ApiError {
  error: string;
  message: string;
}

/**
 * The JSON export file (`GET /api/export.json`). Meant for a future import.
 * Format 2 added tag list categories: `categories[].options` and tag values
 * as arrays of option ids. Format 1 files are format 2 files without tags.
 */
export interface ExportFile {
  format: 'day-rater-diary';
  formatVersion: 2;
  exportedAt: string;
  settings: { trackingStartDate: string | null };
  groups: CategoryGroup[];
  /** All categories, archived ones included (tag lists with their options). */
  categories: Category[];
  /** All goals, inactive ones included (format 2). */
  goals: Goal[];
  /** Every day with at least one value, oldest first. Keys of `values` are category ids. */
  days: { date: string; values: Record<string, RecordedValue> }[];
}

/** A daily reminder. `days` are weekdays, Monday first: 0 = Monday … 6 = Sunday. */
export interface Reminder {
  id: number;
  /** Local time as HH:MM (24 hours), in the time zone of the notification settings. */
  time: string;
  days: number[];
  /** Skip the reminder when that day already has a value. */
  onlyIfNotFilled: boolean;
  /** Notification text; null uses the default. */
  message: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A device (browser) that receives push notifications. */
export interface PushDevice {
  id: number;
  label: string;
  createdAt: string;
  lastSuccessAt: string | null;
}

export interface NotificationSettings {
  /** VAPID public key for PushManager.subscribe. */
  publicKey: string;
  /** IANA time zone the reminder times are in. */
  timeZone: string;
  reminders: Reminder[];
  devices: PushDevice[];
}

export interface PushResult {
  sent: number;
  failed: number;
  /** Devices removed because their push subscription has expired. */
  removed: number;
}
