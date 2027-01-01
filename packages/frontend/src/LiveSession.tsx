import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi, type Items } from './api';
import { sessionLabels, sessionPillClass, type Session } from './Booking';
import { PostSession } from './PostSession';
import { Icon, UserInitials } from './ui';

type Snapshot = {
  type: 'state';
  status: Session['status'];
  server_time: string;
  elapsed_seconds: number;
  remaining_seconds: number;
  allowance_seconds: number;
  confirmed: boolean;
  partner_confirmed: boolean;
  partner_connected: boolean;
  end_reason: string | null;
};
type Message = { id: string; sender_id: string; message_body: string; server_timestamp: string };
type Frame = Snapshot | { type: 'history'; items: Message[] } |
  { type: 'message'; item: Message } | { type: 'error'; code: string };
type Command = { type: 'start' | 'end' | 'cancel' } | { type: 'message'; body: string };
type Connection = 'connecting' | 'ready' | 'retrying' | 'denied';

const errors: Record<string, string> = {
  ALLOWANCE_EXHAUSTED: 'Дневной лимит исчерпан у одного из участников.',
  STATE_CONFLICT: 'Действие недоступно в текущем состоянии занятия.',
  INVALID_INPUT: 'Проверьте текст сообщения.',
};
const reasons: Record<string, string> = {
  blocked: 'Связь между участниками заблокирована.',
  allowance_exhaustion: 'Дневной лимит исчерпан.',
  scheduled_end: 'Запланированное время закончилось.',
  connection_interruption: 'Не удалось восстановить связь за 60 секунд.',
  manual_exit: 'Один из участников завершил занятие.',
};
const time = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeStyle: 'short' });

function duration(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function useSessionSocket(id: string) {
  const socket = useRef<WebSocket>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    let retry: number | undefined;
    let timeout: number | undefined;
    let delay = 500;

    function connect() {
      const url = new URL('/api/v1/ws/' + id, window.location.origin);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(url);
      socket.current = ws;
      // The gateway sends a snapshot every second, including when the room is idle.
      function expectSnapshot() {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(() => ws.close(), 12000);
      }
      expectSnapshot();

      ws.onmessage = event => {
        if (stopped) return;
        const frame = JSON.parse(event.data) as Frame;
        switch (frame.type) {
          case 'state':
            expectSnapshot();
            delay = 500;
            setSnapshot(frame);
            setConnection('ready');
            break;
          case 'history':
            setMessages(frame.items);
            break;
          case 'message':
            setMessages(current => current.some(item => item.id === frame.item.id) ? current : [...current, frame.item]);
            break;
          case 'error':
            setError(errors[frame.code] ?? 'Сервис отклонил действие.');
        }
      };
      ws.onclose = event => {
        window.clearTimeout(timeout);
        if (stopped) return;
        socket.current = null;
        if (event.code === 1008) {
          setConnection('denied');
          setSnapshot(undefined);
          setMessages([]);
          return;
        }
        setConnection('retrying');
        retry = window.setTimeout(connect, delay);
        delay = Math.min(delay * 2, 5000);
      };
    }

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearTimeout(timeout);
      socket.current?.close();
      socket.current = null;
    };
  }, [id]);

  function send(command: Command) {
    const ws = socket.current;
    if (connection !== 'ready' || ws?.readyState !== WebSocket.OPEN) return false;
    setError('');
    ws.send(JSON.stringify(command));
    return true;
  }

  return { connection, snapshot, messages, error, send };
}

export function LiveSession({ userId }: { userId: string }) {
  const { id } = useParams();
  const { data, error } = useApi<Items<Session>>('/users/me/sessions', 0);
  const session = data?.items.find(item => item.id === id);

  if (!session) {
    return <div className="page-stack">
      <Link className="accent session-back" to="/sessions">← Все занятия</Link>
      <section className="card empty-state">
        <h1>{error ? 'Ошибка загрузки' : data ? 'Занятие недоступно' : 'Занятие'}</h1>
        <p role={error || data ? 'alert' : 'status'}>
          {error ?? (data ? 'Занятие недоступно или у вас нет прав на его просмотр.' : 'Загружаем занятие…')}
        </p>
        {data && <Link className="primary" to="/sessions">Вернуться к списку занятий</Link>}
      </section>
    </div>;
  }

  return <Room key={session.id} session={session} userId={userId}/>;
}

