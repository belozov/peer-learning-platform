import { useState, type FormEvent } from 'react';
import { createOutcomeInputSchema, type OutcomeState, type PeerReview, type SessionReviews, type UserReputation } from '@plp/shared';
import { api, ApiError, errorMessage, json, useApi } from './api';
import { Icon } from './ui';

type Draft = { version: number | null; topics: string; notes: string };

export function PostSession({ id }: { id: string }) {
  return <>
    <Outcome path={'/sessions/' + id + '/outcome'}/>
    <Reviews path={'/sessions/' + id + '/reviews'}/>
  </>;
}

function Outcome({ path }: { path: string }) {
  const [revision, setRevision] = useState(0);
  const { data, error: loadError } = useApi<OutcomeState>(path, revision);
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rejectedVersion, setRejectedVersion] = useState<number | null>();
  const outcome = data?.outcome;
  const version = outcome?.version ?? null;
  const changed = Boolean(draft && draft.version !== version);
  const awaitingLatest = rejectedVersion === version;
  const refresh = () => setRevision(value => value + 1);

  async function write(url: string, method: string, body: object) {
    setSaving(true);
    setError('');
    try {
      await api(url, json(method, body));
      setDraft(undefined);
      setRejectedVersion(undefined);
      refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ApiError && failure.code === 'OUTCOME_VERSION_CONFLICT') {
        setRejectedVersion(version);
        refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || changed || awaitingLatest || saving || !data?.can_edit) return;
    const input = createOutcomeInputSchema.safeParse({
      topics_covered: draft.topics.split('\n').map(topic => topic.trim()).filter(Boolean),
      outcome_notes: draft.notes,
    });
    if (!input.success) {
      setError('Укажите от 1 до 20 тем, до 64 символов в каждой.');
      return;
    }
    if (draft.version === null) void write(path, 'POST', input.data);
    else void write(path, 'PUT', { ...input.data, expected_version: draft.version });
  }

  return <article className="card post-session">
    <div className="row post-session-head">
      <div className="post-session-title">
        <h2><Icon name="post"/>Итог встречи</h2>
        {outcome && <span className={outcome.is_confirmed ? 'pill pill-mint' : 'pill pill-amber'}>
          {outcome.is_confirmed ? 'Подтверждено обоими' : 'Ожидает подтверждения'}
        </span>}
      </div>
      <button type="button" onClick={refresh}><Icon name="refresh"/>Обновить</button>
    </div>
    {loadError && <p role="alert">{loadError}</p>}
    {!data && !loadError && <p role="status">Загружаем итог…</p>}
    {data?.blocked && <p>Из-за блокировки итог доступен только для чтения.</p>}
    {outcome && <div className="outcome-version">
      <div className="row">
        <h3>Версия {outcome.version} {changed && '· сохранена на сервере'}</h3>
      </div>
      <div className="tag-list outcome-topics">
        {outcome.topics_covered.map(topic => <span className="topic-chip" key={topic}>{topic}</span>)}
      </div>
      {outcome.outcome_notes && <p className="post-content">{outcome.outcome_notes}</p>}
      <p className="outcome-approval" role="status">{outcome.is_confirmed ? 'Подтверждено обоими участниками' :
        [outcome.viewer_approved ? 'Вы подтвердили' : 'Вы ещё не подтвердили',
          outcome.partner_approved ? 'партнёр подтвердил' : 'партнёр ещё не подтвердил'].join(' · ')}</p>
    </div>}
    {data && !outcome && !draft && <p className="empty-inline">Итог встречи пока не записан. Зафиксируйте разобранные темы и заметки.</p>}
    {error && <p role="alert">{error}</p>}
    {draft ? <form className="post-session-form" onSubmit={save}>
      <h3>Ваш черновик</h3>
      {changed && <div>
        <p role="status">Сравните черновик с сохранённой версией выше. Можно отредактировать текст перед повторной отправкой.</p>
        <button type="button" disabled={!data?.can_edit || Boolean(loadError)} onClick={() => {
          setDraft({ ...draft, version });
          setError('');
        }}>Продолжить с версии {version}</button>
      </div>}
      <label>Темы, по одной на строку
        <textarea required rows={3} value={draft.topics} disabled={saving}
          onChange={event => setDraft({ ...draft, topics: event.target.value })}/>
      </label>
      <label>Заметки об итогах
        <textarea rows={3} maxLength={5000} value={draft.notes} disabled={saving}
          onChange={event => setDraft({ ...draft, notes: event.target.value })}/>
      </label>
      <div className="actions">
        <button className="primary" disabled={!data?.can_edit || saving || changed || awaitingLatest || Boolean(loadError)}>Сохранить итог</button>
        <button type="button" disabled={saving} onClick={() => { setDraft(undefined); setError(''); }}>Отменить правку</button>
      </div>
    </form> : <div className="actions">
      {data?.can_edit && <button disabled={saving} onClick={() => {
        setError('');
        setDraft({ version, topics: outcome?.topics_covered.join('\n') ?? '', notes: outcome?.outcome_notes ?? '' });
      }}>{outcome ? 'Редактировать итог' : 'Записать итог'}</button>}
      {data?.can_confirm && outcome && <button className="primary" disabled={saving || awaitingLatest || Boolean(loadError)}
        onClick={() => write(path + '/confirm', 'POST', { expected_version: outcome.version })}>Подтвердить версию {outcome.version}</button>}
    </div>}
  </article>;
}

