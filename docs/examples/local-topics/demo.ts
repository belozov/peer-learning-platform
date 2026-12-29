import { suggestTopics } from './topic-search.js';

async function main() {
  const input = process.argv.slice(2).join(' ');
  const examples = input ? [input] : [
    'Как найти элемент в упорядоченном списке, если каждый раз отбрасывать половину?',
    'Как пройти граф сначала по всем соседям вершины, потом по их соседям?',
    'How do I schedule tasks so that prerequisites are completed first?',
    'Сұрыпталған массивтен элементті қалай тез табуға болады?'
  ];
  for (const text of examples) {
    console.log(text);
    const start = performance.now();
    const results = await suggestTopics(text);
    console.table(results.map(({ name, similarity }) => ({
      'Тема': name, 'Сходство с запросом': similarity.toFixed(4)
    })));
    console.log('Время, мс (первый запуск включает загрузку модели)', Math.round(performance.now() - start));
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
