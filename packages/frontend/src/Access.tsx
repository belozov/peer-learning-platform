import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Self } from '@plp/shared';
import { ApiError, api, errorMessage, json } from './api';
import { Brand } from './ui';

export function Access({ register, onSignIn }: { register: boolean; onSignIn: (user: Self) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get('email')), password: String(form.get('password')) };
    if (new TextEncoder().encode(credentials.password).length > 72) {
      setError('Пароль должен занимать не более 72 байт.');
      return;
    }
    setError('');
    setPending(true);
    try {
      const body = register ? {
        ...credentials, display_name: String(form.get('display_name')).trim(), adult: form.has('adult'),
      } : credentials;
      const user = await api<Self>(register ? '/auth/register' : '/auth/login', json('POST', body));
      onSignIn(user);
      navigate('/', { replace: true });
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 401 ? 'Неверная почта или пароль.' :
        failure instanceof ApiError && failure.status === 409 ? 'Этот адрес уже зарегистрирован. Войдите в аккаунт.' :
        errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <main className="access">
    <Brand/>
    <h1>{register ? 'Регистрация' : 'Вход в Peerly'}</h1>
    <form className="editor" onSubmit={submit}>
      {register && <label>Имя в профиле<input name="display_name" autoComplete="name" maxLength={100} required/></label>}
      <label>Электронная почта<input name="email" type="email" autoComplete="username" maxLength={255} required/></label>
      <label>Пароль<input name="password" type="password" minLength={register ? 8 : undefined}
        autoComplete={register ? 'new-password' : 'current-password'} required/></label>
      {register && <label className="check"><input name="adult" type="checkbox" required/>Мне уже исполнилось 18 лет</label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{register ? 'Зарегистрироваться' : 'Войти'}</button>
      <Link className="accent" to={register ? '/login' : '/register'}>
        {register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
      </Link>
    </form>
  </main>;
}
