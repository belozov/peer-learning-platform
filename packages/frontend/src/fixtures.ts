export const people = {
  daniyar: { name: 'Данияр К.', bio: 'Flutter-разработчик', skills: 'Dart, REST API, графы' },
  aliya: { name: 'Алия М.', bio: 'Студентка Computer Science', skills: 'Flutter DevTools, алгоритмы, английский' },
  me: { name: 'Бекзат Ж.', bio: 'Студент Software Engineering', skills: 'BLoC, Flutter' }
};
export type Person = keyof typeof people;

export const channels = [
  { id:'flutter', name:'Flutter', members:1248, description:'Обсуждаем Dart, архитектуру и разработку приложений на Flutter.' },
  { id:'algorithms', name:'Алгоритмы', members:948, description:'Разбираем структуры данных и решаем задачи вместе.' },
  { id:'english', name:'English', members:2310, description:'Практикуем речь и готовимся к интервью.' },
  { id:'math', name:'Математика', members:780, description:'Обсуждаем матанализ и линейную алгебру.' },
] as const;
export type Channel = typeof channels[number];

export const posts = [
  { id:'bloc', channel:'flutter', author:'daniyar', time:'12 мин назад', votes:8, kind:'Вопрос',
    title:'Как разделить BLoC и репозиторий?', body:'Собрал экран авторизации. Где вы обрабатываете ошибки сети, чтобы их было удобно показывать в интерфейсе?',
    reply:'Я бы вернула ошибку из репозитория, а в BLoC выбрала состояние экрана.', follow:'А повторный запрос тоже запускала бы через событие?' },
  { id:'graphs', channel:'algorithms', author:'aliya', time:'24 мин назад', votes:19, kind:'Материал',
    title:'Графы на примерах', body:'Собрала три задачи на обход графа от простого лабиринта до карты метро.',
    reply:'Начинать с лабиринта?', follow:'Да, там проще увидеть очередь.' },
  { id:'talk', channel:'english', author:'daniyar', time:'45 мин назад', votes:5, kind:'Вопрос',
    title:'Как подготовиться к speaking?', body:'Какие темы помогают начать разговор, когда встречаешься с партнёром впервые?',
    reply:'Начни с последней поездки.', follow:'Попробую описать дорогу до университета.' },
  { id:'tools', channel:'flutter', author:'aliya', time:'1 ч назад', votes:24, kind:'Материал',
    title:'Шпаргалка по Flutter DevTools', body:'Собрала в одном месте приёмы, которые помогают найти лишние перерисовки виджетов.',
    reply:'Включаю Track Widget Builds, когда ищу лишние перестроения.', follow:'Да, особенно полезно при прокрутке списка.' },
] as const;
export type Post = typeof posts[number];

// Illustrative scores only. No eligibility or score is calculated in the browser.
export const listings = [
  { id:'auth', channel:'flutter', author:'daniyar', title:'Авторизация во Flutter с BLoC', time:'Сегодня в 19:00 · 45 мин · Русский',
    need:'Разделение логики между BLoC и репозиторием', offer:'Работу с REST API', score:'87,5', reason:'Совпадают темы и цель, разница в один уровень' },
  { id:'review', channel:'flutter', author:'aliya', title:'Ревью кода и оптимизация виджетов', time:'Завтра в 17:00 · 60 мин · Русский',
    need:'Лишние перерисовки виджетов', offer:'Профилирование в Flutter DevTools', score:'80,0', reason:'Совпадают цель и уровень, часть тем совпадает' },
  { id:'bfs', channel:'algorithms', author:'daniyar', title:'Обход графа в ширину', time:'Сегодня в 18:00 · 45 мин · Русский',
    need:'Восстановление пути после BFS', offer:'Поиск в глубину', score:'80,0', reason:'Совпадают цель и уровень, часть тем совпадает' },
  { id:'interview', channel:'english', author:'aliya', title:'Пробное интервью на английском', time:'Завтра в 11:00 · 30 мин · Английский',
    need:'Вопросы на собеседовании', offer:'Как рассказать о своём проекте', score:'87,5', reason:'Совпадают темы и цель, разница в один уровень' }
] as const;
export type Listing = typeof listings[number];
