import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Availability, Channel, ListingPage, ListingResponse, Preference, PublicUser, Self, StudyListing } from '@plp/shared';
import { api, ApiError, errorMessage, json, useApi, type Items } from './api';
import { LocalTime, ProfileEditor } from './ProfileEditor';
import { goals, languages, levels } from './studyLabels';
import { displaySlot } from './availability';
import { Icon, UserInitials } from './ui';

type Settings = { preferences: Preference[]; availability: Availability[] };
type View = { revision: number; refresh: () => void };
type Candidate = ListingResponse & { respondent: PublicUser };
type Owned = StudyListing & { unanswered: boolean };
type StudyTime = Pick<StudyListing, 'topic_tags' | 'scheduled_start_time' | 'duration_minutes'>;
export type Session = StudyTime & {
  id: string; partner_name: string;
  listing_id: string; status: 'scheduled' | 'active' | 'ended' | 'cancelled' | 'no_show';
  counted_duration_seconds?: number;
  end_reason?: string | null;
};
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const partnerTime = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: zone, timeZoneName: 'short',
});
const sessionDate = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: zone,
});
const sessionTime = new Intl.DateTimeFormat('ru', {
  hour: '2-digit', minute: '2-digit', timeZone: zone, timeZoneName: 'short',
});
const statuses = { pending: 'На рассмотрении', accepted: 'Принят', declined: 'Отклонён', withdrawn: 'Отозван' };
export const sessionLabels = { scheduled: 'Запланировано', active: 'Идёт занятие', ended: 'Завершено', cancelled: 'Отменено', no_show: 'Неявка' };
export const sessionPillClass: Record<Session['status'], string> = {
  active: 'pill pill-accent',
  scheduled: 'pill pill-mint',
  ended: 'pill pill-muted',
  cancelled: 'pill pill-rose',
  no_show: 'pill pill-amber',
};
const languageName = (code: string) => languages[code as keyof typeof languages] ?? code;
const responsePath = (row: ListingResponse) => '/listings/' + row.listing_id + '/responses/' + row.id;

function interval(row: Pick<Session, 'scheduled_start_time' | 'duration_minutes'>) {
  return displaySlot({
    starts_at: row.scheduled_start_time,
    ends_at: new Date(Date.parse(row.scheduled_start_time) + row.duration_minutes * 60000).toISOString(),
  }, zone);
}

function useWrite(refresh: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function run(path: string, options: RequestInit, done?: () => void) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await api(path, options);
      refresh();
      done?.();
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ApiError && [403, 409].includes(failure.status)) refresh();
    } finally {
      setPending(false);
    }
  }
  return { run, pending, error: error && <p role="alert">{error}</p> };
}

function Loading({ error }: { error?: string }) {
  return error ? <p role="alert">{error}</p> : <p role="status">Загрузка…</p>;
}

export function Learning({ user, channels, revision, onProfileUpdate }: {
  user: Self; channels: { data?: Items<Channel>; error?: string }; revision: number; onProfileUpdate?: (user: Self) => void;
}) {
  const navigate = useNavigate();
  const settings = useApi<Settings>('/users/me/learning', revision);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (!settings.data || !channels.data) return <Loading error={settings.error ?? channels.error}/>;
  const { preferences, availability } = settings.data;
  const subjects = new Set([...channels.data.items.map(c => c.topic_domain), ...preferences.map(p => p.topic)]);
  async function saveProfile(next: { name: string; bio: string; timezone: string; preferences: Preference[]; availability: Availability[] }) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const updated = await api<Self>('/users/me', json('PATCH', {
        display_name: next.name, bio: next.bio || null, timezone: next.timezone,
      }));
      await api('/users/me/learning', json('PUT', {
        preferences: next.preferences, availability: next.availability,
      }));
      onProfileUpdate?.(updated);
      navigate('/profile');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }
  return <section className="card">
    <ProfileEditor editBasics subjects={[...subjects]} pending={saving} profile={{
      name: user.display_name, bio: user.bio ?? '', timezone: user.timezone || zone, preferences, availability,
      skills: '', education: '', experience: '', portfolio: '',
    }} save={next => void saveProfile(next)}/>
    {error && <p role="alert">{error}</p>}
  </section>;
}

