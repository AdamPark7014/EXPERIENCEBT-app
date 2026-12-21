'use client';

import { useMemo } from 'react';
import { calendarParts, timeOfDay } from '@/lib/format';
import {
  groupEventsByDay,
  slotIsSoldOut,
  type SlotEvent,
} from '@/lib/slots';
import styles from './SlotPicker.module.scss';

type Props = {
  events: readonly SlotEvent[];
  selectedId: string | null;
  onSelect: (event: SlotEvent) => void;
  /** Casa del Terror: habla de «turno» y numera los pasos. */
  haunt?: boolean;
};

export function SlotPicker({ events, selectedId, onSelect, haunt = false }: Props) {
  const days = useMemo(() => groupEventsByDay(events), [events]);
  const selected = events.find((e) => e.id === selectedId) ?? null;
  const selectedDayKey = selected ? days.find((d) => d.slots.some((s) => s.id === selected.id))?.dateKey : null;
  const activeDay = days.find((d) => d.dateKey === selectedDayKey) ?? days[0] ?? null;

  if (!days.length || !activeDay) {
    return (
      <p className={styles.empty} role="status">
        No hay horarios publicados todavía.
      </p>
    );
  }

  return (
    <div className={styles.root}>
      {haunt ? <p className={styles.kicker}>Elige tu turno</p> : null}

      <p className={styles.groupLabel} id="slot-dates-label">
        {haunt ? '1 · Fecha' : 'Fecha'}
      </p>
      <div
        className={styles.dates}
        role="tablist"
        aria-labelledby="slot-dates-label"
      >
        {days.map((day) => {
          const parts = calendarParts(day.startsAt);
          const selectedDay = day.dateKey === activeDay.dateKey;
          const firstOpen = day.slots.find((s) => !slotIsSoldOut(s)) ?? day.slots[0];
          return (
            <button
              key={day.dateKey}
              type="button"
              role="tab"
              aria-selected={selectedDay}
              className={`${styles.dateBtn} ${selectedDay ? styles.dateBtnOn : ''}`}
              onClick={() => {
                const keep = day.slots.find((s) => s.id === selectedId);
                const next = keep && !slotIsSoldOut(keep) ? keep : firstOpen;
                if (next) onSelect(next);
              }}
            >
              <span className={styles.weekday}>{parts?.weekday ?? ''}</span>
              <span className={styles.dayNum}>{parts?.day ?? day.dateKey.slice(-2)}</span>
              <span className={styles.month}>{parts?.month ?? ''}</span>
            </button>
          );
        })}
      </div>

      <p className={styles.groupLabel} id="slot-hours-label">
        {haunt ? '2 · Horario' : 'Horario'}
      </p>
      <div
        className={styles.hours}
        role="group"
        aria-labelledby="slot-hours-label"
      >
        {activeDay.slots.map((slot) => {
          const soldOut = slotIsSoldOut(slot);
          const on = slot.id === selectedId;
          return (
            <button
              key={slot.id}
              type="button"
              className={`${styles.hourBtn} ${on ? styles.hourBtnOn : ''} ${
                soldOut ? styles.hourBtnSold : ''
              }`}
              disabled={soldOut}
              aria-pressed={on}
              onClick={() => onSelect(slot)}
            >
              <span className={styles.hour}>{timeOfDay(slot.startsAt)}</span>
              {soldOut ? (
                <span className={styles.hourMeta}>Agotado</span>
              ) : slot.remaining != null ? (
                <span className={styles.hourMeta}>
                  {slot.remaining === 1 ? '1 lugar' : `${slot.remaining} lugares`}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
