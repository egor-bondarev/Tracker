import { useSyncExternalStore } from 'react';

/** Interface texts and the chosen language, kept in this browser. */

export type Lang = 'en' | 'ru';

function tasksRu(n: number): string {
  const tens = n % 100;
  const last = n % 10;
  if (tens >= 11 && tens <= 14) return 'задач';
  if (last === 1) return 'задача';
  if (last >= 2 && last <= 4) return 'задачи';
  return 'задач';
}

const ru = {
  language: 'Язык',
  loading: 'Загрузка…',
  refresh: 'Обновить',
  loadFailed: (reason: string) => `Не удалось загрузить данные: ${reason}`,
  totalForPeriod: 'Всего за период',
  taskCount: 'Задач',
  perWorkday: 'В среднем за рабочий день',

  tokenExpired: 'Токен больше не действует. Войдите заново.',
  serverUnreachable: (reason: string) => `Не удалось связаться с сервером: ${reason}`,
  signInHint: 'Войдите токеном, который выдал администратор. Тот же токен указан в настройках окна Tracker.',
  token: 'Токен',
  showToken: 'Показать токен',
  hideToken: 'Скрыть токен',
  pasteToken: 'Вставьте токен',
  wrongToken: 'Неверный токен',
  tokenCheckFailed: (reason: string) => `Не удалось проверить токен: ${reason}`,
  checking: 'Проверяем…',
  signIn: 'Войти',
  signOut: 'Выйти',

  categories: 'Категории',
  noCategory: 'Без категории',
  time: 'время',
  share: 'доля',
  noTasksInPeriod: 'За этот период задач нет',
  removeFilter: (name: string) => `Убрать ${name}`,
  quoted: (text: string) => `«${text}»`,
  clearSearch: 'Сбросить поиск',
  clearAll: 'Очистить всё',

  close: 'Закрыть',
  cancel: 'Отмена',
  noCategories: 'Категорий пока нет',
  archived: 'в архиве',
  countTasks: (n: number) => `${n} ${tasksRu(n)}`,
  deleteCategoryNamed: (name: string) => `Удалить категорию ${name}`,
  deleteCategoryQuestion: (name: string) => `Удалить категорию «${name}»?`,
  deleteCategory: 'Удалить категорию',
  deleting: 'Удаляем…',
  deleteCancelled: 'Удаление отменено, ничего не изменилось',
  categoryDeleted: (name: string) => `Категория «${name}» удалена`,
  deleteFailed: (reason: string) => `Не удалось удалить категорию: ${reason}`,
  deleteIsFinal: 'Удаление нельзя отменить.',
  tasksFate: (n: number) => `В этой категории ${n} ${tasksRu(n)}. Что с ними сделать?`,
  moveTasks: 'Перенести в категорию',
  detachTasks: 'Оставить без категории',
  targetCategory: 'Категория для задач',
  pickCategory: 'Выберите категорию',
  pickTargetCategory: 'Выберите категорию для задач',
  categoryIsEmpty: 'Задач в этой категории нет.',

  previousPeriod: 'Предыдущий период',
  nextPeriod: 'Следующий период',
  periods: {
    today: 'Сегодня', yesterday: 'Вчера', week: 'Эта неделя', lastweek: 'Прошлая неделя',
    '7d': 'Последние 7 дней', month: 'Этот месяц', lastmonth: 'Прошлый месяц',
    '30d': 'Последние 30 дней', custom: 'Произвольный период…',
  },
  from: 'С',
  to: 'По',
  apply: 'Применить',
  badRange: 'Начало должно быть не позже конца',
  months: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  monthNames: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август',
    'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],

  tasks: 'Задачи',
  columns: 'Колонки',
  columnNames: {
    date: 'Дата', description: 'Описание', category: 'Категория', time: 'Время', duration: 'Длительность',
  },
  durationHeader: 'Длит.',
  searching: 'Ищу…',
  shownOf: (shown: number, all: number) => `${shown} из ${all}`,
  noTasks: 'Нет задач',
  total: 'Итого',
  showMore: 'Показать ещё',
  columnWidth: (name: string) => `Ширина: ${name}`,
  resizeHint: 'Потяните, чтобы изменить ширину; двойной щелчок — по умолчанию',
  moveLeft: 'Левее',
  moveRight: 'Правее',
  moveColumnLeft: (name: string) => `${name}: левее`,
  moveColumnRight: (name: string) => `${name}: правее`,
  searchPlaceholder: 'Поиск по описанию',
  searchHint: 'Ищет без учёта регистра',
  reset: 'Сбросить',

  actions: 'Действия',
  editTask: 'Изменить задачу',
  editTaskNamed: (name: string) => `Изменить задачу ${name}`,
  start: 'Начало',
  finish: 'Конец',
  save: 'Сохранить',
  saving: 'Сохраняем…',
  saveFailed: (reason: string) => `Не удалось сохранить задачу: ${reason}`,
  formErrors: {
    noDescription: 'Введите описание',
    badTime: 'Укажите дату и время полностью',
    finishBeforeStart: 'Конец раньше начала',
  },
  taskIsRunning: 'Задача ещё идёт: оставьте конец пустым, чтобы она продолжилась. Если она запущена в окне Tracker, при остановке окно запишет свои значения поверх этих.',
  overlaps: 'Пересекается с другими задачами. Сохранить всё равно можно.',
  andMore: (n: number) => `и ещё ${n}`,
  overlapsUnknown: 'Не удалось проверить пересечения с другими задачами. Сохранить всё равно можно.',
};

