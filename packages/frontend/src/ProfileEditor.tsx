import { useState } from 'react';
import { Link } from 'react-router-dom';
import { availabilitySchema, goalSchema, preferenceSchema, type Preference } from '@plp/shared';
import type { LearningProfile } from './DemoAccount';
import { displaySlot, localChoices } from './availability';
import { goals, languages, levels } from './studyLabels';

const topics = ['Flutter', 'Алгоритмы', 'Python', 'English', 'Математика'];
const zones = Intl.supportedValuesOf('timeZone');

export function OwnerInfo({profile}: {profile: LearningProfile}) {
  return <>
    {profile.education && <p>Образование · {profile.education}</p>}
    {profile.experience && <p>Опыт · {profile.experience}</p>}
    {profile.portfolio && <a className="accent" href={profile.portfolio} target="_blank" rel="noopener noreferrer">Портфолио ↗</a>}
    <section>
      <h2>Учебные предпочтения</h2>
      {!profile.preferences.length && <p>Укажите тему, уровень, цель и языки для подбора партнёра.</p>}
      {profile.preferences.map(p => <div key={p.topic}>
        <strong>{p.topic} · {levels[p.knowledge_level-1]}</strong>
        <p>{goals[p.goal_category]} · {p.spoken_languages.map(code => languages[code as keyof typeof languages]).join(', ')}
          <br/>{p.topic_tags.join(', ') || 'Добавьте теги для расчёта совместимости.'}</p>
      </div>)}
      <h3>Свободное время · {profile.timezone}</h3>
      {!profile.availability.length && <p>Добавьте время, когда удобно заниматься.</p>}
      {profile.availability.map(slot => <p key={slot.starts_at + slot.ends_at}>{displaySlot(slot, profile.timezone)}</p>)}
      <Link className="accent" to="/profile/edit">Редактировать профиль</Link>
    </section>
  </>;
}

function TopicFields({preference, index, remove, subjects}: {preference?: Preference; index: number; remove: () => void; subjects: string[]}) {
  return <fieldset>
    <legend>Тема {index+1}</legend>
    <label>Предмет
      <select name={index+'topic'} required defaultValue={preference?.topic ?? ''}>
        <option value="">Выберите предмет</option>
        {subjects.map(topic => <option key={topic}>{topic}</option>)}
      </select>
    </label>
    <label>Теги через запятую
      <input name={index+'tags'} defaultValue={preference?.topic_tags.join(', ')} placeholder="Dart, BLoC"/>
    </label>
    <div className="pair">
      <label>Уровень
        <select required name={index+'level'} defaultValue={preference?.knowledge_level ?? ''}>
          <option value="">Выберите уровень</option>
          {levels.map((level,i) => <option key={level} value={i+1}>{level}</option>)}
        </select>
      </label>
      <label>Цель
        <select required name={index+'goal'} defaultValue={preference?.goal_category ?? ''}>
          <option value="">Выберите цель</option>
          {goalSchema.options.map(key => <option key={key} value={key}>{goals[key]}</option>)}
        </select>
      </label>
    </div>
    <fieldset>
      <legend>Языки занятий</legend>
      <div className="actions">
        {Object.entries(languages).map(([code,label]) => <label className="check" key={code}>
          <input type="checkbox" name={index+'language'} value={code} defaultChecked={preference?.spoken_languages.includes(code)}/>{label}
        </label>)}
      </div>
    </fieldset>
    <button type="button" onClick={remove}>Удалить тему</button>
  </fieldset>;
}

export function LocalTime({label, zone, value, change}: {
  label: string; zone: string; value: string; change: (local: string, utc: string) => void;
}) {
  const choices = localChoices(value, zone);
  return <div>
    <label>{label}<input type="datetime-local" value={value} onChange={event => {
      const local = event.target.value;
      const options = localChoices(local, zone);
      change(local, options.length === 1 ? options[0]! : '');
    }}/></label>
    {value && !choices.length && <span className="error">Такого времени в этом часовом поясе нет.</span>}
    {choices.length > 1 && <label>Смещение · {label}
      <select defaultValue="" key={value} required onChange={event => change(value, event.target.value)}>
        <option value="">Выберите смещение</option>
        {choices.map(utc => <option key={utc} value={utc}>
          {new Date(utc).toLocaleTimeString('ru', {timeZone: zone, timeZoneName: 'shortOffset', hour: 'numeric', minute: 'numeric'})}
        </option>)}
      </select>
    </label>}
  </div>;
}

const emptyTime = {local: '', utc: ''};