function ListingForm({ channelId, preference, listing, refresh, close }: {
  channelId: string; preference?: Preference; listing?: StudyListing; refresh: () => void; close: () => void;
}) {
  const write = useWrite(refresh);
  const [start, setStart] = useState({ local: '', utc: listing?.scheduled_start_time ?? '' });
  const [error, setError] = useState('');
  const navigate = useNavigate();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const tags = String(data.get('tags')).split(',').map(tag => tag.trim()).filter(Boolean);
    if (!tags.length) return setError('Добавьте хотя бы один тег.');
    if (!start.utc || Date.parse(start.utc) <= Date.now()) return setError('Выберите время в будущем.');
    setError('');
    const path = listing ? '/listings/' + listing.id : '/channels/' + channelId + '/listings';
    void write.run(path, json(listing ? 'PUT' : 'POST', {
      topic_tags: tags, goal_category: data.get('goal'), goal_details: data.get('details') || null,
      author_level: Number(data.get('level')), language: data.get('language'),
      scheduled_start_time: start.utc, duration_minutes: Number(data.get('duration')),
    }), () => {
      close();
      if (!listing) navigate('/studies');
    });
  }
  return <form className="editor study-form" onSubmit={submit}>
    <label>Теги через запятую<input required name="tags" defaultValue={(listing ?? preference)?.topic_tags.join(', ')}/></label>
    <label>Цель<select name="goal" required defaultValue={(listing ?? preference)?.goal_category}>
      {Object.entries(goals).map(([code, title]) => <option key={code} value={code}>{title}</option>)}
    </select></label>
    <label>Что хотите разобрать<textarea name="details" maxLength={5000} defaultValue={listing?.goal_details ?? ''}/></label>
    <div className="pair">
      <label>Ваш уровень<select name="level" defaultValue={listing?.author_level ?? preference?.knowledge_level}>
        {levels.map((title, index) => <option key={title} value={index + 1}>{title}</option>)}
      </select></label>
      <label>Язык занятия<select name="language" defaultValue={listing?.language}>
        {[...new Set([...(preference?.spoken_languages ?? []), ...(listing ? [listing.language] : [])])].map(code =>
          <option key={code} value={code}>{languageName(code)}</option>)}
      </select></label>
    </div>
    {listing && !start.local && <small>Текущее время · {interval(listing)}</small>}
    <LocalTime label={'Начало занятия · ' + zone} zone={zone} value={start.local}
      change={(local, utc) => setStart({ local, utc })}/>
    <label>Длительность в минутах<input type="number" name="duration" min={15} max={180} required defaultValue={listing?.duration_minutes ?? 60}/></label>
    {error && <p role="alert">{error}</p>}{write.error}
    <div className="actions"><button className="primary" disabled={write.pending}>{listing ? 'Сохранить' : 'Опубликовать объявление'}</button>
      <button type="button" onClick={close}>Отмена</button></div>
  </form>;
}

function Summary({ listing }: { listing: StudyListing }) {
  return <>
    <h2>{listing.topic_tags.join(' · ')}</h2>
    <strong>{goals[listing.goal_category]}</strong>
    {listing.goal_details && <p className="post-content">{listing.goal_details}</p>}
    <p>{interval(listing)} · {listing.duration_minutes} мин</p>
    <p>{languageName(listing.language)} · {levels[listing.author_level - 1]}</p>
  </>;
}

