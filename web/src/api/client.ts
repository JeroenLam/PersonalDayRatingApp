import type { BooleanStatsResponse } from '@shared/booleanStats';
import type { InsightsResponse } from '@shared/insights';
import type { OrderItem } from '@shared/layout';
import type { SearchResponse } from '@shared/search';
import type { PeriodReportResponse, ReportPeriod, WeekdayAveragesResponse } from '@shared/reports';
import type { PrintReportResponse } from '@shared/printReport';
import type {
  AuthStatus,
  Category,
  CategoryGroup,
  CategoryUsage,
  DayResponse,
  EntryValue,
  HistoryResponse,
  NotificationSettings,
  PushDevice,
  PushResult,
  Reminder,
  SettingsResponse,
  TagOption,
  StatsResponse,
  SummaryResponse,
  ValuesResponse,
} from '@shared/types';
import type { Goal, GoalCreateInput, GoalProgressResponse, GoalUpdateInput } from '@shared/goals';
import type { CategoryCreateInput, CategoryUpdateInput, ReminderCreateInput, ReminderUpdateInput } from '@shared/validation';

/** Fired on any 401 so the app can show the login screen. */
export const UNAUTHORIZED_EVENT = 'diary:unauthorized';
/** Fired on 403 `password_change_required`: the default password must be changed first. */
export const PASSWORD_CHANGE_EVENT = 'diary:password-change-required';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network_error', 'Cannot reach the server');
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    if (res.status === 401 && data.error === 'unauthorized') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    if (res.status === 403 && data.error === 'password_change_required') {
      window.dispatchEvent(new Event(PASSWORD_CHANGE_EVENT));
    }
    throw new ApiError(
      res.status,
      String(data.error ?? 'error'),
      String(data.message ?? `Request failed (${res.status})`),
      data,
    );
  }
  return data as T;
}

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? '?' + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString() : '';
};

