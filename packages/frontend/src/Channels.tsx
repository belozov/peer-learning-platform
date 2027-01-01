import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Partners } from './Booking';
import type { Channel, ChannelPost, Self } from '@plp/shared';
import { api, errorMessage, json, useApi, type Community, type Home, type Items } from './api';
import { Icon, UserInitials } from './ui';

type View = { user: Self | null; revision: number; refresh: () => void };
const categories = { question: 'Вопрос', explanation: 'Объяснение', material: 'Материал', progress: 'Прогресс' };
const dateFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'medium', timeStyle: 'short' });

function isDirectImageUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && /\.(?:jpe?g|png|webp|gif|avif)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function ChannelName({ channel }: { channel: Channel }) {
  return <><span className="disc" aria-hidden="true">{Array.from(channel.title)[0]}</span>{channel.title}</>;
}

function Loading({ error, retry }: { error?: string; retry: () => void }) {
  if (!error) return <p role="status">Загрузка…</p>;
  return <div role="alert"><p>{error}</p><button onClick={retry}>Повторить</button></div>;
}

function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }
  return { pending, run, error: error && <p role="alert">{error}</p> };
}

function Membership({ channel, user, onChange }: {
  channel: Channel; user: Self | null; onChange: (channel: Channel) => void;
}) {
  const action = useAction();
  if (!user) return <Link className="primary" to="/login">Войти и подписаться</Link>;
  return <div className="membership-control">
    <button className={channel.is_member ? '' : 'primary'} disabled={action.pending} onClick={() => action.run(async () => {
      onChange(await api<Channel>('/channels/' + channel.id + '/membership', {
        method: channel.is_member ? 'DELETE' : 'PUT',
      }));
    })}>{channel.is_member ? 'Отписаться' : 'Подписаться'}</button>
    {action.error}
  </div>;
}

function ChannelCard({ channel, user, refresh }: Pick<View, 'user' | 'refresh'> & { channel: Channel }) {
  return <article className="card channel-card">
    <div className="channel-card-title">
      <Link className="channel" to={'/channels/' + channel.id}><ChannelName channel={channel}/></Link>
      <div className="tag-list">
        <span className="pill pill-muted">{channel.topic_domain}</span>
        {channel.can_moderate && <span className="pill pill-amber"><Icon name="shield"/>Админ канала</span>}
      </div>
    </div>
    {channel.description && <p className="card-desc">{channel.description}</p>}
    <div className="row channel-card-footer">
      <small><Icon name="people"/> Участников · {channel.member_count}</small>
      <Membership channel={channel} user={user} onChange={refresh}/>
    </div>
  </article>;
}

function CreationForms({ user, revision, refresh }: View & { user: Self }) {
  const communities = useApi<Items<Community>>('/communities', revision);
  return <div className="creation-stack">
    {user.role === 'admin' && <CreationForm kind="community" refresh={refresh} communities={[]}/>}
    {communities.data ? <CreationForm kind="channel" refresh={refresh} communities={communities.data.items}/> :
      <Loading error={communities.error} retry={refresh}/>}
  </div>;
}

function CreationForm({ kind, refresh, communities }: {
  kind: 'channel' | 'community'; refresh: () => void; communities: Community[];
}) {
  const action = useAction();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const isChannel = kind === 'channel';
  const title = isChannel ? 'Создать канал' : 'Создать сообщество';
  if (isChannel && !communities.length) return <p>Каналы можно создавать в существующих сообществах.</p>;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const base = { title: form.get('title'), slug: form.get('slug'), description: form.get('description') || null };
    void action.run(async () => {
      if (isChannel) {
        const channel = await api<Channel>('/communities/' + form.get('community') + '/channels',
          json('POST', { ...base, topic_domain: form.get('topic_domain') }));
        navigate('/channels/' + channel.id);
      } else {
        await api('/communities', json('POST', base));
      }
      setOpen(false);
      refresh();
    });
  }
  return <details className="card disclosure-card" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>
    {open && <form className="editor" onSubmit={submit}>
      {isChannel && <label>Сообщество<select name="community" required>
        {communities.map(community => <option key={community.id} value={community.id}>{community.title}</option>)}
      </select></label>}
      <label>Название<input name="title" maxLength={128} required/></label>
      <label>Короткий адрес<input name="slug" pattern="[A-Za-z0-9_\-]+" maxLength={128} required/></label>
      {isChannel && <label>Тема<input name="topic_domain" maxLength={64} required/></label>}
      <label>Описание<textarea name="description"/></label>
      {action.error}
      <button className="primary" disabled={action.pending}>{title}</button>
    </form>}
  </details>;
}