function ReviewCard({ title, review }: { title: string; review: PeerReview }) {
  return <div className="outcome-version review-item">
    <div className="row">
      <h3>{title}</h3>
      <span className="pill pill-amber"><Icon name="star"/>{review.rating} из 5</span>
    </div>
    {review.review_text && <p className="post-content">{review.review_text}</p>}
  </div>;
}

function Reviews({ path }: { path: string }) {
  const [revision, setRevision] = useState(0);
  const { data, error: loadError } = useApi<SessionReviews>(path, revision);
  const [rating, setRating] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<PeerReview>();
  const [error, setError] = useState('');
  const mine = data?.my_review ?? sent;
  const threshold = (data?.min_duration_seconds ?? 300) / 60;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data?.eligible || !data.can_submit || mine || !rating || saving) return;
    setSaving(true);
    setError('');
    try {
      setSent(await api<PeerReview>(path, json('POST', { rating: Number(rating), review_text: notes })));
      setRevision(value => value + 1);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.code === 'NOT_ELIGIBLE'
        ? 'Для отзыва нужно не менее ' + threshold + ' мин учтённого времени.' : errorMessage(failure));
      if (failure instanceof ApiError && failure.status === 409) setRevision(value => value + 1);
    } finally {
      setSaving(false);
    }
  }

  return <article className="card post-session">
    <div className="row post-session-head">
      <div className="post-session-title">
        <h2><Icon name="star"/>Отзывы</h2>
      </div>
      <button type="button" onClick={() => setRevision(value => value + 1)}><Icon name="refresh"/>Обновить</button>
    </div>
    {loadError && <p role="alert">{loadError}</p>}
    {!data && !loadError && <p role="status">Загружаем отзывы…</p>}
    {data && !data.eligible && <p>Для отзыва нужно не менее {threshold} мин учтённого времени. Учтено {data.counted_duration_seconds} с.</p>}
    {mine && <ReviewCard title="Ваш отзыв" review={mine}/>}
    {data?.partner_review && <ReviewCard title="Отзыв партнёра" review={data.partner_review}/>}
    {data?.eligible && !mine && !data.can_submit && <p>Отправка отзыва недоступна.</p>}
    {data?.eligible && data.can_submit && !mine && <form className="post-session-form" onSubmit={submit}>
      <label>Оценка
        <select required value={rating} disabled={saving} onChange={event => setRating(event.target.value)}>
          <option value="">Выберите оценку</option>
          {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value} из 5</option>)}
        </select>
      </label>
      <label>Текст отзыва
        <textarea rows={3} maxLength={2000} value={notes} disabled={saving} onChange={event => setNotes(event.target.value)}/>
      </label>
      <button className="primary" disabled={!rating || saving || Boolean(loadError)}>Отправить отзыв</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </article>;
}

export function ProfileReputation({ revision }: { revision: number }) {
  const [updates, setUpdates] = useState(0);
  const { data, error } = useApi<UserReputation>('/users/me/reputation', revision + updates);
  const reputation = data?.reputation;
  const totalMinutes = reputation ? Math.floor(reputation.total_accounted_seconds / 60) : 0;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const accountedLabel = reputation
    ? (hours > 0 ? `${hours} ч ${mins} мин` : `${totalMinutes} мин ${reputation.total_accounted_seconds % 60} с`)
    : '';

  return <section className="card activity-card" aria-label="Учебная активность">
    <div className="row">
      <div>
        <h2>Учебная активность</h2>
        <small>Занятия, отзывы партнёров и полезные публикации.</small>
      </div>
      <button type="button" onClick={() => setUpdates(value => value + 1)}>Обновить</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!reputation && !error && <p role="status">Загружаем показатели…</p>}
    {reputation && <div className="activity-grid">
      <div className="activity-group">
        <div className="activity-head"><span className="activity-icon activity-icon-accent"><Icon name="calendar"/></span><strong>Занятия</strong></div>
        <div className="activity-main">{reputation.eligible_completed_sessions}</div>
        <dl className="activity-list">
          <div><dt>Учтённое время</dt><dd>{accountedLabel}</dd></div>
          <div><dt>Подтверждённые итоги</dt><dd>{reputation.confirmed_outcomes_count}</dd></div>
        </dl>
      </div>
      <div className="activity-group">
        <div className="activity-head"><span className="activity-icon activity-icon-amber"><Icon name="star"/></span><strong>Отзывы</strong></div>
        <div className="activity-main">{reputation.average_rating === null ? '—' :
          new Intl.NumberFormat('ru', { maximumFractionDigits: 2 }).format(reputation.average_rating)}
          {reputation.average_rating !== null && <span> из 5</span>}
        </div>
        <dl className="activity-list">
          <div><dt>Оценок в рейтинге</dt><dd>{reputation.rating_count}</dd></div>
          <div><dt>Статус</dt><dd>{reputation.rating_count ? 'Учтены завершённые встречи' : 'Пока нет оценок'}</dd></div>
        </dl>
      </div>
      <div className="activity-group">
        <div className="activity-head"><span className="activity-icon activity-icon-mint"><Icon name="up"/></span><strong>Полезные публикации</strong></div>
        <div className="activity-main">{reputation.helpful_acknowledgements_count}</div>
        <dl className="activity-list">
          <div><dt>Отметок «Полезно»</dt><dd>{reputation.helpful_acknowledgements_count}</dd></div>
          <div><dt>Вклад в каналы</dt><dd>{reputation.helpful_acknowledgements_count ? 'Отмечены участниками' : 'Пока нет отметок'}</dd></div>
        </dl>
      </div>
    </div>}
  </section>;
}