type Strings = typeof ru;

const en: Strings = {
  language: 'Language',
  loading: 'Loading…',
  refresh: 'Refresh',
  loadFailed: (reason) => `Could not load the data: ${reason}`,
  totalForPeriod: 'Total for the period',
  taskCount: 'Tasks',
  perWorkday: 'Average per workday',

  tokenExpired: 'This token no longer works. Sign in again.',
  serverUnreachable: (reason) => `Could not reach the server: ${reason}`,
  signInHint: 'Sign in with the token your administrator gave you. The Tracker window uses the same token in its settings.',
  token: 'Token',
  showToken: 'Show token',
  hideToken: 'Hide token',
  pasteToken: 'Paste your token',
  wrongToken: 'Wrong token',
  tokenCheckFailed: (reason) => `Could not check the token: ${reason}`,
  checking: 'Checking…',
  signIn: 'Sign in',
  signOut: 'Sign out',

  categories: 'Categories',
  noCategory: 'No category',
  time: 'time',
  share: 'share',
  noTasksInPeriod: 'No tasks in this period',
  removeFilter: (name) => `Remove ${name}`,
  quoted: (text) => `“${text}”`,
  clearSearch: 'Clear search',
  clearAll: 'Clear all',

  close: 'Close',
  cancel: 'Cancel',
  noCategories: 'No categories yet',
  archived: 'archived',
  countTasks: (n) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
  deleteCategoryNamed: (name) => `Delete category ${name}`,
  deleteCategoryQuestion: (name) => `Delete category “${name}”?`,
  deleteCategory: 'Delete category',
  deleting: 'Deleting…',
  deleteCancelled: 'Nothing was deleted',
  categoryDeleted: (name) => `Category “${name}” deleted`,
  deleteFailed: (reason) => `Could not delete the category: ${reason}`,
  deleteIsFinal: 'Deleting cannot be undone.',
  tasksFate: (n) => (n === 1
    ? 'This category has 1 task. What should happen to it?'
    : `This category has ${n} tasks. What should happen to them?`),
  moveTasks: 'Move to another category',
  detachTasks: 'Leave without a category',
  targetCategory: 'Category for the tasks',
  pickCategory: 'Choose a category',
  pickTargetCategory: 'Choose a category for the tasks',
  categoryIsEmpty: 'This category has no tasks.',

  previousPeriod: 'Previous period',
  nextPeriod: 'Next period',
  periods: {
    today: 'Today', yesterday: 'Yesterday', week: 'This week', lastweek: 'Last week',
    '7d': 'Last 7 days', month: 'This month', lastmonth: 'Last month',
    '30d': 'Last 30 days', custom: 'Custom period…',
  },
  from: 'From',
  to: 'To',
  apply: 'Apply',
  badRange: 'The start must not be after the end',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  monthNames: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'],

  tasks: 'Tasks',
  columns: 'Columns',
  columnNames: {
    date: 'Date', description: 'Description', category: 'Category', time: 'Time', duration: 'Duration',
  },
  durationHeader: 'Duration',
  searching: 'Searching…',
  shownOf: (shown, all) => `${shown} of ${all}`,
  noTasks: 'No tasks',
  total: 'Total',
  showMore: 'Show more',
  columnWidth: (name) => `Width: ${name}`,
  resizeHint: 'Drag to change the width; double-click to reset it',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  moveColumnLeft: (name) => `${name}: move left`,
  moveColumnRight: (name) => `${name}: move right`,
  searchPlaceholder: 'Search descriptions',
  searchHint: 'Ignores letter case',
  reset: 'Reset',

  actions: 'Actions',
  editTask: 'Edit task',
  editTaskNamed: (name) => `Edit task ${name}`,
  start: 'Start',
  finish: 'Finish',
  save: 'Save',
  saving: 'Saving…',
  saveFailed: (reason) => `Could not save the task: ${reason}`,
  formErrors: {
    noDescription: 'Enter a description',
    badTime: 'Enter the full date and time',
    finishBeforeStart: 'The finish is before the start',
  },
  taskIsRunning: 'This task is still running: leave the finish empty to keep it going. If it runs in the Tracker window, stopping it there will overwrite these values.',
  overlaps: 'Overlaps with other tasks. You can still save.',
  andMore: (n) => `and ${n} more`,
  overlapsUnknown: 'Could not check for overlaps with other tasks. You can still save.',
};

const STRINGS: Record<Lang, Strings> = { en, ru };
const KEY = 'tracker.lang';

export function loadLang(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Lang {
  try {
    return storage?.getItem(KEY) === 'en' ? 'en' : 'ru';
  } catch {
    return 'ru';
  }
}

let current = loadLang();
/** Texts in the current language. Read it while rendering: a copy kept in state goes stale. */
export let t = STRINGS[current];

const listeners = new Set<() => void>();

export function setLang(lang: Lang, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  current = lang;
  t = STRINGS[lang];
  try {
    storage?.setItem(KEY, lang);
  } catch {
    // Not remembered; the open page still switches.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}

/** Re-renders the caller, and everything below it, when the language changes. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, () => current);
