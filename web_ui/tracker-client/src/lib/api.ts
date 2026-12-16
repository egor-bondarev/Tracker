import { type RawTask, type Task, toTask } from './aggregate';

export interface Category {
  id: number;
  name: string;
  archived: boolean;
  /** Tasks in the category over all time. */
  taskCount: number;
}

export interface User {
  id: number;
  name: string;
}

/** The server refused the token: it is missing, wrong, or was replaced. */
export class AuthError extends Error {}

/** GraphQL lives on the same origin: nginx (and the Vite dev proxy) route /graphql. */
export async function graphql<T>(
  token: string, query: string, variables: Record<string, unknown>, signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  const errors: { message?: string; extensions?: { code?: string } }[] = body.errors ?? [];
  if (errors.some((e) => e.extensions?.code === 'UNAUTHENTICATED')) throw new AuthError('Invalid token');
  if (errors.length) throw new Error(errors[0].message ?? 'GraphQL error');
  return body.data as T;
}

const ME = 'query Me { me { id name } }';

const TASKS = `query Tasks($start: String!, $end: String!, $search: String) {
  tasksInPeriod(startDate: $start, endDate: $end, search: $search) {
    id description startTimestamp finishTimestamp categoryId category { id name }
  }
}`;

const CATEGORIES = 'query Categories { categories(includeArchived: true) { id name archived taskCount } }';

/** The token's owner; AuthError when the server does not accept the token. */
export async function fetchMe(token: string, signal?: AbortSignal): Promise<User> {
  const data = await graphql<{ me: User }>(token, ME, {}, signal);
  return data.me;
}

/** The user's tasks started from the first day 00:00 to the last day 23:59:59. */
export async function fetchTasks(
  token: string, first: string, last: string, opts: { search?: string; signal?: AbortSignal } = {},
): Promise<Task[]> {
  const data = await graphql<{ tasksInPeriod: RawTask[] }>(token, TASKS, {
    start: first, end: `${last} 23:59:59`, search: opts.search || null,
  }, opts.signal);
  return data.tasksInPeriod.map(toTask);
}

export async function fetchCategories(token: string, signal?: AbortSignal): Promise<Category[]> {
  const data = await graphql<{ categories: Category[] }>(token, CATEGORIES, {}, signal);
  return data.categories;
}

/** What happens to a deleted category's tasks: moved to another category, or left without one. */
export type TasksFate = { moveTo: number } | 'detach';

export async function deleteCategory(token: string, id: number, fate?: TasksFate): Promise<void> {
  const params = new URLSearchParams();
  if (fate === 'detach') params.set('detach_tasks', 'true');
  else if (fate) params.set('move_to', String(fate.moveTo));
  const query = params.size ? `?${params}` : '';
  await record(token, 'DELETE', `/api/categories/${id}${query}`);
}

/** Fields to change, named as the record API expects them. */
export interface TaskChanges {
  description?: string;
  category_id?: number | null;
  start_timestamp?: string;
  finish_timestamp?: string;
}

export async function updateTask(token: string, id: number, changes: TaskChanges): Promise<void> {
  await record(token, 'PATCH', `/api/tasks/${id}`, changes);
}

/** Calls the record API, which nginx serves on the same origin under /api. */
async function record(token: string, method: string, url: string, body?: unknown): Promise<void> {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) throw new AuthError('Invalid token');
  if (!response.ok) {
    const answer = await response.json().catch(() => null);
    const detail = typeof answer?.detail === 'string' ? answer.detail : '';
    throw new Error(detail || `HTTP ${response.status}`);
  }
}