export const api = {
  // Auth
  authStatus: () => request<AuthStatus>('GET', '/api/auth/status'),
  login: (password: string) => request<AuthStatus>('POST', '/api/auth/login', { password }),
  logout: () => request<{ ok: true }>('POST', '/api/auth/logout'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: true }>('POST', '/api/auth/password', { currentPassword, newPassword }),

  // Categories
  categories: () => request<Category[]>('GET', '/api/categories?includeArchived=true'),
  createCategory: (input: CategoryCreateInput) => request<Category>('POST', '/api/categories', input),
  updateCategory: (id: number, input: CategoryUpdateInput) =>
    request<{ category: Category; outOfRangeCount: number }>('PATCH', `/api/categories/${id}`, input),
  categoryUsage: (id: number, range?: { min: number; max: number }) =>
    request<CategoryUsage>('GET', `/api/categories/${id}/usage${qs({ min: range?.min, max: range?.max })}`),
  addTagOption: (categoryId: number, name: string) =>
    request<TagOption>('POST', `/api/categories/${categoryId}/options`, { name }),
  archiveCategory: (id: number) => request<Category>('POST', `/api/categories/${id}/archive`),
  restoreCategory: (id: number) => request<Category>('POST', `/api/categories/${id}/restore`),
  deleteCategory: (id: number, confirm = false) =>
    request<{ deletedValues: number }>('DELETE', `/api/categories/${id}${qs({ confirm: confirm || undefined })}`),

  // Groups
  groups: () => request<CategoryGroup[]>('GET', '/api/groups'),
  createGroup: (name: string) => request<CategoryGroup>('POST', '/api/groups', { name }),
  renameGroup: (id: number, name: string) => request<CategoryGroup>('PATCH', `/api/groups/${id}`, { name }),
  setGroupFullWidth: (id: number, fullWidth: boolean) =>
    request<CategoryGroup>('PATCH', `/api/groups/${id}`, { fullWidth }),
  deleteGroup: (id: number) => request<{ ungroupedCategories: number }>('DELETE', `/api/groups/${id}`),
  /** Reorder one level: every top-level item, or every category of one group. */
  reorder: (items: OrderItem[]) => request<{ ok: true }>('PUT', '/api/order', { items }),

  // Days
  day: (date: string) => request<DayResponse>('GET', `/api/days/${date}`),
  setValue: (date: string, categoryId: number, value: EntryValue) =>
    request<{ date: string; categoryId: number; value: EntryValue }>(
      'PUT',
      `/api/days/${date}/values/${categoryId}`,
      { value },
    ),
  history: (q: { from?: string; to?: string; categoryId?: number; before?: string; limit?: number } = {}) =>
    request<HistoryResponse>('GET', `/api/days${qs(q)}`),
  values: (categoryId: number, from: string, to: string) =>
    request<ValuesResponse>('GET', `/api/values${qs({ categoryId, from, to })}`),
  search: (q: { q: string; categoryId?: number; from?: string; to?: string; offset?: number; limit?: number }) =>
    request<SearchResponse>('GET', `/api/search${qs(q)}`),

  // Summary, settings, stats
  summary: (today: string) => request<SummaryResponse>('GET', `/api/summary${qs({ today })}`),
  settings: () => request<SettingsResponse>('GET', '/api/settings'),
  setTrackingStart: (date: string | null) =>
    request<SettingsResponse>('PUT', '/api/settings/tracking-start', { date }),
  stats: (today: string) => request<StatsResponse>('GET', `/api/stats${qs({ today })}`),
  booleanStats: (from: string, to: string) =>
    request<BooleanStatsResponse>('GET', `/api/stats/booleans${qs({ from, to })}`),

  // Reports
  weekdayAverages: (from: string, to: string) =>
    request<WeekdayAveragesResponse>('GET', `/api/reports/weekdays${qs({ from, to })}`),
  periodReport: (period: ReportPeriod, date: string, today: string) =>
    request<PeriodReportResponse>('GET', `/api/reports/period${qs({ period, date, today })}`),
  insights: (from: string | null, to: string) =>
    request<InsightsResponse>('GET', `/api/insights${qs({ from, to })}`),
  printReport: (from: string, to: string) =>
    request<PrintReportResponse>('GET', `/api/print-report${qs({ from, to })}`),

  // Notifications
  notifications: () => request<NotificationSettings>('GET', '/api/notifications'),
  setTimeZone: (timeZone: string) => request<{ timeZone: string }>('PUT', '/api/notifications/time-zone', { timeZone }),
  addDevice: (subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, label: string) =>
    request<PushDevice>('POST', '/api/notifications/devices', { ...subscription, label }),
  removeDeviceByEndpoint: (endpoint: string) =>
    request<{ removed: number }>('POST', '/api/notifications/devices/remove', { endpoint }),
  removeDevice: (id: number) => request<void>('DELETE', `/api/notifications/devices/${id}`),
  testNotification: () => request<PushResult>('POST', '/api/notifications/test'),
  createReminder: (input: ReminderCreateInput) => request<Reminder>('POST', '/api/reminders', input),
  updateReminder: (id: number, input: ReminderUpdateInput) => request<Reminder>('PUT', `/api/reminders/${id}`, input),
  deleteReminder: (id: number) => request<void>('DELETE', `/api/reminders/${id}`),

  // Goals
  goals: () => request<Goal[]>('GET', '/api/goals'),
  goalProgress: (date?: string) => request<GoalProgressResponse>('GET', `/api/goals/progress${qs({ date })}`),
  createGoal: (input: GoalCreateInput) => request<Goal>('POST', '/api/goals', input),
  updateGoal: (id: number, input: GoalUpdateInput) => request<Goal>('PATCH', `/api/goals/${id}`, input),
  archiveGoal: (id: number) => request<Goal>('POST', `/api/goals/${id}/archive`),
  restoreGoal: (id: number) => request<Goal>('POST', `/api/goals/${id}/restore`),
  deleteGoal: (id: number) => request<void>('DELETE', `/api/goals/${id}`),
};
