import { AuthError, OfflineError, RejectedError, type TrackerApi } from './api';
import { dropCategory, markSent, pendingTasks } from './queue';
import type { LocalTask } from './types';
import type { LocalState } from './types';

export interface SyncResult {
  sent: number;
  rejected: number;
  offline: boolean;
  /** The token is missing or refused: nothing more was sent and nothing was flagged. */
  unauthorized: boolean;
}

/**
 * Sends pending tasks oldest first. Stops at the first connection failure so the order is
 * kept; tasks the server rejects are flagged and skipped unless `retryRejected` is set
 * (manual sync). A refused token stops the run as well and leaves every task pending and
 * unflagged, so a wrong token never parks records. `getState`/`setState` let the window keep working (and stop a task)
 * while requests are in flight.
 */
// The record API's answer for a category that was deleted on the server.
const CATEGORY_GONE = /Category with id \d+ does not exist\./;

/** Sends the task; one whose category was deleted is sent again without it. Returns what was sent. */
async function send(api: TrackerApi, task: LocalTask, getState: () => LocalState,
  setState: (state: LocalState) => void): Promise<LocalTask> {
  try {
    await api.putTask(task);
    return task;
  } catch (error) {
    if (!(error instanceof RejectedError) || task.categoryId === null || !CATEGORY_GONE.test(error.message)) {
      throw error;
    }
    setState(dropCategory(getState(), task));
    const detached = { ...task, categoryId: null };
    await api.putTask(detached);
    return detached;
  }
}

export async function syncPending(
  api: TrackerApi,
  getState: () => LocalState,
  setState: (state: LocalState) => void,
  retryRejected = false,
): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, rejected: 0, offline: false, unauthorized: false };
  for (const task of pendingTasks(getState())) {
    if (task.rejected && !retryRejected) continue;
    try {
      const sent = await send(api, task, getState, setState);
      setState(markSent(getState(), sent));
      result.sent += 1;
    } catch (error) {
      if (error instanceof AuthError) {
        result.unauthorized = true;
        break;
      } else if (error instanceof RejectedError) {
        setState(markSent(getState(), task, error.message || 'Rejected by server'));
        result.rejected += 1;
      } else if (error instanceof OfflineError) {
        result.offline = true;
        break;
      } else {
        throw error;
      }
    }
  }
  return result;
}
