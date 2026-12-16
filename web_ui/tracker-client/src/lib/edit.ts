/** Checks for the task edit form. Form times are datetime-local values, "YYYY-MM-DDTHH:MM". */

import { NO_CATEGORY, type Task } from './aggregate';
import type { TaskChanges } from './api';
import { formatTime } from './format';
import { isoDate } from './period';

export interface TaskForm {
  description: string;
  categoryKey: string;
  start: string;
  finish: string;
}

export type FormError = 'noDescription' | 'badTime' | 'finishBeforeStart';

/** Also the limits of the inputs; they stop a typed "26" from being saved as the year 0026. */
export const MIN_TIME = '2000-01-01T00:00';
export const MAX_TIME = '2099-12-31T23:59';

// Without seconds these compare as text in time order.
const toInput = (d: Date) => `${isoDate(d)}T${formatTime(d)}`;

export function formOf(task: Task): TaskForm {
  return {
    description: task.description,
    categoryKey: task.categoryKey,
    start: toInput(task.start),
    finish: task.finish ? toInput(task.finish) : '',
  };
}

export function isTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && value >= MIN_TIME && value <= MAX_TIME;
}

/** Only a running task may have no finish. */
export function checkForm(form: TaskForm, running: boolean): Partial<Record<keyof TaskForm, FormError>> {
  const errors: Partial<Record<keyof TaskForm, FormError>> = {};
  if (!form.description.trim()) errors.description = 'noDescription';
  if (!isTime(form.start)) errors.start = 'badTime';
  if (!isTime(form.finish) && !(running && !form.finish)) errors.finish = 'badTime';
  else if (form.finish && !errors.start && form.finish < form.start) errors.finish = 'finishBeforeStart';
  return errors;
}

/** The fields to send; empty when nothing was edited. */
export function changesOf(task: Task, form: TaskForm): TaskChanges {
  const before = formOf(task);
  const changes: TaskChanges = {};
  const description = form.description.trim();
  if (description !== before.description) changes.description = description;
  if (form.categoryKey !== before.categoryKey) {
    changes.category_id = form.categoryKey === NO_CATEGORY ? null : Number(form.categoryKey);
  }
  // Both go together: hidden seconds of the other one could put the finish before the start.
  if (form.start !== before.start || form.finish !== before.finish) {
    changes.start_timestamp = form.start;
    if (form.finish) changes.finish_timestamp = form.finish;
  }
  return changes;
}

/** Other tasks sharing time with the form, to the minute; running ones last until now. */
export function overlapping(tasks: Task[], id: number, form: TaskForm, now: Date): Task[] {
  const current = toInput(now);
  const finish = form.finish || current;
  return tasks.filter((task) => task.id !== id &&
    toInput(task.start) < finish && form.start < (task.finish ? toInput(task.finish) : current));
}
