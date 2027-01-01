import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { channels, listings, people, posts, type Person, type Listing, type Post } from './fixtures';
import { Author, Avatar, Brand, ChannelLabel, Icon } from './ui';
import { createAccount, DemoAccess, type DemoAccount, type LearningProfile } from './DemoAccount';
import { OwnerInfo, ProfileEditor } from './ProfileEditor';

function useSelection(initial: string[] = []) {
  const [ids, setIds] = useState(initial);
  return {
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => setIds(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id])
  };
}
type Selection = ReturnType<typeof useSelection>;

function PostCard({post, saved, votes}: {post: Post; saved: Selection; votes: Selection}) {
  const [open, setOpen] = useState(false);
  const channel = channels.find(c => c.id === post.channel)!;
  return <article>
    <div className="meta">
      <Author id={post.author}/><Link to={'/channels/'+channel.id}>{channel.name}</Link><span>{post.time}</span>
      <span className={'tag '+(post.kind === 'Вопрос' ? 'question' : '')}>{post.kind}</span>
    </div>
    <h2><button className="plain" aria-expanded={open} onClick={() => setOpen(!open)}>{post.title}</button></h2>
    <p>{post.body}</p>
    <div className="actions">
      <button aria-label={'Полезно, голосов '+(post.votes + Number(votes.has(post.id)))} aria-pressed={votes.has(post.id)} onClick={() => votes.toggle(post.id)}><Icon name="up"/>{post.votes + Number(votes.has(post.id))}</button>
      <button aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="chat"/>2 ответа</button>
      <button aria-pressed={saved.has(post.id)} onClick={() => saved.toggle(post.id)}><Icon name="bookmark"/>{saved.has(post.id) ? 'Сохранено' : 'Сохранить'}</button>
    </div>
    {open && <div className="thread"><Author id={post.author === 'aliya' ? 'daniyar' : 'aliya'}/><p>{post.reply}</p>
      <div className="thread"><Author id={post.author}/><p>{post.follow}</p></div></div>}
  </article>;
}

function ListingCard({item, responses, recommended, reason}: {
  item: Listing; responses: Selection; recommended: boolean; reason?: string;
}) {
  const [message, setMessage] = useState('');
  return <article>
    <div className="meta"><Author id={item.author}/><Link to={'/channels/'+item.channel+'/partners'}>{channels.find(c => c.id === item.channel)?.name}</Link>
      {recommended && <span className="tag recommendation">Наиболее рекомендованный</span>}</div>
    <h2>{item.title}</h2>
    <div className="time"><Icon name="calendar"/>{item.time}</div>
    <dl><dt>Хочу разобрать</dt><dd>{item.need}</dd><dt>Могу показать</dt><dd>{item.offer}</dd></dl>
    <details>
      <summary>Подробнее о занятии</summary>
      {reason && <p>{reason}.</p>}
      <p>Встреча один на один в текстовом чате.</p>
      {responses.has(item.id) ? <p role="status">Демоотклик сохранён до перезагрузки страницы.</p> :
        <form onSubmit={event => {event.preventDefault(); if (message.trim()) responses.toggle(item.id);}}>
          <label>Что вы можете показать в ответ?
            <textarea required value={message} onChange={event => setMessage(event.target.value)}/>
          </label>
          <button className="primary" disabled={!message.trim()}>Откликнуться в демо</button>
        </form>}
    </details>
  </article>;
}

function Profile({profile, renderListings}: {profile: LearningProfile; renderListings: (author: Person) => React.ReactNode}) {
  const {id = 'me'} = useParams();
  if (!Object.hasOwn(people, id)) return <Missing/>;
  const author = id as Person;
  const person = author === 'me' ? profile : people[author];
  return <><h1><Avatar id={author}/>{person.name}</h1>
    {person.bio && <p>{person.bio}</p>}
    {person.skills && <p>Навыки · {person.skills}</p>}
    {author === 'me' && <OwnerInfo profile={profile}/>}
    <h2>Активные объявления</h2>{renderListings(author)}</>;
}

function Missing() {
  return <><h1>Страница не найдена</h1><Link className="accent" to="/">На главную</Link></>;
}

const navigation = [
  ['/', 'home', 'Главная'], ['/channels', 'hash', 'Все каналы'], ['/sessions', 'calendar', 'Занятия'],
  ['/friends', 'people', 'Друзья'], ['/saved', 'bookmark', 'Сохранённое']
] as const;
const popular = [...channels].sort((a,b) => b.members - a.members);