function Room({ session, userId }: { session: Session; userId: string }) {
  const { connection, snapshot, messages, error, send } = useSessionSocket(session.id);
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const status = snapshot?.status ?? session.status;
  const ready = connection === 'ready';
  const active = status === 'active';
  const scheduled = status === 'scheduled';
  const ended = status === 'ended';
  const archived = ended || status === 'cancelled' || status === 'no_show';
  const canStart = ready && snapshot && !snapshot.confirmed && snapshot.allowance_seconds > 0 &&
    Date.parse(snapshot.server_time) >= Math.ceil(Date.parse(session.scheduled_start_time) / 1000) * 1000;

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function sendDraft() {
    const body = draft.trim();
    if (active && body && send({ type: 'message', body })) setDraft('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendDraft();
  }

  function onDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendDraft();
    }
  }

  const partnerStatusText = !snapshot ? 'Проверяем подключение…' :
    snapshot.partner_connected
      ? scheduled && snapshot.partner_confirmed ? 'Партнёр готов начать' : 'Партнёр на связи'
      : active ? 'Партнёр потерял связь' : 'Ждём подключения партнёра';

  const compactTimerLabel = snapshot
    ? active ? duration(snapshot.remaining_seconds)
      : ended ? duration(snapshot.elapsed_seconds)
      : duration(snapshot.allowance_seconds)
    : null;
  const compactTimerCaption = active ? 'Осталось' : ended ? 'Длилось' : 'Лимит';

  return <div className="page-stack session-page">
    <header className={'card session-header' + (active ? ' session-header-live' : '')}>
      <div className="session-header-top">
        <Link className="accent session-back" to="/sessions">← Все занятия</Link>
        <div className="session-header-badges">
          <span className={sessionPillClass[status]}>
            {active && <span className="live-dot" aria-hidden="true"/>}
            {sessionLabels[status]}
          </span>
          {compactTimerLabel && <span className="session-mobile-timer" aria-label={compactTimerCaption + ': ' + compactTimerLabel}>
            <Icon name="clock"/>
            <strong>{compactTimerLabel}</strong>
          </span>}
        </div>
      </div>

      <div className="session-header-main">
        <div className="session-header-copy">
          <h1>{session.topic_tags.join(' · ')}</h1>
          <div className="session-header-meta">
            <span className="session-header-partner">
              <UserInitials name={session.partner_name} size="sm"/>
              <strong>{session.partner_name}</strong>
            </span>
            <span className="session-header-time">
              <Icon name="calendar"/>
              {dateTime.format(new Date(session.scheduled_start_time))} · {session.duration_minutes} мин
            </span>
          </div>
        </div>
      </div>
    </header>

    {connection === 'connecting' && <div className="session-banner session-banner-info" role="status">
      <Icon name="wifi"/>
      <span>Подключаемся к комнате занятия…</span>
    </div>}

    {connection === 'retrying' && <div className="session-banner session-banner-warn" role="status">
      <Icon name="alert"/>
      <span>Связь прервалась. Переподключаемся к серверу… История сообщений восстановится автоматически.</span>
    </div>}

    {connection === 'denied' && <div className="session-banner session-banner-danger" role="alert">
      <Icon name="alert"/>
      <span>Доступ к занятию закрыт. Проверьте, что вы вошли под нужным аккаунтом.</span>
    </div>}

    {ready && active && snapshot && !snapshot.partner_connected && <div className="session-banner session-banner-warn" role="status">
      <Icon name="wifi"/>
      <span>Партнёр потерял связь. Ждём переподключения (до 60 секунд).</span>
    </div>}

    {error && ready && <div className="session-banner session-banner-danger" role="alert">
      <Icon name="alert"/>
      <span>{error}</span>
    </div>}

    <div className={'session-workspace' + (archived ? ' session-workspace-archive' : '')}>
      <div className="page-stack session-main">
        {scheduled && connection !== 'denied' && <section className="card session-waiting" aria-label="Ожидание начала занятия">
          <div className="session-waiting-head">
            <span className="activity-icon activity-icon-accent"><Icon name="clock"/></span>
            <div>
              <h2>Ожидание начала занятия</h2>
              <p>Чат и отсчёт времени откроются автоматически, как только оба участника подтвердят старт.</p>
            </div>
          </div>

          <div className="session-readiness-grid">
            <div className={'session-readiness-item' + (snapshot?.confirmed ? ' is-ready' : '')}>
              <span className="session-readiness-dot" aria-hidden="true"/>
              <div>
                <strong>Вы</strong>
                <small>{snapshot?.confirmed ? 'Старт подтверждён' : canStart ? 'Можно подтвердить старт' : 'Ожидание времени начала'}</small>
              </div>
            </div>
            <div className={'session-readiness-item' + (snapshot?.partner_confirmed ? ' is-ready' : snapshot?.partner_connected ? ' is-online' : '')}>
              <span className="session-readiness-dot" aria-hidden="true"/>
              <div>
                <strong>{session.partner_name}</strong>
                <small>{partnerStatusText}</small>
              </div>
            </div>
          </div>

          {ready && snapshot?.allowance_seconds === 0 && <p className="field-warn">Дневной лимит исчерпан. Занятие не может начаться сегодня по UTC.</p>}
        </section>}

        {(active || ended) && connection !== 'denied' && <section className={'card session-chat-panel' + (active ? ' is-live' : ' is-archive')}>
          <div className="row session-chat-head">
            <div className="session-chat-title">
              <h2><Icon name="chat"/>{ended ? 'История чата' : 'Чат занятия'}</h2>
              <small>{messages.length ? `Сообщений: ${messages.length}` : 'Переписка сохраняется на сервере'}</small>
            </div>
            {active && snapshot && <span className={snapshot.partner_connected ? 'pill pill-mint' : 'pill pill-amber'}>
              {snapshot.partner_connected ? 'Партнёр в комнате' : 'Партнёр переподключается'}
            </span>}
            {ended && <span className="pill pill-muted">Только чтение</span>}
          </div>

          <div ref={logRef} role="log" aria-label="Сообщения" className="session-messages-log">
            {!messages.length ? <div className="session-chat-empty">
              <p>{active ? 'Сообщений пока нет. Напишите партнёру, чтобы начать разбор темы.' : 'В этом занятии не было сообщений.'}</p>
            </div> : messages.map(item => {
              const own = item.sender_id === userId;
              return <div className={'session-msg ' + (own ? 'session-msg-own' : 'session-msg-partner')} key={item.id}>
                <div className="session-msg-meta">
                  <strong>{own ? 'Вы' : session.partner_name}</strong>
                  <time dateTime={item.server_timestamp}>{time.format(new Date(item.server_timestamp))}</time>
                </div>
                <p>{item.message_body}</p>
              </div>;
            })}
          </div>

          {active && <form className="session-compose-bar" onSubmit={submit}>
            <label className="sr-only" htmlFor="session-draft">Сообщение</label>
            <textarea
              id="session-draft"
              rows={2}
              maxLength={4000}
              placeholder={ready ? 'Напишите сообщение… (Enter — отправить)' : 'Ожидание восстановления связи…'}
              value={draft}
              onKeyDown={onDraftKeyDown}
              onChange={event => setDraft(event.target.value)}
            />
            <button type="submit" className="primary session-send-btn" disabled={!ready || !draft.trim()}>
              <Icon name="send"/>
              <span>Отправить</span>
            </button>
          </form>}
        </section>}

        {(status === 'no_show' || status === 'cancelled') && <section className="card empty-state">
          <h2>{status === 'no_show' ? 'Занятие не состоялось' : 'Занятие отменено'}</h2>
          <p>{status === 'no_show'
            ? 'Подтверждение старта от обоих участников не поступило в течение 10 минут после начала. Дневной лимит не списан.'
            : 'Занятие было отменено до начала. Дневной лимит не списан.'}</p>
          <Link className="primary" to="/sessions">К списку занятий</Link>
        </section>}

        {ended && connection !== 'denied' && <div className="session-archive-post">
          <PostSession id={session.id}/>
        </div>}
      </div>

      <aside className="session-sidebar" aria-label="Таймер и управление занятием">
        <section className="card session-timer-card">
          <div className="row session-side-head">
            <h2><Icon name="clock"/>Серверный таймер</h2>
            {connection === 'retrying' && <span className="pill pill-amber">Кэш</span>}
          </div>

          {snapshot ? <div className="session-timer-grid" aria-label={ready ? 'Время занятия' : 'Последние данные сервера'}>
            {active && <div className="session-timer-box session-timer-primary">
              <span>До завершения</span>
              <strong>{duration(snapshot.remaining_seconds)}</strong>
            </div>}
            {(active || ended) && <div className="session-timer-box">
              <span>Время занятия</span>
              <strong>{duration(snapshot.elapsed_seconds)}</strong>
            </div>}
            <div className="session-timer-box">
              <span>Остаток лимита · UTC</span>
              <strong>{duration(snapshot.allowance_seconds)}</strong>
            </div>
          </div> : <p className="empty-inline">Ожидаем данные таймера от сервера…</p>}

          {ready && snapshot && (scheduled || active) && <div className="session-presence-row" role="status">
            <span className={'presence-dot ' + (snapshot.partner_connected ? 'is-online' : 'is-offline')} aria-hidden="true"/>
            <span>{partnerStatusText}</span>
          </div>}
          {ready && scheduled && snapshot?.confirmed && <p className="session-side-note" role="status">Вы подтвердили старт.</p>}
          {ended && snapshot?.end_reason && <p className="session-side-note">{reasons[snapshot.end_reason]}</p>}
        </section>

        <section className="card session-actions-card">
          <h2>Управление занятием</h2>
          {scheduled && <div className="session-action-stack">
            <button type="button" className="primary" disabled={!canStart} onClick={() => send({ type: 'start' })}>
              <Icon name="check"/>Подтвердить старт
            </button>
            <button type="button" className="danger-outline" disabled={!ready} onClick={() => {
              if (window.confirm('Отменить занятие для обоих участников?')) send({ type: 'cancel' });
            }}>
              <Icon name="x"/>Отменить занятие
            </button>
            {!canStart && ready && !snapshot?.confirmed && snapshot && snapshot.allowance_seconds > 0 &&
              <small>Кнопка старта станет активной в запланированное время начала.</small>}
          </div>}

          {active && <div className="session-action-stack">
            <button type="button" className="danger-outline" disabled={!ready} onClick={() => {
              if (window.confirm('Завершить занятие для обоих участников?')) send({ type: 'end' });
            }}>
              <Icon name="x"/>Завершить занятие
            </button>
            <small>После завершения откроются форма итога встречи и отзывы.</small>
          </div>}

          {archived && <div className="session-action-stack">
            <p className="session-side-note">
              {ended ? 'Занятие завершено и перенесено в архив. Вы можете записать или подтвердить итог и оставить отзыв.' :
                status === 'no_show' ? 'Время не списано.' : 'Время не списано.'}
            </p>
            <Link className="session-secondary-cta" to="/sessions">Все занятия<Icon name="arrow"/></Link>
          </div>}
        </section>
      </aside>
    </div>
  </div>;
}
