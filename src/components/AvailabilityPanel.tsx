import React, { useState } from 'react';
import { CalendarOff, Plus, Trash2, Zap } from 'lucide-react';
import { AvailabilityConfig, DayOfWeekKey } from '../types/planner';
import { formatDisplayDate } from '../utils/dateUtils';

interface AvailabilityPanelProps {
  availability: AvailabilityConfig;
  onChange: (next: AvailabilityConfig) => void;
}

const DAY_LABELS: { key: DayOfWeekKey; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

export const AvailabilityPanel: React.FC<AvailabilityPanelProps> = ({
  availability,
  onChange,
}) => {
  const [overrideDate, setOverrideDate] = useState('');
  const [overrideHours, setOverrideHours] = useState('0');

  const weeklyTotal = Object.values(availability.weeklyHours).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );

  const updateDayHour = (day: DayOfWeekKey, val: number) => {
    const safe = Math.max(0, Math.min(16, isNaN(val) ? 0 : val));
    onChange({
      ...availability,
      weeklyHours: {
        ...availability.weeklyHours,
        [day]: safe,
      },
    });
  };

  const applyTemplate = (weekday: number, weekend: number) => {
    onChange({
      ...availability,
      weeklyHours: {
        mon: weekday,
        tue: weekday,
        wed: weekday,
        thu: weekday,
        fri: weekday,
        sat: weekend,
        sun: weekend,
      },
    });
  };

  const addOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideDate) return;
    const hrs = Math.max(0, Math.min(16, parseFloat(overrideHours) || 0));
    onChange({
      ...availability,
      dateOverrides: {
        ...availability.dateOverrides,
        [overrideDate]: hrs,
      },
    });
    setOverrideDate('');
    setOverrideHours('0');
  };

  const removeOverride = (dateISO: string) => {
    const copy = { ...availability.dateOverrides };
    delete copy[dateISO];
    onChange({
      ...availability,
      dateOverrides: copy,
    });
  };

  const overrideEntries = Object.entries(availability.dateOverrides).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="view-header">
        <div>
          <span className="view-kicker">// TIME BUDGET CONSTRAINTS</span>
          <h1 className="view-title">Study Capacity & Overrides</h1>
          <p className="view-subtitle">
            Total weekly capacity: <strong>{weeklyTotal}h/week</strong>. The scheduler enforces these limits strictly.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={() => applyTemplate(2.5, 4)}>
            Light (2.5h/4h)
          </button>
          <button type="button" className="btn btn-sm" onClick={() => applyTemplate(3.5, 5.5)}>
            Balanced (3.5h/5.5h)
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => applyTemplate(5, 7)}>
            <Zap size={13} /> Intensive (5h/7h)
          </button>
        </div>
      </div>

      <div className="card">
        <div className="week-grid">
          {DAY_LABELS.map(({ key, label }) => (
            <div key={key} className="week-day-box">
              <label htmlFor={`day-${key}`} style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                {label}
              </label>
              <input
                id={`day-${key}`}
                type="number"
                step="0.5"
                min="0"
                max="16"
                className="input"
                value={availability.weeklyHours[key]}
                onChange={(e) => updateDayHour(key, parseFloat(e.target.value))}
              />
              <span className="mono-sub" style={{ fontSize: '0.7rem' }}>
                hours/day
              </span>
            </div>
          ))}
        </div>

        <div className="form-grid" style={{ marginTop: '18px' }}>
          <div className="field">
            <label htmlFor="start-date">Plan Start Date</label>
            <input
              id="start-date"
              type="date"
              className="input"
              value={availability.startDate}
              onChange={(e) => onChange({ ...availability, startDate: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="pref-time">Preferred Daily Start</label>
            <input
              id="pref-time"
              type="time"
              className="input"
              value={availability.preferredStartTime}
              onChange={(e) =>
                onChange({ ...availability, preferredStartTime: e.target.value })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="max-block">Max Session Block</label>
            <select
              id="max-block"
              className="select"
              value={availability.maxSessionHours}
              onChange={(e) =>
                onChange({
                  ...availability,
                  maxSessionHours: parseFloat(e.target.value),
                })
              }
            >
              <option value="1">1.0h blocks</option>
              <option value="1.5">1.5h blocks</option>
              <option value="2">2.0h blocks</option>
              <option value="3">3.0h blocks</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="exam-day-study">Exam Day Rule</label>
            <select
              id="exam-day-study"
              className="select"
              value={availability.studyOnExamDay ? 'yes' : 'no'}
              onChange={(e) =>
                onChange({
                  ...availability,
                  studyOnExamDay: e.target.value === 'yes',
                })
              }
            >
              <option value="no">Finish revision 1 day before exam</option>
              <option value="yes">Allow studying on exam day</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Blackout Days & Date Overrides</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Set <code>0h</code> for rest/travel days or boost specific marathon dates.
            </p>
          </div>
        </div>

        <form
          onSubmit={addOverride}
          style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'end' }}
        >
          <div className="field" style={{ minWidth: '170px' }}>
            <label htmlFor="override-date">Date</label>
            <input
              id="override-date"
              type="date"
              className="input"
              value={overrideDate}
              onChange={(e) => setOverrideDate(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ width: '140px' }}>
            <label htmlFor="override-hours">Available Hours</label>
            <input
              id="override-hours"
              type="number"
              step="0.5"
              min="0"
              max="16"
              className="input"
              value={overrideHours}
              onChange={(e) => setOverrideHours(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            <Plus size={15} /> Add Override
          </button>
        </form>

        {overrideEntries.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
            {overrideEntries.map(([dateISO, hrs]) => (
              <div
                key={dateISO}
                className="badge badge-neutral"
                style={{ padding: '6px 10px', gap: '8px' }}
              >
                <CalendarOff size={13} />
                <span>
                  {formatDisplayDate(dateISO)}: <strong>{hrs}h</strong>
                </span>
                <button
                  type="button"
                  onClick={() => removeOverride(dateISO)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: 'var(--danger)',
                    padding: 0,
                    display: 'inline-flex',
                  }}
                  title="Remove override"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