export function Catalog({ search, ...view }: View & { search: string }) {
  const result = useApi<Items<Channel>>('/channels?q=' + encodeURIComponent(search), view.revision);
  return <div className="page-stack">
    <div className="page-heading catalog-heading">
      <h1>{search ? 'Поиск каналов' : 'Все каналы'}</h1>
      <p>{search ? `Результаты по запросу «${search}»` : 'Открывайте каналы, читайте одобренные публикации и подписывайтесь для поиска партнёров.'}</p>
    </div>
    {!search && view.user && <CreationForms {...view} user={view.user}/>}
    {result.data ? result.data.items.length ?
      <div className="channel-catalog">
        {result.data.items.map(channel => <ChannelCard key={channel.id} channel={channel} {...view}/>)}
      </div> :
      <section className="card empty-state">
        <h2>{search ? 'Каналы не найдены' : 'Каналов пока нет'}</h2>
        <p>{search ? 'Попробуйте изменить запрос или открыть весь каталог.' : 'Создайте первый канал или войдите, чтобы присоединиться к учебным сообществам.'}</p>
        {search ? <Link className="primary" to="/channels">Показать все каналы</Link> :
          !view.user && <Link className="primary" to="/login">Войти в Peerly</Link>}
      </section> :
      <Loading error={result.error} retry={view.refresh}/>}
  </div>;
}

type UpcomingSession = {
  id: string; status: string; scheduled_start_time: string; topic_tags: string[]; partner_name: string;
};

function HomeAside({ joined, revision, refresh }: { joined: Channel[]; revision: number; refresh: () => void }) {
  const upcoming = useApi<Items<UpcomingSession>>('/users/me/sessions', revision);
  const session = upcoming.data?.items.find(item => item.status === 'active') ??
    upcoming.data?.items.find(item => item.status === 'scheduled' &&
      Date.parse(item.scheduled_start_time) > Date.now() - 600000);

  return <aside className="home-aside" aria-label="Учебные планы">
    <section className="card home-panel">
      <h2><Icon name="calendar"/>Ближайшее занятие</h2>
      {!upcoming.data ? <Loading error={upcoming.error} retry={refresh}/> : session ? <>
        <strong>{session.topic_tags.join(' · ')}</strong>
        <small>{session.partner_name} · {dateFormat.format(new Date(session.scheduled_start_time))}</small>
        <Link className="accent home-panel-link" to={'/sessions/' + session.id}>Открыть комнату <Icon name="arrow"/></Link>
      </> : <>
        <p>В расписании пока пусто.</p>
        <Link className="accent home-panel-link" to="/sessions">Мои занятия <Icon name="arrow"/></Link>
      </>}
    </section>
    {joined.length > 0 && <section className="card home-panel">
      <h2><Icon name="hash"/>Мои каналы</h2>
      <ul className="home-channel-list">
        {joined.slice(0, 4).map(channel => <li key={channel.id}>
          <Link to={'/channels/' + channel.id}><ChannelName channel={channel}/></Link>
        </li>)}
      </ul>
      <Link className="accent home-panel-link" to="/channels">Открыть каталог <Icon name="arrow"/></Link>
    </section>}
  </aside>;
}