export function ProfileEditor({profile, save, subjects, pending, editBasics}: {
  profile: LearningProfile; save: (next: LearningProfile) => void; subjects?: string[]; pending?: boolean; editBasics?: boolean;
}) {
  const [error, setError] = useState('');
  const [zone, setZone] = useState(profile.timezone);
  const [rows, setRows] = useState(() => profile.preferences.map((preference,id) => ({id, preference} as {id: number; preference?: Preference})));
  const [slots, setSlots] = useState(profile.availability);
  const [start, setStart] = useState(emptyTime);
  const [end, setEnd] = useState(emptyTime);

  function fail(message: string) {
    setError(message);
    requestAnimationFrame(() => document.getElementById('profile-error')?.focus());
  }

  function withPendingSlot() {
    const slot = availabilitySchema.safeParse({starts_at: start.utc, ends_at: end.utc});
    if (!slot.success) {
      fail('Укажите начало и конец интервала. Конец должен быть позже начала. При переводе часов выберите смещение.');
      return;
    }
    if (slots.some(s => s.starts_at === slot.data.starts_at && s.ends_at === slot.data.ends_at)) {
      fail('Этот интервал уже добавлен.');
      return;
    }
    return [...slots, slot.data].sort((a,b) => a.starts_at.localeCompare(b.starts_at));
  }

  function submit(data: FormData) {
    const field = (name: string) => String(data.get(name) ?? '').trim();
    const name = subjects && !editBasics ? profile.name : field('name');
    if (!name) return fail('Укажите имя в профиле.');
    const portfolio = field('portfolio');
    if (portfolio && (!URL.canParse(portfolio) || !/^https?:\/\//i.test(portfolio))) return fail('Проверьте ссылку на портфолио. Используйте https:// или http://.');
    const preferences: Preference[] = [];
    for (let i = 0; i < rows.length; i++) {
      const parsed = preferenceSchema.safeParse({
        topic: field(i+'topic'), knowledge_level: Number(field(i+'level')), goal_category: field(i+'goal'),
        spoken_languages: data.getAll(i+'language'),
        topic_tags: field(i+'tags').split(',').map(tag => tag.trim()).filter(Boolean),
      });
      if (!parsed.success) return fail('Тема '+(i+1)+' — выберите предмет, уровень, цель и хотя бы один язык.');
      if (preferences.some(p => p.topic === parsed.data.topic)) return fail('Объедините настройки одного предмета в одной теме.');
      preferences.push(parsed.data);
    }
    const availability = start.local || end.local ? withPendingSlot() : slots;
    if (availability) save({
      name, portfolio, bio: field('bio'), skills: field('skills'), education: field('education'),
      experience: field('experience'), timezone: zone, preferences, availability,
    });
  }

  return <>
    <h1>{subjects && !editBasics ? 'Настройки подбора' : 'Редактировать профиль'}</h1>
    {!subjects && <p>Демо сохраняет изменения только до перезагрузки страницы. Используйте вымышленные данные.</p>}
    <form className="editor" noValidate onSubmit={event => {event.preventDefault(); submit(new FormData(event.currentTarget));}}>
      {(!subjects || editBasics) && <><label>Имя в профиле<input name="name" required maxLength={100} defaultValue={profile.name}/></label>
      <label>О себе<textarea name="bio" maxLength={1000} defaultValue={profile.bio} placeholder="Расскажите о своих учебных целях и интересах"/></label>
      </>}
      {!subjects && <><label>Навыки<input name="skills" defaultValue={profile.skills}/></label>
      <label>Образование<input name="education" defaultValue={profile.education}/></label>
      <label>Опыт работы<input name="experience" defaultValue={profile.experience}/></label>
      <label>Ссылка на портфолио<input name="portfolio" type="url" defaultValue={profile.portfolio} placeholder="https://example.org"/></label>
      </>}
      <h2>Учебные предпочтения</h2>
      {!rows.length && <small>Для подбора укажите предмет, уровень, цель и языки.</small>}
      {rows.map((row,index) => <TopicFields key={row.id} index={index} preference={row.preference} subjects={subjects ?? topics}
        remove={() => setRows(rows.filter(r => r !== row))}/>)}
      {rows.length < (subjects ?? topics).length && <button type="button" onClick={() => setRows([...rows, {id: (rows.at(-1)?.id ?? -1)+1}])}>Добавить тему</button>}
      <h2>Свободное время</h2>
      <label>Часовой пояс
        <select value={zone} onChange={event => {
          setZone(event.target.value);
          setStart(emptyTime);
          setEnd(emptyTime);
        }} disabled={!!(start.local || end.local)}>
          {[...new Set(['UTC', profile.timezone, ...zones])].map(z => <option key={z}>{z}</option>)}
        </select>
      </label>
      <small>Укажите местное время. Чтобы изменить часовой пояс, сначала добавьте интервал или очистите обе даты.</small>
      {slots.map(slot => <div className="row" key={slot.starts_at + slot.ends_at}>
        {displaySlot(slot, zone)}
        <button type="button" onClick={() => setSlots(slots.filter(s => s !== slot))}>Удалить</button>
      </div>)}
      <div className="pair">
        <LocalTime label="Начало" zone={zone} value={start.local} change={(local,utc) => setStart({local,utc})}/>
        <LocalTime label="Конец" zone={zone} value={end.local} change={(local,utc) => setEnd({local,utc})}/>
      </div>
      <button type="button" onClick={() => {
        const next = withPendingSlot();
        if (!next) return;
        setSlots(next);
        setStart(emptyTime);
        setEnd(emptyTime);
        setError('');
      }}>Добавить интервал</button>
      {error && <div role="alert" id="profile-error" tabIndex={-1} className="error">{error}</div>}
      <div className="actions">
        <button className="primary" disabled={pending}>Сохранить профиль</button>
        <Link to="/profile">Отмена</Link>
      </div>
    </form>
  </>;
}