export default function Preview() {
  const location = useLocation();
  const navigate = useNavigate();
  const query = new URLSearchParams(location.search);
  const [accounts, setAccounts] = useState(() => [createAccount(query.get('demo') === 'new')]);
  const current = accounts[0]!;
  const update = (account: DemoAccount) => setAccounts([account, ...accounts.filter(a => a.email !== account.email)]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main')?.focus({preventScroll: true});
  }, [location.pathname]);
  if (location.pathname === '/login' || location.pathname === '/register') {
    return <DemoAccess key={location.pathname} register={location.pathname === '/register'} accounts={accounts}
      enter={account => {update(account); navigate('/');}}/>;
  }
  return <Workspace key={current.email} account={current} update={update} demo={query.get('demo')} search={query.get('q') ?? ''}/>;
}

function Workspace({account, update, demo, search}: {
  account: DemoAccount; update: (account: DemoAccount) => void; demo: string | null; search: string;
}) {
  const {pathname} = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const newcomer = !account.hasSession;
  const membership = {
    has: (id: string) => account.subscriptions.includes(id),
    toggle: (id: string) => update({...account, subscriptions: account.subscriptions.includes(id)
      ? account.subscriptions.filter(item => item !== id) : [...account.subscriptions, id]}),
  };
  const saved = useSelection();
  const votes = useSelection();
  const responses = useSelection();
  const joined = channels.filter(c => membership.has(c.id));
  const channel = channels.find(c => pathname === '/channels/'+c.id || pathname === '/channels/'+c.id+'/partners');
  const partners = pathname.endsWith('/partners');
  const visiblePosts = posts.filter(p => membership.has(p.channel));
  const visibleListings = listings.filter(l => membership.has(l.channel));

  function feed(items: readonly Post[]) {
    return items.length ? items.map(post => <PostCard key={post.id} post={post} saved={saved} votes={votes}/>) : <p>Публикаций пока нет.</p>;
  }

  function offers(items: readonly Listing[], ranked = false) {
    return items.length ? items.map(item => <ListingCard key={item.id} item={item}
      responses={responses} recommended={ranked && !newcomer && item.recommended}
      reason={newcomer ? undefined : item.reason}/>) : <p>Доступных объявлений пока нет.</p>;
  }

  function catalog(term = '') {
    const matches = popular.filter(c => c.name.toLowerCase().includes(term.trim().toLowerCase()));
    return matches.length ? matches.map(c => <article key={c.id}>
      <div className="row"><Link className="channel" to={'/channels/'+c.id}><ChannelLabel channel={c}/></Link>
        <button onClick={() => membership.toggle(c.id)}>{membership.has(c.id) ? 'Отписаться' : 'Подписаться'}</button></div>
      <p>{c.description}</p><small>Участников · {c.members.toLocaleString('ru')}</small>
    </article>) : <p>Каналы не найдены. <Link className="accent" to="/channels">Показать все</Link></p>;
  }

  function channelPage() {
    if (!channel) return <Missing/>;
    const member = membership.has(channel.id);
    const path = '/channels/'+channel.id;
    return <>
      <div className="row">
        <div><h1><ChannelLabel channel={channel}/></h1><small>Участников · {channel.members.toLocaleString('ru')}</small></div>
        <button className={member ? '' : 'primary'} onClick={() => membership.toggle(channel.id)}>{member ? 'Отписаться' : 'Подписаться'}</button>
      </div>
      <nav className="tabs" aria-label="Раздел канала">
        <NavLink end to={path}>Публикации</NavLink><NavLink to={path+'/partners'}>Найти партнёра</NavLink>
      </nav>
      {!member ? <p>Подпишитесь на канал, чтобы увидеть публикации и объявления.</p> :
        partners ? offers(visibleListings.filter(l => l.channel === channel.id), true) : feed(visiblePosts.filter(p => p.channel === channel.id))}
    </>;
  }

  return <>
    <header onClick={() => setMenu(false)}>
      <button className="mobile" aria-label="Меню" aria-expanded={menu} onClick={event => {event.stopPropagation(); setMenu(!menu);}}><Icon name="menu"/></button>
      <Brand/><Link className="tag question" to="/login" title="Вход в деморежим">Демо</Link>
      <form role="search" key={search} onSubmit={event => {
        event.preventDefault();
        setMenu(false);
        navigate('/channels?q='+encodeURIComponent(String(new FormData(event.currentTarget).get('q') ?? '')));
      }}><Icon name="search"/><input name="q" type="search" defaultValue={search} placeholder="Поиск каналов" aria-label="Поиск каналов"/></form>
      <Link className="author" to="/profile" aria-label="Мой профиль"><Avatar id="me"/><span>{account.profile.name}</span></Link>
    </header>
    {menu && <button className="shade" aria-label="Закрыть меню" onClick={() => setMenu(false)}/>}
    <nav className={'sidebar '+(menu ? 'open' : '')} aria-label="Основная навигация" onClick={() => setMenu(false)}>
      {navigation.map(([path,icon,title]) => <NavLink end key={path} to={path}><Icon name={icon}/>{title}</NavLink>)}
      <h3>Мои каналы</h3>
      {joined.map(c => <NavLink key={c.id} to={'/channels/'+c.id}><ChannelLabel channel={c}/></NavLink>)}
      {!joined.length && <Link to="/channels">Выбрать каналы</Link>}
      <footer>
        {!newcomer && <Link className="upcoming" to="/sessions">
          <span><Icon name="calendar"/>Следующее занятие</span>Алгоритмы<small>Завтра · 15:00</small>
        </Link>}
        <div className="demo"><Link to="/login">Вход</Link> · <Link to="/register">Регистрация</Link></div>
        <div className="demo">Демо · <a href={newcomer ? '/?demo=member' : '/?demo=new'}>{newcomer ? 'С подписками' : 'Я новичок'}</a></div>
      </footer>
    </nav>
    <div className="layout" key={pathname}>
      <main tabIndex={-1}>
        {demo === 'loading' ? <p role="status">Загружаем ленту…</p> : demo === 'error' ?
          <div role="alert"><p>Не удалось загрузить данные.</p><Link className="accent" to={pathname}>Повторить</Link></div> :
          <Routes>
            <Route path="/" element={joined.length ? <><h1>Главная</h1><small>Свежие публикации из ваших каналов</small>{feed(visiblePosts)}</> :
              <><h1>Популярные каналы</h1><p>Подпишитесь на каналы, чтобы собрать свою ленту.</p>{catalog()}</>}/>
            <Route path="/channels" element={<><h1>{search ? 'Поиск каналов' : 'Все каналы'}</h1>{catalog(search)}</>}/>
            <Route path="/channels/:id" element={channelPage()}/>
            <Route path="/channels/:id/partners" element={channelPage()}/>
            <Route path="/profile/edit" element={<ProfileEditor profile={account.profile} save={profile => {
              update({...account, profile});
              navigate('/profile');
            }}/>}/>
            <Route path="/profile/:id?" element={<Profile profile={account.profile} renderListings={author => offers(visibleListings.filter(l => l.author === author))}/>}/>
            <Route path="/sessions" element={<>
              <h1>Мои занятия</h1>
              {newcomer ? <p>Запланированных занятий нет.</p> : <article>
                <Author id="aliya"/><h2>Алгоритмы · Подготовка к экзамену</h2>
                <div className="time"><Icon name="calendar"/>Завтра · 15:00–15:45</div>
              </article>}
              <Link className="accent" to="/channels">Выбрать канал</Link>
            </>}/>
            <Route path="/friends" element={<><h1>Друзья</h1>{newcomer ? <p>Друзей пока нет.</p> : <article><Author id="aliya"/></article>}</>}/>
            <Route path="/saved" element={<><h1>Сохранённое</h1>{feed(visiblePosts.filter(p => saved.has(p.id)))}</>}/>
            <Route path="*" element={<Missing/>}/>
          </Routes>}
      </main>
      <aside>
        {channel ? <>
          <section><h3>О канале</h3><p>{channel.description}</p>
            {membership.has(channel.id) && <Link className="primary" to={'/channels/'+channel.id+(partners ? '' : '/partners')}>{partners ? 'Публикации' : 'Найти партнёра'}<Icon name="arrow"/></Link>}
          </section>
          {membership.has(channel.id) && <section><h3>Авторы канала</h3>
            {[...new Set([...visiblePosts,...visibleListings].filter(p => p.channel === channel.id).map(p => p.author))].map(id => <Author key={id} id={id}/>)}
          </section>}
          <section><h3>Правила канала</h3><ol><li>Пишите по теме.</li><li>Обсуждайте решения, а не людей.</li><li>Не публикуйте чужие данные.</li></ol></section>
        </> : <section><h3>Популярные каналы</h3>
          {popular.map(c => <Link key={c.id} to={'/channels/'+c.id}><ChannelLabel channel={c}/><small>{c.members.toLocaleString('ru')}</small></Link>)}
          <Link className="accent" to="/channels">Все каналы <Icon name="arrow"/></Link>
        </section>}
      </aside>
    </div>
  </>;
}
