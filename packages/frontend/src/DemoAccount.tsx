import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Availability, Preference } from '@plp/shared';
import { people } from './fixtures';
import { Brand } from './ui';

export type LearningProfile = {
  name: string;
  bio: string;
  skills: string;
  education: string;
  experience: string;
  portfolio: string;
  timezone: string;
  preferences: Preference[];
  availability: Availability[];
};

export type DemoAccount = {
  email: string;
  profile: LearningProfile;
  subscriptions: string[];
  hasSession: boolean;
};

export function createAccount(newcomer: boolean, email = 'student@example.test', name = people.me.name): DemoAccount {
  return {
    email,
    subscriptions: newcomer ? [] : ['flutter', 'algorithms', 'english'],
    hasSession: !newcomer,
    profile: {
      name, bio: newcomer ? '' : people.me.bio, skills: newcomer ? '' : people.me.skills,
      education: '', experience: '', portfolio: '',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      preferences: [], availability: [],
    },
  };
}

export function DemoAccess({register, accounts, enter}: {
  register: boolean;
  accounts: DemoAccount[];
  enter: (account: DemoAccount) => void;
}) {
  const [error, setError] = useState('');
  return <main className="access">
    <div className="row"><Brand/><span className="tag question">Демо</span></div>
    <h1>{register ? 'Регистрация' : 'Вход в Peerly'}</h1>
    <p>Используйте вымышленные данные. Вход без пароля. Все изменения исчезнут при обновлении страницы.</p>
    <form className="editor" autoComplete="off" noValidate onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const email = String(data.get('email')).trim().toLowerCase();
      const name = String(data.get('name') ?? '').trim();
      if (!/^[a-z0-9][a-z0-9._+-]*@example\.test$/.test(email)) return setError('Введите учебный адрес на @example.test.');
      const existing = accounts.find(a => a.email === email);
      if (!register) {
        if (!existing) return setError('Такого демопрофиля нет. Выберите адрес из списка или зарегистрируйтесь.');
        return enter(existing);
      }
      if (!name) return setError('Укажите имя для профиля.');
      if (!data.has('adult')) return setError('Регистрация доступна с 18 лет. Подтвердите возраст.');
      if (existing) return setError('Этот адрес уже занят. Войдите или выберите другой адрес.');
      enter(createAccount(true, email, name));
    }}>
      {register && <label>Имя в профиле<input required name="name" maxLength={100} /></label>}
      <label>Учебная почта
        <input type="email" name="email" list="accounts" maxLength={100} required
          defaultValue={register ? '' : accounts[0]?.email} placeholder="learner@example.test"/>
      </label>
      {!register && <datalist id="accounts">{accounts.map(a => <option key={a.email}>{a.email}</option>)}</datalist>}
      {register && <label className="check"><input required name="adult" type="checkbox"/>Мне уже исполнилось 18 лет</label>}
      {error && <div className="error" role="alert">{error}</div>}
      <button className="primary">{register ? 'Создать демопрофиль' : 'Войти'}</button>
      <Link className="accent" to={register ? '/login' : '/register'}>{register ? 'Уже есть профиль? Войти' : 'Зарегистрироваться'}</Link>
    </form>
  </main>;
}
