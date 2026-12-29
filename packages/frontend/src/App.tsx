/// <reference types="vite/client" />
import { lazy, Suspense } from 'react';
import './styles.css';

const Preview = import.meta.env.DEV ? lazy(() => import('./Preview')) : null;

export function App() {
  if (!Preview) return <main className="notice"><h1>Peerly</h1>Приложение готовится к запуску.</main>;
  return <Suspense fallback={<p role="status">Загружаем Peerly…</p>}><Preview /></Suspense>;
}
