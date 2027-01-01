import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { Availability, Channel, Preference, Self } from '@plp/shared';
import { Access } from './Access';
import { ApiError, api, errorMessage, useApi, type Items } from './api';
import { Catalog, ChannelName, ChannelRoute, Feed } from './Channels';
import { Brand, Icon, UserInitials } from './ui';
import { Learning, MyStudies } from './Booking';
import { LiveSession } from './LiveSession';
import { ProfileReputation } from './PostSession';
import { displaySlot } from './availability';
import { goals, languages, levels } from './studyLabels';
import './styles.css';

type LearningSettings = { preferences: Preference[]; availability: Availability[] };

export function App() {
  const [user, setUser] = useState<Self | null>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<Self>('/users/me', { signal: controller.signal }).then(setUser).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) setUser(null);
      else setError(errorMessage(failure));
    });
    return () => controller.abort();
  }, [attempt]);

  if (user === undefined) return <main className="notice"><Brand/>
    {error ? <div role="alert"><p>{error}</p><button onClick={() => {
      setError('');
      retry(value => value + 1);
    }}>Повторить</button></div> : <p role="status">Загружаем Peerly…</p>}
  </main>;

  return <Routes>
    <Route path="/login" element={user ? <Navigate to="/" replace/> : <Access key="login" register={false} onSignIn={setUser}/>}/>
    <Route path="/register" element={user ? <Navigate to="/" replace/> : <Access key="register" register onSignIn={setUser}/>}/>
    <Route path="*" element={<Workspace key={user?.id ?? 'visitor'} user={user} onProfileUpdate={setUser} onSignOut={() => setUser(null)}/>}/>
  </Routes>;
}

function ProfilePage({ user, joined, revision, refresh }: {
  user: Self; joined: Channel[]; revision: number; refresh: () => void;
}) {
  const learning = useApi<LearningSettings>('/users/me/learning', revision);
  const preferences = learning.data?.preferences ?? [];
  const availability = learning.data?.availability ?? [];
  const view = { user, revision, refresh };

  return <div className="profile-grid">
    <div className="page-stack">
      <section className="card profile-hero">
        <div className="profile-banner" aria-hidden="true"/>
        <div className="profile-hero-body">
          <div className="profile-hero-top">
            <div className="profile-identity">
              <UserInitials name={user.display_name} size="lg"/>
              <div className="profile-headline">
                <h1>{user.display_name}</h1>
                <p className="profile-bio">{user.bio || 'Добавьте краткое описание, чтобы партнёрам было проще понять ваши учебные цели.'}</p>
              </div>
            </div>
            <Link className="primary profile-edit-cta" to="/profile/edit">
              <Icon name="edit"/>Редактировать профиль
            </Link>
          </div>
          <div className="profile-meta-strip">
            <span><Icon name="clock"/>{user.timezone}</span>
            <span>{user.email}</span>
            {joined.length > 0 && <span>Каналы: {joined.slice(0, 3).map(c => c.title).join(', ')}{joined.length > 3 ? ` +${joined.length - 3}` : ''}</span>}
          </div>
        </div>
      </section>

      <section className="card interests-card" aria-label="Учебные интересы">
        <div className="row">
          <div>
            <h2>О себе и учебные интересы</h2>
            <small>Используются для объяснимого подбора партнёров 1-на-1.</small>
          </div>
          <Link className="accent" to="/profile/edit">Настроить →</Link>
        </div>
        {learning.error && <p role="alert">{learning.error}</p>}
        {!learning.data && !learning.error && <p role="status">Загружаем учебные интересы…</p>}
        {learning.data && (preferences.length ? <div className="interest-grid">
          {preferences.map(pref => <div className="interest-item" key={pref.topic}>
            <div className="row">
              <strong>{pref.topic}</strong>
              <span className="pill pill-accent">{levels[pref.knowledge_level - 1]}</span>
            </div>
            <small>{goals[pref.goal_category]} · {pref.spoken_languages.map(code => languages[code as keyof typeof languages] ?? code).join(', ')}</small>
            <div className="tag-list">
              {pref.topic_tags.length ? pref.topic_tags.map(tag => <span className="topic-chip" key={tag}>{tag}</span>) :
                <small>Добавьте теги для расчёта совместимости</small>}
            </div>
          </div>)}
        </div> : <div className="empty-inline">
          <p>Учебные интересы пока не заполнены. Укажите предмет, уровень, цель и языки занятий.</p>
          <Link className="accent" to="/profile/edit">Добавить учебные интересы</Link>
        </div>)}
      </section>

      <ProfileReputation revision={revision}/>

      <section className="card">
        <div className="row">
          <h2>Мои объявления</h2>
          <Link className="accent" to="/studies">Все объявления →</Link>
        </div>
        <MyStudies section="studies" embedded {...view}/>
      </section>
    </div>

    <aside className="profile-aside">
      <section className="card">
        <div className="row">
          <h3>Свободное время</h3>
          <small>{user.timezone}</small>
        </div>
        {!learning.data && !learning.error && <p role="status">Загрузка…</p>}
        {learning.data && (availability.length ? <ul className="slot-list">
          {availability.map(slot => <li key={slot.starts_at + slot.ends_at}>{displaySlot(slot, user.timezone)}</li>)}
        </ul> : <p className="empty-inline">Слоты ещё не добавлены. <Link className="accent" to="/profile/edit">Указать время</Link></p>)}
      </section>

      <section className="card">
        <h3>Участие в каналах</h3>
        {joined.length ? <ul className="channel-mini-list">
          {joined.map(channel => <li key={channel.id}>
            <Link to={'/channels/' + channel.id}><ChannelName channel={channel}/></Link>
            {channel.can_moderate ? <span className="pill pill-amber">Админ</span> : <small>Участник</small>}
          </li>)}
        </ul> : <p className="empty-inline">Вы пока не подписаны на каналы. <Link className="accent" to="/channels">Открыть каталог</Link></p>}
      </section>
    </aside>
  </div>;
}

