import { type RawTask, type Task, toTask } from './aggregate';

export interface Category {
  id: number;
  name: string;
  archived: boolean;
}

/** GraphQL lives on the same origin: nginx (and the Vite dev proxy) route /graphql. */
async function graphql<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) throw new Error(`Сервер ответил ${response.status}`);
  const body = await response.json();
  if (body.errors?.length) throw new Error(body.errors[0].message ?? 'Ошибка запроса');
  return body.data as T;
}

const TASKS = `query Tasks($start: String!, $end: String!, $userId: Int, $search: String) {
  tasksInPeriod(startDate: $start, endDate: $end, userId: $userId, search: $search) {
    id description startTimestamp finishTimestamp categoryId category { id name }
  }
}`;

const CATEGORIES = `query Categories($userId: Int) {
  categories(includeArchived: true, userId: $userId) { id name archived }
}`;

/** Tasks started from the first day 00:00 to the last day 23:59:59. */
export async function fetchTasks(
  first: string, last: string, opts: { userId?: number; search?: string; signal?: AbortSignal } = {},
): Promise<Task[]> {
  const data = await graphql<{ tasksInPeriod: RawTask[] }>(TASKS, {
    start: first, end: `${last} 23:59:59`, userId: opts.userId ?? null, search: opts.search || null,
  }, opts.signal);
  return data.tasksInPeriod.map(toTask);
}

export async function fetchCategories(userId?: number, signal?: AbortSignal): Promise<Category[]> {
  const data = await graphql<{ categories: Category[] }>(CATEGORIES, { userId: userId ?? null }, signal);
  return data.categories;
}
