import type { Lang } from './types';

function recordsRu(n: number): string {
  const tens = n % 100;
  const last = n % 10;
  if (tens >= 11 && tens <= 14) return 'записей';
  if (last === 1) return 'запись';
  if (last >= 2 && last <= 4) return 'записи';
  return 'записей';
}

const ru = {
  checkToken: 'Проверь токен в настройках',
  checkTokenShort: 'Проверь токен',
  pickCategory: 'Выбери категорию',
  unsent: (n: number) => `${n} ${recordsRu(n)} не отправлено`,

  offline: 'Нет связи с сервером',
  createFailed: 'Не удалось создать категорию',

  analytics: 'Аналитика',
  openFailed: (url: string, reason: string) => `Не удалось открыть ${url}: ${reason}`,

  import: 'Импорт',
  importFolder: 'Папка со старыми JSON',
  importEmpty: 'В этой папке нет записей старой версии.',
  importConfirm: (n: number, first: string, last: string) =>
    `Найдено ${n} ${recordsRu(n)} за ${first} — ${last}. ` +
    'Отправить на сервер? Повторный импорт не создаст дублей.',
  send: 'Отправить',
  cancel: 'Отмена',
  importPartial: (left: number) => `Часть записей не отправлена (${left}). Они остались в очереди.`,
  importDone: 'Старые записи отправлены.',
  importFailed: 'Импорт не удался',
  importOffline: 'Для импорта нужна связь с сервером.',

  descriptionPlaceholder: 'Что делаешь?',
  menu: 'Меню',
  category: 'Категория',
  newCategory: 'Новая категория…',
  newCategoryPlaceholder: 'Название категории',
  start: 'Старт',
  stop: 'Стоп',
  stopWithoutStart: 'Стоп без старта',
  stopWithoutStartHint: 'Записать, начав с конца прошлой задачи',

  sync: 'Синхронизировать',
  allSent: 'Всё отправлено',
  importLegacy: 'Импорт из старой версии',
  openAnalytics: 'Открыть аналитику',
  settings: 'Настройки',

  back: 'Назад',
  check: 'Проверить',
  serverUrl: 'Адрес сервера',
  serverUrlPlaceholder: 'http://адрес-сервера:8080',
  badUrl: 'Адрес начинается с http:// или https://',
  token: 'Токен',
  tokenPlaceholder: 'Выдаёт администратор сервера',
  show: 'Показать',
  hide: 'Скрыть',
  serverOk: 'Сервер отвечает',
  serverFailed: 'Сервер не отвечает',
  wrongToken: 'Неверный токен',
  noToken: 'Токен не указан',
  checking: 'Проверяю…',
  retry: 'Повтор неотправленных записей',
  every15Minutes: 'Каждые 15 минут',
  everyHour: 'Каждый час',
  manually: 'Только вручную',
  syncHint: (lastSync: string | null) =>
    'Записи отправляются сразу. Если сервер недоступен, они ждут повтора. ' +
    `Последняя синхронизация: ${lastSync ?? 'ещё не было'}.`,
  language: 'Язык',
  alwaysOnTop: 'Поверх всех окон',
};

export type Strings = typeof ru;

const recordsEn = (n: number) => `${n} ${n === 1 ? 'record' : 'records'}`;

const en: Strings = {
  checkToken: 'Check the token in settings',
  checkTokenShort: 'Check the token',
  pickCategory: 'Choose a category',
  unsent: (n) => `${recordsEn(n)} not sent`,

  offline: 'No connection to the server',
  createFailed: 'Could not create the category',

  analytics: 'Analytics',
  openFailed: (url, reason) => `Could not open ${url}: ${reason}`,

  import: 'Import',
  importFolder: 'Folder with the old JSON files',
  importEmpty: 'This folder has no records from the old version.',
  importConfirm: (n, first, last) =>
    `Found ${recordsEn(n)} from ${first} to ${last}. ` +
    'Send to the server? Importing again will not create duplicates.',
  send: 'Send',
  cancel: 'Cancel',
  importPartial: (left) => `Some records were not sent (${left}). They are still in the queue.`,
  importDone: 'The old records were sent.',
  importFailed: 'Import failed',
  importOffline: 'Importing needs a connection to the server.',

  descriptionPlaceholder: 'What are you doing?',
  menu: 'Menu',
  category: 'Category',
  newCategory: 'New category…',
  newCategoryPlaceholder: 'Category name',
  start: 'Start',
  stop: 'Stop',
  stopWithoutStart: 'Stop without start',
  stopWithoutStartHint: 'Record from the end of the previous task',

  sync: 'Sync',
  allSent: 'Everything is sent',
  importLegacy: 'Import from the old version',
  openAnalytics: 'Open analytics',
  settings: 'Settings',

  back: 'Back',
  check: 'Check',
  serverUrl: 'Server address',
  serverUrlPlaceholder: 'http://server-address:8080',
  badUrl: 'The address starts with http:// or https://',
  token: 'Token',
  tokenPlaceholder: 'Issued by the server admin',
  show: 'Show',
  hide: 'Hide',
  serverOk: 'The server is responding',
  serverFailed: 'The server is not responding',
  wrongToken: 'Wrong token',
  noToken: 'No token entered',
  checking: 'Checking…',
  retry: 'Retry for unsent records',
  every15Minutes: 'Every 15 minutes',
  everyHour: 'Every hour',
  manually: 'Only manually',
  syncHint: (lastSync) =>
    'Records are sent right away. If the server is unavailable, they wait for a retry. ' +
    `Last sync: ${lastSync ?? 'not yet'}.`,
  language: 'Language',
  alwaysOnTop: 'Always on top',
};

/** Texts for the language from settings.json; an unknown value there means Russian. */
export const stringsFor = (lang: Lang): Strings => (lang === 'en' ? en : ru);