function Offer({ card, refresh }: { card: ListingPage['items'][number]; refresh: () => void }) {
  const write = useWrite(refresh);
  const [responding, setResponding] = useState(false);
  const { listing, compatibility, author } = card;
  const start = new Date(listing.scheduled_start_time);
  const end = new Date(start.getTime() + listing.duration_minutes * 60000);
  return <article className={'card study-card partner-offer' + (card.recommended ? ' partner-offer-featured' : '')}>
    <header className="partner-offer-header">
      <span className="partner-author"><UserInitials name={author.display_name} size="sm"/><strong>{author.display_name}</strong></span>
      {card.recommended && <span className="pill pill-accent"><Icon name="star"/>Наиболее рекомендованный</span>}
    </header>
    <h3>{listing.topic_tags.join(' · ')}</h3>
    <p className="partner-goal">{goals[listing.goal_category]}</p>
    {listing.goal_details && <p className="post-content">{listing.goal_details}</p>}
    <dl className="partner-facts">
      <div><dt><Icon name="calendar"/>Время занятия</dt><dd>{partnerTime.formatRange(start, end)} · {listing.duration_minutes} мин</dd></div>
      <div><dt>Язык</dt><dd>{languageName(listing.language)}</dd></div>
      <div><dt>Уровень</dt><dd>{levels[listing.author_level - 1]}</dd></div>
    </dl>
    {compatibility && <div className="partner-match">
      <h4>Совместимость</h4>
      <ul className="tag-list">
        <li className="pill pill-muted">{{ identical: 'Темы совпадают', partial: 'Часть тем совпадает', none: 'Темы различаются' }[compatibility.topics]}</li>
        <li className="pill pill-muted">{compatibility.goal === 'shared' ? 'Общая цель' : 'Разные цели'}</li>
        <li className="pill pill-muted">{{ same: 'Одинаковый уровень', adjacent: 'Близкие уровни', two_apart: 'Разные уровни' }[compatibility.level]}</li>
      </ul>
    </div>}
    {card.response_status && <span className="pill pill-muted partner-response" role="status">Отклик · {statuses[card.response_status]}</span>}
    {card.can_respond && !responding && <button className="primary" onClick={() => setResponding(true)}>
      <Icon name="chat"/>Откликнуться
    </button>}
    {card.can_respond && responding && <form className="editor partner-response-form" onSubmit={event => {
      event.preventDefault();
      const notes = String(new FormData(event.currentTarget).get('notes')).trim();
      void write.run('/listings/' + listing.id + '/responses', json('POST', { notes: notes || null }), () => setResponding(false));
    }}>
      <label>Сообщение автору<textarea name="notes" maxLength={5000}/></label>
      <div className="actions">
        <button className="primary" disabled={write.pending}>Отправить отклик</button>
        <button type="button" disabled={write.pending} onClick={() => setResponding(false)}>Отмена</button>
      </div>
    </form>}
    {write.error}
  </article>;
}

export function Partners({ channel, revision, refresh }: View & { channel: Channel }) {
  const settings = useApi<Settings>('/users/me/learning', revision);
  const [creating, setCreating] = useState(false);
  const [sort, setSort] = useState('compatibility');
  const [cursor, setCursor] = useState('');
  const path = '/channels/' + channel.id + '/listings?sort=' + sort + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
  const page = useApi<ListingPage>(path, revision);
  if (!settings.data) return <Loading error={settings.error}/>;
  const preference = settings.data.preferences.find(row => row.topic === channel.topic_domain);
  const canBrowse = Boolean(preference && settings.data.availability.length);
  return <div className="community-columns">
    <section className="page-stack partner-search" aria-labelledby="partner-search-heading">
    <div className="row partner-page-heading">
      <div className="page-heading">
        <h2 id="partner-search-heading">Найти партнёра</h2>
        <p>Сравните тему, язык и время занятия.</p>
      </div>
      {preference && !creating && <button className="primary" onClick={() => setCreating(true)}>
        <Icon name="plus"/>Создать объявление
      </button>}
    </div>
    {creating && preference && <section className="card partner-compose" aria-label="Новое объявление">
      <h3>Новое объявление</h3>
      <ListingForm channelId={channel.id} preference={preference} refresh={refresh} close={() => setCreating(false)}/>
    </section>}
    {!canBrowse ? <section className="card empty-state">
      <h3>Заполните настройки подбора</h3>
      <p>{preference ? 'Добавьте свободное время, чтобы увидеть подходящие занятия.' :
        `Добавьте предмет «${channel.topic_domain}» и языки занятий.`}</p>
      <Link className="primary" to="/profile/edit">Открыть настройки</Link>
    </section> :
      <>
        <div className="row card study-sort">
          <label>Сортировка <select value={sort} onChange={event => { setSort(event.target.value); setCursor(''); }}>
            <option value="compatibility">По совместимости</option><option value="chronological">Сначала новые</option>
          </select></label>
          <button onClick={refresh}>Обновить</button>
        </div>
        {!page.data ? <Loading error={page.error}/> : <>
          {sort !== page.data.sort && <p>Добавьте теги для подбора по совместимости. Пока показаны новые объявления.</p>}
          {!page.data.items.length && <section className="card empty-state">
            <h3>Подходящих объявлений пока нет</h3>
            <p>Можно предложить своё занятие или добавить свободное время в настройках.</p>
          </section>}
          {page.data.items.map(card => <Offer key={card.listing.id} card={card} refresh={refresh}/>)}
          {page.data.next_cursor && <button onClick={() => setCursor(page.data!.next_cursor!)}>Дальше</button>}
        </>}
        {cursor && <button onClick={() => setCursor('')}>В начало</button>}
      </>}
    </section>
    <aside className="community-aside" aria-label="Параметры подбора">
      <section className="card home-panel">
        <h2><Icon name="user"/>Ваши настройки</h2>
        {preference && <dl className="partner-preferences">
          <div><dt>Тема</dt><dd>{preference.topic}</dd></div>
          <div><dt>Уровень</dt><dd>{levels[preference.knowledge_level - 1]}</dd></div>
          <div><dt>Языки</dt><dd>{preference.spoken_languages.map(languageName).join(', ')}</dd></div>
        </dl>}
        <Link className="accent home-panel-link" to="/profile/edit">Настройки подбора <Icon name="arrow"/></Link>
      </section>
      <section className="card home-panel">
        <h2><Icon name="post"/>Мои объявления</h2>
        <Link className="accent home-panel-link" to="/studies">Посмотреть объявления <Icon name="arrow"/></Link>
      </section>
    </aside>
  </div>;
}

