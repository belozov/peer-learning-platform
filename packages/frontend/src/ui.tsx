import { Link } from 'react-router-dom';
import { people, type Person, type Channel } from './fixtures';

const icons = {
  menu:'M3 6h18M3 12h18M3 18h18', up:'m3 12 9-9 9 9h-5v8H8v-8Z',
  chat:'M21 11a9 8 0 0 1-12 7.5L3 21l1.5-5.5A9 8 0 1 1 21 11Z',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
  home:'M3 10L12 3l9 7v11h-6v-7H9v7H3Z',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 15h2m4 0h2',
  people:'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7m0 3a5 5 0 0 1 4 5v2',
  hash:'M5 8h16M3 16h16M10 3 6 21M18 3l-4 18',
  bookmark:'M6 3h12v18l-6-4-6 4Z', post:'M3 4h18v16H3zM7 9h10M7 14h6',
  arrow:'M3 12h17m-6-6 6 6-6 6',
  plus:'M12 5v14M5 12h14',
  image:'M4 5h16v14H4zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4 16l4.5-4.5L12 15l3-3 5 5',
  shield:'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z',
  check:'M5 13l4 4L19 7',
  x:'M6 6l12 12M18 6L6 18',
  edit:'M15 4l5 5L8 21H3v-5L15 4Z',
  clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  star:'M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5-4.7-4.6 6.5-.9L12 3Z',
  logout:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  user:'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  link:'M10 13a5 5 0 0 0 7.1 0l2.1-2.1a5 5 0 0 0-7.1-7.1L10.8 5M14 11a5 5 0 0 0-7.1 0L4.8 13.1a5 5 0 0 0 7.1 7.1l1.3-1.3',
  send:'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z',
  refresh:'M21 12a9 9 0 1 1-2.64-6.36L21 8M21 3v5h-5',
  alert:'M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
  wifi:'M5 12.55a11 11 0 0 1 14.08 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01',
};

export function Icon({ name }: {name: keyof typeof icons}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

export function Brand() {
  return <Link to="/" className="brand" aria-label="Peerly — главная">
    <svg className="brand-mark" width="32" height="32" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="39" height="39" rx="10" fill="#fdfdfa" stroke="#dce0d5"/>
      <circle cx="12.6" cy="11.4" r="3.6" fill="#202b25"/>
      <circle cx="27.4" cy="11.4" r="3.6" fill="#829b8a"/>
      <path d="M5.6 17.8C10.8 17.8 15.6 19.6 18.8 22.8V32.4C15.6 29.4 10.8 27.6 5.6 27.6V17.8Z" fill="#202b25"/>
      <path d="M34.4 17.8C29.2 17.8 24.4 19.6 21.2 22.8V32.4C24.4 29.4 29.2 27.6 34.4 27.6V17.8Z" fill="#829b8a"/>
    </svg>
    <span>Peerly</span>
  </Link>;
}

export function Avatar({ id }: {id: Person}) {
  const [bg,shirt] = {daniyar:['#bcd4f9','#254684'],aliya:['#f7d096','#ae4334'],me:['#b4ddcb','#126657']}[id];
  return <svg className="face" viewBox="0 0 44 44" aria-hidden="true">
    <path fill={bg} d="M0 0h44v44H0z"/>
    {id==='aliya' && <path fill="#333041" d="M8 33Q5 4 22 5q15-1 14 28Z"/>}
    <path fill={shirt} d="M4 46q3-17 18-16t18 16"/>
    <path fill="#c7805a" d="M18 25h9v9q-5 6-9 0Z"/>
    <ellipse cx="22" cy="20" rx="11" ry="12.5" fill="#efb088"/>
    <path fill="#352a2d" d={id==='aliya'?'M10 22Q9 6 22 6t12 16Q24 16 23 12q-3 7-13 10':'M10 21Q6 6 18 6q6-5 13 1t2 14l-4-8q-8 5-15 2Z'}/>
    <path d="M18 20v1m9-1v1m-7 5q2 2 5 0" fill="none" stroke="#512b29" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>;
}

export function Author({ id }: {id: Person}) {
  return <Link className="author" to={'/profile/'+id}><Avatar id={id}/>{people[id].name}</Link>;
}

export function UserInitials({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2
    ? Array.from(parts[0]!)[0]! + Array.from(parts[1]!)[0]!
    : Array.from(name.trim()).slice(0, 2).join('');
  return <span className={'user-initials user-initials-' + size} aria-hidden="true">{(letters || 'P').toUpperCase()}</span>;
}

export function ChannelLabel({ channel }: {channel: Channel}) {
  return <><span aria-hidden="true" className={'disc '+channel.id}>{channel.name[0]}</span>{channel.name}</>;
}