function Workspace({ user, onProfileUpdate, onSignOut }: {
  user: Self | null; onProfileUpdate: (user: Self) => void; onSignOut: () => void;
}) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const query = new URLSearchParams(search).get('q') ?? '';
  const [menu, setMenu] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);
  const channels = useApi<Items<Channel>>(user ? '/channels' : null, revision);
  const joined = channels.data?.items.filter(channel => channel.is_member) ?? [];
  const view = { user, revision, refresh };

  useEffect(() => {
    window.scrollTo(0, 0);
    setAccountMenu(false);
    setMobileSearch(false);
    document.querySelector('main')?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    if (!menu && !accountMenu) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(false);
        setAccountMenu(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menu, accountMenu]);

  async function logout() {
    setPending(true);
    setError('');
    try {
      await api('/auth/logout', { method: 'POST' });
      onSignOut();
      navigate('/login', { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMenu(false);
    setMobileSearch(false);
    const term = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    navigate(term ? '/channels?q=' + encodeURIComponent(term) : '/channels');
  }

  return <>
    <header className="app-header">
      <div className="header-left">
        <button ref={menuButton} className="mobile icon-btn" aria-label="Меню каналов" aria-expanded={menu} onClick={() => {
          setAccountMenu(false);
          setMenu(!menu);
        }}><Icon name="menu"/></button>
        <Brand/>
        <form className="header-search desktop-search" role="search" key={query} onSubmit={submitSearch}>
          <Icon name="search"/>
          <input type="search" name="q" aria-label="Поиск каналов" defaultValue={query} placeholder="Поиск каналов"/>
          <button aria-label="Найти каналы" type="submit"><Icon name="arrow"/></button>
        </form>
      </div>

      <nav className="top-personal" aria-label="Личные разделы">
        <button type="button" className="mobile icon-btn" aria-label="Поиск каналов" aria-expanded={mobileSearch}
          onClick={() => { setAccountMenu(false); setMobileSearch(value => !value); }}>
          <Icon name="search"/>
        </button>

        {user ? <>
          <NavLink to="/studies" className="top-nav-item desktop-only" aria-label="Мои объявления" title="Мои объявления">
            <Icon name="post"/><span>Объявления</span>
          </NavLink>
          <NavLink to="/responses" className="top-nav-item" aria-label="Мои отклики" title="Мои отклики">
            <Icon name="chat"/><span>Отклики</span>
          </NavLink>
          <NavLink to="/sessions" className="top-nav-item" aria-label="Занятия" title="Занятия">
            <Icon name="calendar"/><span>Занятия</span>
          </NavLink>
          <span className="header-divider desktop-only" aria-hidden="true"/>
          <NavLink to="/profile" className="profile-pill desktop-only" aria-label={`Мой профиль — ${user.display_name}`} title="Мой профиль">
            <UserInitials name={user.display_name} size="sm"/>
            <span>{user.display_name}</span>
          </NavLink>
          <button type="button" className="icon-btn desktop-only logout-btn" disabled={pending} onClick={logout}
            aria-label="Выйти из аккаунта" title="Выйти">
            <Icon name="logout"/>
          </button>

          <button type="button" className="mobile profile-avatar-btn" aria-label="Мой профиль и личные разделы"
            aria-expanded={accountMenu} onClick={() => { setMenu(false); setMobileSearch(false); setAccountMenu(value => !value); }}>
            <UserInitials name={user.display_name} size="sm"/>
          </button>
        </> : <>
          <Link className="top-nav-item desktop-only" to="/register">Регистрация</Link>
          <Link className="primary" to="/login">Войти</Link>
        </>}
      </nav>
    </header>

    {mobileSearch && <div className="mobile-search-bar">
      <form className="header-search" role="search" key={'m-' + query} onSubmit={submitSearch}>
        <Icon name="search"/>
        <input type="search" name="q" aria-label="Поиск каналов" defaultValue={query} placeholder="Поиск каналов" autoFocus/>
        <button aria-label="Найти каналы" type="submit"><Icon name="arrow"/></button>
      </form>
    </div>}

    {accountMenu && user && <div className="mobile-account-menu" role="menu" aria-label="Личные разделы">
      <div className="mobile-account-head">
        <strong>{user.display_name}</strong>
        <small>{user.email}</small>
      </div>
      <Link role="menuitem" to="/profile" onClick={() => setAccountMenu(false)}><Icon name="user"/>Мой профиль</Link>
      <Link role="menuitem" to="/studies" onClick={() => setAccountMenu(false)}><Icon name="post"/>Мои объявления</Link>
      <Link role="menuitem" to="/responses" onClick={() => setAccountMenu(false)}><Icon name="chat"/>Мои отклики</Link>
      <Link role="menuitem" to="/sessions" onClick={() => setAccountMenu(false)}><Icon name="calendar"/>Занятия</Link>
      <button type="button" role="menuitem" className="menu-logout" disabled={pending} onClick={logout}><Icon name="logout"/>Выйти</button>
    </div>}

    {menu && <button className="shade" aria-label="Закрыть меню" onClick={() => setMenu(false)}/>}
    <nav className={'sidebar ' + (menu ? 'open' : '')} aria-label="Основная навигация" onClick={() => setMenu(false)}>
      <NavLink end to="/"><Icon name="home"/>Лента</NavLink>
      <NavLink end to="/channels"><Icon name="hash"/>Каталог каналов</NavLink>
      {user && <>
        <h3>Мои каналы</h3>
        {joined.map(channel => <NavLink key={channel.id} to={'/channels/' + channel.id}>
          <ChannelName channel={channel}/>
          {channel.can_moderate && <span className="sidebar-admin-dot" title="Администратор канала" aria-label="Администратор канала"/>}
        </NavLink>)}
        {!joined.length && <Link to="/channels">Выбрать каналы</Link>}
      </>}
    </nav>

    <div className={'layout live-layout' + (pathname === '/' || pathname === '/channels' || pathname.startsWith('/channels/') || pathname === '/sessions' || pathname.startsWith('/sessions/') ? ' layout-wide' : '')}>
      <main tabIndex={-1}>
        {error && <p role="alert">{error}</p>}
        <Routes>
          <Route path="/" element={<Feed {...view} joined={joined}/>}/>
          <Route path="/channels" element={<Catalog {...view} search={query}/>}/>
          <Route path="/channels/:id" element={<ChannelRoute {...view}/>}/>
          <Route path="/profile" element={user ? <ProfilePage user={user} joined={joined} revision={revision} refresh={refresh}/> : <Navigate to="/login" replace/>}/>
          <Route path="/profile/edit" element={user ? <Learning user={user} channels={channels} revision={revision} onProfileUpdate={onProfileUpdate}/> : <Navigate to="/login" replace/>}/>
          {(['studies', 'responses', 'sessions'] as const).map(section =>
            <Route key={section} path={'/' + section} element={user ? <MyStudies section={section} {...view}/> : <Navigate to="/login" replace/>}/>)}
          <Route path="/sessions/:id" element={user ? <LiveSession userId={user.id}/> : <Navigate to="/login" replace/>}/>
          <Route path="*" element={<section className="card empty-state"><h1>Страница не найдена</h1><Link className="primary" to="/">На главную</Link></section>}/>
        </Routes>
      </main>
    </div>
  </>;
}