function OwnListing({ listing, revision, refresh }: View & { listing: Owned }) {
  const [editing, setEditing] = useState(false);
  const write = useWrite(refresh);
  const path = '/listings/' + listing.id;
  const open = listing.status === 'open' && Date.parse(listing.scheduled_start_time) > Date.now();
  const incoming = useApi<Items<Candidate>>(open ? path + '/responses' : null, revision);
  const navigate = useNavigate();
  return <article className="card study-card">
    <span className="tag">{{ open: open ? 'Открыто' : 'Время прошло', matched: 'Партнёр выбран', closed: 'Закрыто', cancelled: 'Отменено' }[listing.status]}</span>
    <Summary listing={listing}/>
    {open && <div className="actions">
      {!editing && listing.unanswered && <button onClick={() => setEditing(true)}>Редактировать</button>}
      <button disabled={write.pending} onClick={() => {
        if (window.confirm('Отменить объявление и отклонить ожидающие заявки?')) void write.run(path, { method: 'DELETE' });
      }}>Отменить объявление</button>
    </div>}
    {editing && open && listing.unanswered && <ListingForm channelId={listing.channel_id} listing={listing} refresh={refresh} close={() => setEditing(false)}/>}
    {write.error}
    {listing.status === 'matched' && <Link className="accent" to="/sessions">Перейти к занятиям</Link>}
    {open && <h3>Входящие отклики</h3>}
    {open && (!incoming.data ? <Loading error={incoming.error}/> : !incoming.data.items.length ?
      <p>Откликов пока нет.</p> : incoming.data.items.map(row => <div key={row.id} className="thread">
        <strong>{row.respondent.display_name}</strong><p className="post-content">{row.notes}</p>
        {row.status === 'pending' && <button className="primary" disabled={write.pending} onClick={() =>
          write.run(path + '/responses/' + row.id + '/accept', { method: 'POST' }, () => navigate('/sessions'))}>
          Выбрать партнёра
        </button>}
      </div>))}
  </article>;
}

function Outgoing({ row, refresh }: { row: ListingResponse & StudyTime; refresh: () => void }) {
  const write = useWrite(refresh);
  return <article className="card study-card">
    <span className="tag">{statuses[row.status]}</span>
    <h2>{row.topic_tags.join(' · ')}</h2><p>{interval(row)}</p><p className="post-content">{row.notes}</p>
    {row.status === 'pending' && <button disabled={write.pending} onClick={() =>
      write.run(responsePath(row), { method: 'DELETE' })}>Отозвать отклик</button>}
    {row.status === 'accepted' && <Link className="accent" to="/sessions">Перейти к занятиям</Link>}
    {write.error}
  </article>;
}

