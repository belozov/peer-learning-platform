import { useEffect, useState } from 'react';
import { apiErrorSchema, type ApiError as ErrorPayload, type Channel, type ChannelPost } from '@plp/shared';

export type Items<T> = { items: T[] };
export type Home = { posts: ChannelPost[]; recommendations: Channel[] };
export type Community = { id: string; title: string };

export class ApiError extends Error {
  constructor(public status: number, message: string, public code: ErrorPayload['error']['code'] | null = null) { super(message); }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/v1' + path, { credentials: 'same-origin', ...options });
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (response.ok && data !== null) return data as T;
  const parsed = apiErrorSchema.safeParse(data);
  const code = parsed.success ? parsed.data.error.code : null;
  const message = code === 'INVALID_INPUT' ? 'Проверьте введённые данные.' :
    code === 'UNAUTHENTICATED' ? 'Войдите в аккаунт.' :
    code === 'FORBIDDEN' ? 'У этого аккаунта нет доступа.' :
    code === 'NOT_FOUND' ? 'Страница не найдена.' :
    code === 'SCHEDULE_CONFLICT' ? 'В это время уже запланировано занятие.' :
    code === 'NOT_ELIGIBLE' ? 'Проверьте язык и свободное время обоих участников.' :
    code === 'INVALID_LISTING' ? 'Проверьте дату, длительность и теги объявления.' :
    code === 'OUTCOME_VERSION_CONFLICT' ? 'Партнёр изменил итог. Проверьте актуальную версию.' :
    code === 'STATE_CONFLICT' ? 'Запись уже существует или её состояние изменилось.' :
    'Сервис недоступен. Попробуйте ещё раз.';
  throw new ApiError(response.status, message, code);
}

export function json(method: string, body: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Не удалось связаться с сервером. Попробуйте ещё раз.';
}

export function useApi<T>(path: string | null, revision: number): { data?: T; error?: string } {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ path, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [path, revision]);
  return path && result?.path === path ? result : {};
}
