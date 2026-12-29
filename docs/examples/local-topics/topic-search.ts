// Демонстрационный каталог одного канала. В приложении берите темы доступного канала.
export const topics = [
  { id: 'bfs', name: 'Поиск в ширину', description: 'BFS, breadth-first search. Обход графа по слоям, кратчайший путь по числу рёбер в невзвешенном графе.' },
  { id: 'dfs', name: 'Поиск в глубину', description: 'DFS, depth-first search. Идём по одной ветви графа до конца и возвращаемся, используем рекурсию или стек.' },
  { id: 'dijkstra', name: 'Алгоритм Дейкстры', description: 'Dijkstra. Кратчайшие пути в графе с неотрицательными весами рёбер, очередь с приоритетом.' },
  { id: 'binary-search', name: 'Двоичный поиск', description: 'Binary search. Поиск в отсортированном массиве делением диапазона пополам.' },
  { id: 'dp', name: 'Динамическое программирование', description: 'Dynamic programming. Сохраняем ответы для повторяющихся подзадач, мемоизация, задача о рюкзаке.' },
  { id: 'toposort', name: 'Топологическая сортировка', description: 'Topological sorting. Порядок выполнения задач с зависимостями в ориентированном графе без циклов.' }
];

export function rankTopics(query: number[], vectors: number[][]) {
  if (!query.length || vectors.length !== topics.length) throw new Error('Проверьте размер каталога');
  return topics.map(({ id, name }, index) => {
    const vector = vectors[index];
    if (!vector || vector.length !== query.length) throw new Error('Размеры векторов различаются');
    // Для векторов единичной длины скалярное произведение равно косинусному сходству.
    const similarity = vector.reduce((sum, value, i) => sum + value * query[i]!, 0);
    if (!Number.isFinite(similarity)) throw new Error('Некорректный вектор');
    return { id, name, similarity };
  }).sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id)).slice(0, 3);
}

async function createSearch() {
  const { pipeline } = await import('@huggingface/transformers');
  const model = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', {
    dtype: 'q8',
    device: 'cpu',
    local_files_only: process.env.TOPICS_OFFLINE === '1'
  });
  async function embed(texts: string[]) {
    const output = await model(texts, { pooling: 'mean', normalize: true });
    return output.tolist() as number[][];
  }
  const catalog = await embed(topics.map(t => 'passage: ' + t.name + '. ' + t.description));
  return async (text: string) => {
    const [query] = await embed(['query: ' + text]);
    if (!query) throw new Error('Не удалось обработать запрос');
    return rankTopics(query, catalog);
  };
}

let search: ReturnType<typeof createSearch> | undefined;
export async function suggestTopics(raw: string) {
  const text = raw.trim();
  if (!text || text.length > 300) throw new RangeError('Введите от 1 до 300 символов');
  search ??= createSearch().catch(error => {
    search = undefined;
    throw error;
  });
  return (await search)(text);
}