export function Feed({ joined, ...view }: View & { joined: Channel[] }) {
  const { user } = view;
  const result = useApi<Home>(user ? '/home' : null, view.revision);
  if (!user) return <Catalog {...view} search=""/>;
  return <div className="page-stack">
    <section className="home-hero">
      <div className="home-hero-copy">
        <h1>Учиться вместе</h1>
        <p>Найдите канал по интересам, обсудите тему и договоритесь о занятии с напарником.</p>
        <Link className="primary" to="/channels">Посмотреть каналы <Icon name="arrow"/></Link>
      </div>
      <div className="home-hero-image" aria-hidden="true"/>
    </section>
    <div className="home-columns">
      <section className="page-stack" aria-labelledby="home-feed-heading">
        <div className="page-heading">
          <h2 id="home-feed-heading">{result.data?.recommendations.length ? 'Популярные каналы' : 'Лента сообщества'}</h2>
          {!result.data?.recommendations.length && <p>Публикации из ваших каналов</p>}
        </div>
        {!result.data ? <Loading error={result.error} retry={view.refresh}/> : <>
          {result.data.posts.map(post => <PostCard key={post.id} post={post} user={user}
            channelName={joined.find(channel => channel.id === post.channel_id)?.title} refresh={view.refresh}/>)}
          {result.data.recommendations.map(channel => <ChannelCard key={channel.id} channel={channel} {...view}/>)}
          {!result.data.posts.length && !result.data.recommendations.length &&
            <section className="card empty-state">
              <h3>В ленте пока нет публикаций</h3>
              <p>Новые разборы и материалы из ваших каналов будут появляться здесь.</p>
              <Link className="accent" to="/channels">Выбрать каналы</Link>
            </section>}
        </>}
      </section>
      <HomeAside joined={joined} revision={view.revision} refresh={view.refresh}/>
    </div>
  </div>;
}

export function ChannelRoute(view: View) {
  const { id } = useParams();
  return <ChannelPage key={id} id={id!} {...view}/>;
}