function SessionCard({ row }: { row: Session }) {
  const start = new Date(row.scheduled_start_time);
  const end = new Date(start.getTime() + row.duration_minutes * 60000);
  const isActive = row.status === 'active';
  const isUpcoming = isActive || row.status === 'scheduled';
  const ctaLabel = isActive ? 'Вернуться в комнату' : row.status === 'scheduled' ? 'Открыть занятие' : 'Открыть историю';
  const countedMinutes = row.counted_duration_seconds ? Math.floor(row.counted_duration_seconds / 60) : 0;

  return <article className={'card study-card session-list-card' + (isActive ? ' session-card-live' : '')}>
    <header className="session-card-head">
      <span className="partner-author">
        <UserInitials name={row.partner_name} size="sm"/>
        <span className="session-partner-copy">
          <strong>{row.partner_name}</strong>
          <small>Партнёр по занятию</small>
        </span>
      </span>
      <span className={sessionPillClass[row.status]}>
        {isActive && <span className="live-dot" aria-hidden="true"/>}
        {sessionLabels[row.status]}
      </span>
    </header>

    <h3 className="session-card-title">{row.topic_tags.join(' · ')}</h3>

    <dl className="session-facts">
      <div>
        <dt><Icon name="calendar"/>Дата</dt>
        <dd>{sessionDate.format(start)}</dd>
      </div>
      <div>
        <dt><Icon name="clock"/>Время</dt>
        <dd>{sessionTime.formatRange(start, end)}</dd>
      </div>
      <div>
        <dt>Длительность</dt>
        <dd>
          {row.duration_minutes} мин
          {row.status === 'ended' && countedMinutes > 0 && <small className="session-counted"> · учтено {countedMinutes} мин</small>}
        </dd>
      </div>
    </dl>

    <div className="row session-card-footer">
      <small className="session-card-hint">
        {isActive ? 'Комната открыта — можно продолжить переписку' :
          row.status === 'scheduled' ? 'Подтвердите старт в комнате ко времени начала' :
          row.status === 'ended' ? 'Доступны чат, итог встречи и отзывы' :
          row.status === 'no_show' ? 'Занятие не состоялось · время не списано' :
          'Занятие отменено · время не списано'}
      </small>
      <Link className={isUpcoming ? 'primary' : 'session-secondary-cta'} to={'/sessions/' + row.id}>
        {ctaLabel}
        <Icon name="arrow"/>
      </Link>
    </div>
  </article>;
}

