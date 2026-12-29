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
  arrow:'M3 12h17m-6-6 6 6-6 6'
};

export function Icon({ name }: {name: keyof typeof icons}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

export function Brand() {
  return <Link to="/" className="brand" aria-label="Peerly — главная">
    <svg width="28" height="28" viewBox="0 0 32 32" fill="#6055dc" aria-hidden="true">
      <path d="M2 10 16 2l14 8-14 8Z"/><path d="M2 14l12 7v9L2 23Z" opacity=".6"/><path d="M30 14l-12 7v9l12-7Z"/>
    </svg><span>Peerly</span></Link>;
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

export function ChannelLabel({ channel }: {channel: Channel}) {
  return <><span aria-hidden="true" className={'disc '+channel.id}>{channel.name[0]}</span>{channel.name}</>;
}
