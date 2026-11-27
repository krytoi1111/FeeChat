import type { Language } from './i18n';

export function timeAgo(date: string | Date, lang: Language = 'en'): string {
  const now = Date.now();
  const then = new Date(date).getTime();
  if (isNaN(then)) return lang === 'ru' ? 'недавно' : 'recently';
  const seconds = Math.floor((now - then) / 1000);

  if (lang === 'ru') {
    if (seconds < 5) return 'сейчас';
    if (seconds < 60) return `${seconds} с`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} мин`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ч`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} д`;
    const weeks = Math.floor(days / 7);
    if (weeks < 4) return `${weeks} нед`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} мес`;
    const years = Math.floor(days / 365);
    return `${years} г`;
  }

  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  const years = Math.floor(days / 365);
  return `${years}y`;
}

export function storyTimeAgo(date: string | Date, lang: Language = 'en'): string {
  const now = Date.now();
  const then = new Date(date).getTime();
  if (isNaN(then) || then > now) return lang === 'ru' ? 'только что' : 'just now';
  const seconds = Math.floor((now - then) / 1000);

  if (lang === 'ru') {
    if (seconds < 60) return 'только что';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      const word = minutes === 1 ? 'мин.' : 'мин.';
      return `${minutes} ${word} назад`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const word = hours === 1 ? 'ч.' : 'ч.';
      return `${hours} ${word} назад`;
    }
    const days = Math.floor(hours / 24);
    if (days < 7) {
      const word = days === 1 ? 'дн.' : 'дн.';
      return `${days} ${word} назад`;
    }
    return formatDate(date, lang);
  }

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date, lang);
}

export function formatDate(date: string | Date, lang: Language = 'en'): string {
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  return new Date(date).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateTime(iso: string | null, lang: Language = 'en'): string {
  if (!iso) return lang === 'ru' ? 'Навсегда' : 'Permanent';
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const d = new Date(iso);
  return d.toLocaleDateString(locale, {
    day: lang === 'ru' ? '2-digit' : 'numeric',
    month: lang === 'ru' ? '2-digit' : 'long',
    year: 'numeric',
  });
}

export function formatHHMM(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatLastSeen(lastSeen: string | null): string {
  if (!lastSeen) return 'был(а) в сети недавно';
  const now = Date.now();
  const then = new Date(lastSeen).getTime();
  if (isNaN(then)) return 'был(а) в сети недавно';
  const diffMs = now - then;

  // Online: less than 2 minutes
  if (diffMs < 2 * 60 * 1000) return 'В сети';

  // Less than 12 hours: relative time
  if (diffMs < 12 * 60 * 60 * 1000) {
    const minutes = Math.floor(diffMs / (60 * 1000));
    if (minutes < 1) return 'Был(а) в сети только что';
    if (minutes < 60) {
      const word = minutes === 1 ? 'мин.' : 'мин.';
      return `Был(а) в сети ${minutes} ${word} назад`;
    }
    const hours = Math.floor(minutes / 60);
    const word = 'ч.';
    return `Был(а) в сети ${hours} ${word} назад`;
  }

  // 12 hours to 7 days: show clock time
  if (diffMs < 7 * 24 * 60 * 60 * 1000) {
    const time = new Date(lastSeen).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `Был(а) в сети в ${time}`;
  }

  // 7 days or more: show time + date
  const d = new Date(lastSeen);
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false });
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (days < 14) {
    // Within 2 weeks: show weekday
    const weekdays = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
    const weekday = weekdays[d.getDay()];
    return `Был(а) в сети в ${time} ${weekday}`;
  }
  // Older: show date + month
  const dateStr = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  return `Был(а) в сети в ${time} ${dateStr}`;
}

export function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  const diff = Date.now() - new Date(lastSeen).getTime();
  return diff < 2 * 60 * 1000;
}

export function formatCount(n: number): string {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}
