'use client';
import { addDateDays, calendarDayEntries, displayDay, type CalendarEntry } from './planner-model';
import { layoutTimedWeekEntries, timedRange, WEEK_FIRST_HOUR, WEEK_LAST_HOUR, WEEK_HOUR_HEIGHT } from './planner-week-layout';

const DAYS = ['月', '火', '水', '木', '金', '土', '日'];
const PERIODS = [
  { label: '1限', time: '08:40' },
  { label: '2限', time: '10:20' },
  { label: '3限', time: '12:40' },
  { label: '4限', time: '14:20' },
  { label: '5限', time: '16:00' },
];

export function mondayOf(day: string) {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
  return addDateDays(day, -((weekday + 6) % 7));
}

export function datesInWeek(day: string) {
  const monday = mondayOf(day);
  return DAYS.map((_, index) => addDateDays(monday, index));
}

function EntryLabel({ entry, onOpen }: { entry: CalendarEntry; onOpen: (entry: CalendarEntry) => void }) {
  const text = <><strong>{entry.title}</strong>{entry.time && <small>{entry.time}</small>}</>;
  const className = 'planner-week-chip kind-' + entry.kind + (entry.done ? ' done' : '');
  const canOpen = Boolean(entry.todoId || entry.sessionId || entry.courseId || (entry.kind === 'event' && entry.sourceId));
  return canOpen
    ? <button type="button" className={className} title={entry.detail || entry.title} aria-label={entry.time ? `${entry.time} ${entry.title}` : entry.title} onClick={() => onOpen(entry)}>{text}</button>
    : <span className={className} title={entry.detail || entry.title}>{text}</span>;
}

export function PlannerWeekView({ entries, selectedDay, mode, onDay, onOpen }: {
  entries: CalendarEntry[];
  selectedDay: string;
  mode: 'week' | 'classes';
  onDay: (day: string) => void;
  onOpen: (entry: CalendarEntry) => void;
}) {
  const dates = datesInWeek(selectedDay);
  const lists = dates.map(date => calendarDayEntries(entries, date));
  const timedDays = mode === 'week' ? lists.map((list, index) => layoutTimedWeekEntries(list, dates[index])) : [];
  // Keep all three grids aligned while widening only crowded days.
  const dayWidths = timedDays.map(day => {
    const lanes = day.reduce((max, item) => Math.max(max, item.laneCount), 1);
    return Math.max(140, lanes * 96);
  });
  const grid = {
    gridTemplateColumns: `64px ${dayWidths.map(width => `minmax(${width}px, 1fr)`).join(' ')}`,
    minWidth: dayWidths.reduce((sum, width) => sum + width, 64),
  };
  return <div className="planner-week-scroll" aria-label={mode === 'week' ? '週間スケジュール' : '大学時間割'}>
    {mode === 'week' ? <>
      <div className="planner-week-head" style={grid}>
        <span>時刻</span>{dates.map((date, index) => <button type="button" key={date} aria-pressed={date === selectedDay} onClick={() => onDay(date)}>{DAYS[index]}<small>{date.slice(5)}</small></button>)}
      </div>
      <div className="planner-week-untimed" style={grid}>
        <small>終日・時刻未設定</small>{lists.map((list, index) => <div key={dates[index]}>{list.filter(entry => !timedRange(entry, dates[index])).map(entry => <EntryLabel key={entry.id} entry={entry} onOpen={onOpen} />)}</div>)}
      </div>
      <div className="planner-week-hours" style={grid}>
        <div className="planner-week-gutter">
          {Array.from({ length: WEEK_LAST_HOUR - WEEK_FIRST_HOUR }, (_, index) => <small key={index} style={{ top: index * WEEK_HOUR_HEIGHT }}>{String(index + WEEK_FIRST_HOUR).padStart(2, '0')}:00</small>)}
        </div>
        {timedDays.map((day, index) => <div className="planner-week-time-column" key={dates[index]} style={{ height: (WEEK_LAST_HOUR - WEEK_FIRST_HOUR) * WEEK_HOUR_HEIGHT }}>
          {day.map(({ entry, start, end, lane, laneCount }) => (
            <div key={entry.id} className="planner-week-timed" data-lane={lane} data-lane-count={laneCount}
              style={{
                top: (start - WEEK_FIRST_HOUR * 60) / 60 * WEEK_HOUR_HEIGHT,
                height: Math.max(36, (end - start) / 60 * WEEK_HOUR_HEIGHT),
                left: `calc(${lane * 100 / laneCount}% + 2px)`,
                width: `calc(${100 / laneCount}% - 4px)`,
              }}>
              <EntryLabel entry={entry} onOpen={onOpen} />
            </div>
          ))}
        </div>)}
      </div>
    </> : <>
      <div className="planner-class-head"><span>授業枠</span>{dates.slice(0, 6).map((date, index) => <button type="button" key={date} aria-pressed={date === selectedDay} onClick={() => onDay(date)}>{DAYS[index]}<small>{date.slice(5)}</small></button>)}</div>
      {PERIODS.map(period => <div className="planner-class-row" key={period.label}>
        <span>{period.label}<small>{period.time}</small></span>
        {dates.slice(0, 6).map(date => <div key={date}>
          {lists[dates.indexOf(date)].filter(entry => entry.kind === 'class' && entry.time === period.time && displayDay(entry.at) === date).map(entry => <EntryLabel key={entry.id} entry={entry} onOpen={onOpen} />)}
        </div>)}
      </div>)}
      <p className="planner-hint">提出期限・試験・個人予定・日時未指定の授業回は、下の「選択日の予定」で確認できます。日曜日も日別一覧から確認できます。</p>
    </>}
  </div>;
}