function ChannelPage({ id, ...view }: View & { id: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [composing, setComposing] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState<boolean>();
  const [justSubmitted, setJustSubmitted] = useState(false);
  const result = useApi<Channel>('/channels/' + encodeURIComponent(id), view.revision);
  const [membership, setMembership] = useState<Channel>();
  const channel = membership ?? result.data;
  if (!channel) return <Loading error={result.error} retry={view.refresh}/>;

  const canModerate = channel.can_moderate || view.user?.role === 'admin';
  const showRequests = requestsOpen ?? canModerate;
  const partners = channel.is_member && Boolean(view.user) && searchParams.get('tab') === 'partners';

  return <div className="page-stack">
    <Link className="accent channel-back" to="/channels">← Каталог каналов</Link>
    <section className="card channel-hero">
      <div className="channel-hero-cover">
        <div className="channel-cover-layout">
          <div className="channel-hero-id">
            <span className="channel-badge" aria-hidden="true">{Array.from(channel.title)[0]}</span>
            <div className="channel-hero-meta">
              <h1>{channel.title}</h1>
              <div className="channel-cover-meta">
                <span>{channel.topic_domain}</span>
                <span><Icon name="people"/> Участников · {channel.member_count}</span>
                {canModerate && <span><Icon name="shield"/> Админ канала</span>}
              </div>
            </div>
          </div>
          {!partners && <div className="actions channel-actions">
            {channel.is_member && view.user && <button type="button" className="primary" aria-expanded={composing}
              onClick={() => setComposing(value => !value)}><Icon name="plus"/>Запросить публикацию</button>}
            <Membership channel={channel} user={view.user} onChange={updated => {
              setMembership(updated);
              if (!updated.is_member) {
                setComposing(false);
                if (!updated.can_moderate && view.user?.role !== 'admin') setRequestsOpen(false);
              }
              view.refresh();
            }}/>
          </div>}
        </div>
      </div>
      <div className="channel-hero-body">
        <div className="channel-subbar">
          <nav className="channel-sections" aria-label="Разделы канала">
            <Link to={'/channels/' + id} aria-current={!partners ? 'page' : undefined}>
              <Icon name="post"/>Публикации
            </Link>
            {channel.is_member && view.user && <Link to="?tab=partners" aria-current={partners ? 'page' : undefined}>
              <Icon name="people"/>Найти партнёра
            </Link>}
          </nav>
          {!partners && view.user && (channel.is_member || canModerate) &&
          <button type="button" className={'queue-toggle ' + (showRequests ? 'active' : '')}
            aria-expanded={showRequests} onClick={() => setRequestsOpen(!showRequests)}>
            <Icon name={canModerate ? 'shield' : 'clock'}/>
            {canModerate ? 'Модерация публикаций' : 'Мои заявки'}
          </button>}
        </div>
      </div>
    </section>

    {partners ? <Partners channel={channel} {...view}/> : <div className="community-columns">
      <section className="page-stack" aria-labelledby="channel-posts-heading">
      {composing && channel.is_member && <PostForm path={'/channels/' + channel.id + '/posts'} onCancel={() => setComposing(false)} refresh={() => {
        setComposing(false);
        setJustSubmitted(true);
        setRequestsOpen(true);
        view.refresh();
      }}/>}
      {justSubmitted && <div className="status-banner" role="status">
        <Icon name="clock"/>
        <span>Заявка отправлена и ожидает решения администратора канала.</span>
      </div>}
      {showRequests && view.user && (channel.is_member || canModerate) &&
        <PostRequests id={channel.id} canModerate={canModerate} revision={view.revision} refresh={view.refresh}/>}
      <div className="page-heading">
        <h2 id="channel-posts-heading">Публикации канала</h2>
      </div>
      <ChannelPosts channel={channel} canModerate={canModerate} {...view}/>
      </section>
      <aside className="community-aside" aria-label="Информация о канале">
        <section className="card home-panel">
          <h2><Icon name="hash"/>О канале</h2>
          {channel.description && <p>{channel.description}</p>}
          <p>{channel.is_member
            ? 'Новые публикации становятся видны после одобрения администратором канала.'
            : 'Подпишитесь, чтобы отправлять публикации и искать партнёров для занятий.'}</p>
          {channel.is_member && <Link className="accent home-panel-link" to="?tab=partners">
            Перейти к подбору <Icon name="arrow"/>
          </Link>}
        </section>
      </aside>
    </div>}
  </div>;
}

function ChannelPosts({ channel, canModerate, revision, user, refresh }: View & { channel: Channel; canModerate: boolean }) {
  const path = '/channels/' + channel.id + '/posts';
  const result = useApi<Items<ChannelPost>>(path, revision);
  return <>
    {result.data ? result.data.items.length ?
      result.data.items.map(post => <PostCard key={post.id} post={post} user={user} member={channel.is_member} canModerate={canModerate} refresh={refresh}/>) :
      <section className="card empty-state"><p>Одобренных публикаций пока нет.</p></section> :
      <Loading error={result.error} retry={refresh}/>}
  </>;
}

type PostRequest = ChannelPost & { publication_status: 'pending' | 'rejected' };

function PostRequests({ id, canModerate, revision, refresh }: {
  id: string; canModerate: boolean; revision: number; refresh: () => void;
}) {
  const path = '/channels/' + id + '/post-requests';
  const result = useApi<Items<PostRequest>>(path, revision);
  const action = useAction();
  const pendingCount = result.data?.items.filter(item => item.publication_status === 'pending').length ?? 0;

  return <section className={'card moderation-card ' + (canModerate ? 'moderation-admin' : 'moderation-member')}
    aria-label={canModerate ? 'Модерация публикаций' : 'Мои заявки'}>
    <div className="row">
      <div className="moderation-heading">
        <span className={'activity-icon ' + (canModerate ? 'activity-icon-accent' : 'activity-icon-amber')}>
          <Icon name={canModerate ? 'shield' : 'clock'}/>
        </span>
        <div>
          <h2>{canModerate ? 'Заявки на публикацию' : 'Мои заявки на публикацию'}</h2>
          <small>{canModerate
            ? 'Проверьте текст и вложенное фото перед публикацией в ленту канала.'
            : 'Статус ваших заявок виден только вам и администратору канала.'}</small>
        </div>
      </div>
      <div className="actions">
        {result.data && <span className={'pill ' + (pendingCount ? 'pill-amber' : 'pill-mint')}>
          {pendingCount ? `Ожидают решения: ${pendingCount}` : 'Новых заявок нет'}
        </span>}
        <button type="button" onClick={refresh}>Обновить</button>
      </div>
    </div>
    {action.error}
    {!result.data ? <Loading error={result.error} retry={refresh}/> :
      result.data.items.length ? <div className="request-list">
        {result.data.items.map(post => <article key={post.id} className="request-item">
          <div className="meta">
            <UserInitials name={post.author.display_name} size="sm"/>
            <strong>{post.author.display_name}</strong>
            <time dateTime={post.created_at}>{dateFormat.format(new Date(post.created_at))}</time>
            <span className="pill pill-muted">{categories[post.post_type]}</span>
            <span className={'pill ' + (post.publication_status === 'pending' ? 'pill-amber' : 'pill-rose')}>
              {post.publication_status === 'pending' ? 'Ожидает решения' : 'Отклонена'}
            </span>
          </div>
          <p className="post-content">{post.body}</p>
          {post.external_links.map((link, index) => <PostAttachment key={link + ':' + index} link={link}/>)}
          {canModerate && post.publication_status === 'pending' && <div className="actions">
            <button type="button" className="primary" disabled={action.pending}
              onClick={() => action.run(async () => {
                await api(path + '/' + post.id + '/approve', { method: 'PUT' });
                refresh();
              })}><Icon name="check"/>Опубликовать</button>
            <button type="button" className="danger-outline" disabled={action.pending}
              onClick={() => action.run(async () => {
                await api(path + '/' + post.id + '/reject', { method: 'PUT' });
                refresh();
              })}><Icon name="x"/>Отклонить</button>
          </div>}
        </article>)}
      </div> : <p className="empty-inline">Заявок на рассмотрении пока нет.</p>}
  </section>;
}

function PostForm({ path, post, onCancel, refresh }: {
  path: string; post?: ChannelPost; onCancel?: () => void; refresh: () => void;
}) {
  const action = useAction();
  const initialPhoto = post?.external_links.find(isDirectImageUrl) ?? '';
  const initialOtherLinks = post?.external_links.filter(link => link !== initialPhoto).join('\n') ?? '';
  const [photoUrl, setPhotoUrl] = useState(initialPhoto);
  const [previewFailed, setPreviewFailed] = useState(false);
  const photoHelp = useId();
  const linkHelp = useId();

  const trimmedPhoto = photoUrl.trim();
  const photoValid = Boolean(trimmedPhoto) && isDirectImageUrl(trimmedPhoto);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void action.run(async () => {
      const otherLinks = String(form.get('links') ?? '').split(/\r?\n/).map(link => link.trim()).filter(Boolean);
      const external_links = [...new Set([...(trimmedPhoto ? [trimmedPhoto] : []), ...otherLinks])];
      await api(path, json(post ? 'PATCH' : 'POST', {
        body: String(form.get('body')).trim(), post_type: form.get('category'), external_links,
      }));
      if (!post) {
        element.reset();
        setPhotoUrl('');
        setPreviewFailed(false);
      }
      refresh();
    });
  }

  return <section className="card composer-card" aria-label={post ? 'Редактирование публикации' : 'Запросить публикацию'}>
    {!post && <div className="composer-heading">
      <div>
        <h2>Запросить публикацию</h2>
        <small>Запись появится в ленте канала после одобрения администратором канала.</small>
      </div>
      {onCancel && <button type="button" className="icon-btn" aria-label="Свернуть форму" onClick={onCancel}><Icon name="x"/></button>}
    </div>}
    <form className="editor" onSubmit={submit}>
      <label>Категория<select name="category" defaultValue={post?.post_type ?? 'question'}>
        {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Текст публикации<textarea name="body" defaultValue={post?.body} minLength={10} maxLength={5000} required placeholder="Опишите вопрос, разбор или материал (от 10 символов)"/></label>

      <div className="photo-box">
        <div className="row">
          <span className="photo-box-title"><Icon name="image"/>Фотография к записи</span>
          {trimmedPhoto && <button type="button" className="plain accent" onClick={() => { setPhotoUrl(''); setPreviewFailed(false); }}>Убрать фото</button>}
        </div>
        <label>Прямая HTTPS-ссылка на изображение
          <input type="url" value={photoUrl} aria-describedby={photoHelp} placeholder="https://example.com/scheme.png"
            onChange={event => { setPhotoUrl(event.target.value); setPreviewFailed(false); }}/>
          <small id={photoHelp}>Поддерживаются прямые HTTPS-ссылки на JPG, PNG, WebP, GIF и AVIF.</small>
        </label>
        {trimmedPhoto && !photoValid && <p className="field-warn">Укажите прямую HTTPS-ссылку, оканчивающуюся на .jpg, .png, .webp, .gif или .avif.</p>}
        {photoValid && !previewFailed && <div className="photo-preview">
          <div className="row"><small>Предпросмотр в публикации</small><span className="pill pill-mint">Готово к отправке</span></div>
          <img src={trimmedPhoto} alt="Предпросмотр фотографии к публикации" referrerPolicy="no-referrer" onError={() => setPreviewFailed(true)}/>
        </div>}
        {photoValid && previewFailed && <p className="field-warn">Не удалось загрузить предпросмотр по этой ссылке — проверьте доступность изображения.</p>}
      </div>

      <label>Дополнительные ссылки (по одной на строку)
        <textarea name="links" rows={2} aria-describedby={linkHelp} defaultValue={initialOtherLinks} placeholder="https://docs.flutter.dev/..."/>
        <small id={linkHelp}>Обычные ссылки отобразятся под текстом публикации.</small>
      </label>

      {action.error}
      {post && <small>После правки публикация снова попадёт на модерацию.</small>}
      <div className="actions">
        <button className="primary" disabled={action.pending}>Отправить на модерацию</button>
        {onCancel && <button type="button" onClick={onCancel}>Отмена</button>}
      </div>
    </form>
  </section>;
}

function PostAttachment({ link }: { link: string }) {
  const [failed, setFailed] = useState(false);
  const image = isDirectImageUrl(link);

  if (!image || failed) return <p className="post-link">
    <a className="accent" href={link} target="_blank" rel="noreferrer">{image ? 'Открыть картинку по ссылке ↗' : link}</a>
  </p>;

  return <figure className="post-photo">
    <a className="post-image" href={link} target="_blank" rel="noreferrer">
      <img src={link} alt="Картинка к публикации" loading="lazy" decoding="async"
        referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
    </a>
    <figcaption>
      <span>Прикреплённое изображение</span>
      <a className="accent" href={link} target="_blank" rel="noreferrer">Открыть оригинал ↗</a>
    </figcaption>
  </figure>;
}

function PostCard({ post, user, member = true, canModerate = false, channelName, refresh }: {
  post: ChannelPost; user: Self | null; member?: boolean; canModerate?: boolean; channelName?: string; refresh: () => void;
}) {
  const action = useAction();
  const author = member && post.author.id === user?.id;
  const path = '/posts/' + post.id;
  function update(method: string, suffix = '') {
    void action.run(async () => {
      await api(path + suffix, { method });
      refresh();
    });
  }
  return <article className="card post-card">
    <div className="meta">
      <UserInitials name={post.author.display_name} size="sm"/>
      <div className="post-author-meta">
        <strong>{post.author.display_name}</strong>
        <div className="post-byline">
          {channelName && <Link className="accent" to={'/channels/' + post.channel_id}>{channelName}</Link>}
          <time dateTime={post.created_at}>{dateFormat.format(new Date(post.created_at))}</time>
        </div>
      </div>
      <span className={'tag ' + (post.post_type === 'question' ? 'question' : '')}>{categories[post.post_type]}</span>
    </div>
    <p className="post-content">{post.body}</p>
    {post.external_links.map((link, index) => <PostAttachment key={link + ':' + index} link={link}/>)}
    <div className="actions post-footer">
      {author || !user || !member ? <small className="helpful-static"><Icon name="up"/>Полезно · {post.helpful_count}</small> :
        <button disabled={action.pending} onClick={() => update('PUT', '/helpful')}><Icon name="up"/>Полезно · {post.helpful_count}</button>}
      {author && <button disabled={action.pending} onClick={() => {
        if (window.confirm('Удалить публикацию?')) update('DELETE');
      }}>Удалить</button>}
      {(canModerate || user?.role === 'admin') && <button disabled={action.pending} onClick={() => update('PUT', '/hidden')}>Скрыть</button>}
    </div>
    {author && <details className="edit-post-details"><summary>Редактировать</summary>
      <PostForm key={JSON.stringify([post.body, post.post_type, post.external_links])} path={path} post={post} refresh={refresh}/>
    </details>}
    {action.error}
  </article>;
}