function SessionsView({ items, refresh }: { items: Session[]; refresh: () => void }) {
  const upcoming = items
    .filter(item => item.status === 'active' || item.status === 'scheduled')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return Date.parse(a.scheduled_start_time) - Date.parse(b.scheduled_start_time);
    });
  const history = items
    .filter(item => item.status !== 'active' && item.status !== 'scheduled')
    .sort((a, b) => Date.parse(b.scheduled_start_time) - Date.parse(a.scheduled_start_time));
  const activeCount = upcoming.filter(item => item.status === 'active').length;
  const scheduledCount = upcoming.length - activeCount;
  const completedCount = history.filter(item => item.status === 'ended').length;

  return <div className="community-columns sessions-columns">
    <div className="page-stack">
      <div className="row sessions-page-heading">
        <div className="page-heading">
          <h1>Занятия</h1>
          <p>Предстоящие встречи, активные комнаты и архив завершённых занятий.</p>
        </div>
        <button type="button" onClick={refresh}><Icon name="refresh"/>Обновить</button>
      </div>

      {!items.length ? <section className="card empty-state">
        <h2>Занятий пока нет</h2>
        <p>Выберите канал по интересам, откликнитесь на объявление или предложите своё время — подтверждённые встречи появятся здесь.</p>
        <div className="actions">
          <Link className="primary" to="/channels">Выбрать канал<Icon name="arrow"/></Link>
          <Link className="session-secondary-cta" to="/studies">Мои объявления</Link>
        </div>
      </section> : <>
        <section className="page-stack session-group" aria-labelledby="upcoming-sessions-heading">
          <div className="row session-group-head">
            <h2 id="upcoming-sessions-heading">Предстоящие</h2>
            <span className="pill pill-accent">{upcoming.length}</span>
          </div>
          {upcoming.length ? upcoming.map(row => <SessionCard key={row.id} row={row}/>) :
            <section className="card empty-state session-group-empty">
              <h3>Предстоящих занятий пока нет</h3>
              <p>Найдите напарника в одном из каналов, чтобы запланировать следующую встречу.</p>
              <Link className="accent home-panel-link" to="/channels">Перейти к каналам<Icon name="arrow"/></Link>
            </section>}
        </section>

        <section className="page-stack session-group" aria-labelledby="history-sessions-heading">
          <div className="row session-group-head">
            <h2 id="history-sessions-heading">История</h2>
            <span className="pill pill-muted">{history.length}</span>
          </div>
          {history.length ? history.map(row => <SessionCard key={row.id} row={row}/>) :
            <section className="card empty-state session-group-empty">
              <h3>История пока пуста</h3>
              <p>После завершения встречи здесь сохранятся переписка, итоги и отзывы.</p>
            </section>}
        </section>
      </>}
    </div>

    <aside className="community-aside" aria-label="Сводка по занятиям">
      <section className="card home-panel">
        <h2><Icon name="calendar"/>Сводка</h2>
        <dl className="partner-preferences">
          <div><dt>Идут сейчас</dt><dd>{activeCount}</dd></div>
          <div><dt>Запланировано</dt><dd>{scheduledCount}</dd></div>
          <div><dt>Завершено</dt><dd>{completedCount}</dd></div>
        </dl>
      </section>
      <section className="card home-panel">
        <h2><Icon name="people"/>Найти партнёра</h2>
        <p>Откройте канал по вашей теме и выберите подходящее объявление или создайте своё.</p>
        <Link className="accent home-panel-link" to="/channels">Каталог каналов<Icon name="arrow"/></Link>
      </section>
      <section className="card home-panel">
        <h2><Icon name="post"/>Заявки и отклики</h2>
        <div className="session-aside-links">
          <Link className="accent home-panel-link" to="/studies">Мои объявления<Icon name="arrow"/></Link>
          <Link className="accent home-panel-link" to="/responses">Мои отклики<Icon name="arrow"/></Link>
        </div>
      </section>
    </aside>
  </div>;
}

export function MyStudies({ section, revision, refresh, embedded = false }: View & {
  section: 'studies' | 'responses' | 'sessions'; embedded?: boolean;
}) {
  const own = useApi<Items<Owned>>(section === 'studies' ? '/users/me/listings' : null, revision);
  const outgoing = useApi<Items<ListingResponse & StudyTime>>(section === 'responses' ? '/users/me/responses' : null, revision);
  const booked = useApi<Items<Session>>(section === 'sessions' ? '/users/me/sessions' : null, revision);
  const result = section === 'studies' ? own : section === 'responses' ? outgoing : booked;
  const heading = { studies: 'Мои объявления', responses: 'Мои отклики', sessions: 'Занятия' }[section];

  if (section === 'sessions' && !embedded) {
    if (!booked.data) return <div className="page-stack">
      <div className="row"><h1>Занятия</h1><button type="button" onClick={refresh}><Icon name="refresh"/>Обновить</button></div>
      <Loading error={booked.error}/>
    </div>;
    return <SessionsView items={booked.data.items} refresh={refresh}/>;
  }

  return <div className={embedded ? 'page-stack study-list-embedded' : 'page-stack'}>
    {!embedded && <div className="row"><h1>{heading}</h1>
      <button onClick={refresh}>Обновить</button></div>}
    {!result.data ? <Loading error={result.error}/> : !result.data.items.length ?
      <p className={embedded ? 'empty-inline' : 'card'}>Здесь пока пусто. <Link className="accent" to="/channels">Выбрать канал</Link></p> : <>
        {own.data?.items.map(listing => <OwnListing key={listing.id} listing={listing} revision={revision} refresh={refresh}/>)}
        {outgoing.data?.items.map(row => <Outgoing key={row.id} row={row} refresh={refresh}/>)}
        {booked.data?.items.map(row => <SessionCard key={row.id} row={row}/>)}
      </>}
  </div>;
}
