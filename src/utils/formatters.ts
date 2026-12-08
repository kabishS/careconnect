import { Reminder, RepeatFrequency } from '../types';
import { getTodayDateStr, getYesterdayDateStr } from '../data/categories';

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function getTomorrowDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatScheduleLabel(reminder: Reminder): string {
  const today = getTodayDateStr();
  const tomorrow = getTomorrowDateStr();
  const yesterday = getYesterdayDateStr();
  const timeStr = formatTime12h(reminder.time);

  if (reminder.repeat === 'daily') return `Daily at ${timeStr}`;
  if (reminder.repeat === 'weekdays') return `Weekdays at ${timeStr}`;
  if (reminder.repeat === 'weekly') return `Weekly at ${timeStr}`;

  if (reminder.date === today) return `Today at ${timeStr}`;
  if (reminder.date === tomorrow) return `Tomorrow at ${timeStr}`;
  if (reminder.date === yesterday) return `Yesterday at ${timeStr}`;

  const parsed = new Date(`${reminder.date}T00:00:00`);
  if (!Number.isNaN(parsed.getTime())) {
    const label = parsed.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    return `${label} at ${timeStr}`;
  }
  return `${reminder.date} at ${timeStr}`;
}

export function isReminderDueNow(reminder: Reminder, now: Date): boolean {
  if (reminder.status !== 'upcoming') return false;

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;
  if (reminder.time !== currentHHMM) return false;

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const currentKey = `${todayStr} ${currentHHMM}`;
  if (reminder.lastTriggeredKey === currentKey) return false;

  const dayOfWeek = now.getDay(); // 0 = Sun, 6 = Sat
  const repeat: RepeatFrequency = reminder.repeat;

  if (repeat === 'once') {
    return reminder.date === todayStr;
  }
  if (repeat === 'daily') {
    return reminder.date <= todayStr;
  }
  if (repeat === 'weekdays') {
    return reminder.date <= todayStr && dayOfWeek >= 1 && dayOfWeek <= 5;
  }
  if (repeat === 'weekly') {
    const start = new Date(`${reminder.date}T00:00:00`);
    return reminder.date <= todayStr && start.getDay() === dayOfWeek;
  }
  return false;
}

export function getNextUpcomingReminder(reminders: Reminder[]): Reminder | undefined {
  const upcoming = reminders.filter((r) => r.status === 'upcoming');
  if (upcoming.length === 0) return undefined;

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const sorted = [...upcoming].sort((a, b) => {
    const [ah, am] = a.time.split(':').map(Number);
    const [bh, bm] = b.time.split(':').map(Number);
    const aMin = (ah || 0) * 60 + (am || 0);
    const bMin = (bh || 0) * 60 + (bm || 0);
    const aDelta = aMin >= nowMinutes ? aMin - nowMinutes : aMin + 1440 - nowMinutes;
    const bDelta = bMin >= nowMinutes ? bMin - nowMinutes : bMin + 1440 - nowMinutes;
    return aDelta - bDelta;
  });

  return sorted[0];
}

export function formatCallDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseCallReportSummary(summary?: string): {
  headline: string;
  transcriptLines: string[];
} {
  const raw = (summary || '').trim();
  if (!raw) {
    return { headline: '', transcriptLines: [] };
  }
  const parts = raw.split(/\r?\n---\r?\n/);
  const headline = (parts[0] || '').trim();
  const transcriptLines =
    parts.length > 1
      ? parts
          .slice(1)
          .join('\n')
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
      : [];
  return { headline, transcriptLines };
}
