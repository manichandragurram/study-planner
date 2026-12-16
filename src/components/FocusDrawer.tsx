import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { StudySession, Subject, Topic } from '../types/planner';
import { roundHours } from '../utils/dateUtils';

interface FocusDrawerProps {
  open: boolean;
  onClose: () => void;
  topics: Topic[];
  subjects: Subject[];
  nextSession?: StudySession;
  remindersEnabled: boolean;
  totalFocusMinutes: number;
  onToggleReminders: () => void;
  onLogFocusMinutes: (topicId: string, minutes: number) => void;
  onRunningStateChange?: (running: boolean, formattedTime: string) => void;
}

export const FocusDrawer: React.FC<FocusDrawerProps> = ({
  open,
  onClose,
  topics,
  subjects,
  nextSession,
  remindersEnabled,
  totalFocusMinutes,
  onToggleReminders,
  onLogFocusMinutes,
  onRunningStateChange,
}) => {
  const pendingTopics = topics.filter((t) => t.status !== 'completed');
  const defaultTopicId = nextSession?.topicId ?? pendingTopics[0]?.id ?? '';
  const [selectedTopicId, setSelectedTopicId] = useState(defaultTopicId);
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const activeTopicId = topics.some((t) => t.id === selectedTopicId)
    ? selectedTopicId
    : defaultTopicId;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const formatted = `${mm}:${ss}`;

  useEffect(() => {
    onRunningStateChange?.(running, formatted);
  }, [running, formatted, onRunningStateChange]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (activeTopicId) {
            onLogFocusMinutes(activeTopicId, durationMinutes);
          }
          if (
            remindersEnabled &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification('CHRONOS Focus Complete', {
              body: `Logged ${durationMinutes}m and recalculated your revision schedule.`,
            });
          }
          return durationMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, activeTopicId, durationMinutes, remindersEnabled, onLogFocusMinutes]);

  const changePreset = (mins: number) => {
    setRunning(false);
    setDurationMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const elapsedMinutes = Math.max(
    1,
    Math.round((durationMinutes * 60 - secondsLeft) / 60)
  );

  const handleReminderClick = async () => {
    if (
      !remindersEnabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission error
      }
    }
    onToggleReminders();
  };

  const nextSubj = nextSession
    ? subjects.find((s) => s.id === nextSession.subjectId)
    : undefined;

  if (!open) return null;

  return (
    <div
      className="drawer-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Focus Timer"
    >
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span className="mono-tag">// DEEP FOCUS SESSION</span>
            <h3 style={{ marginTop: '4px', fontSize: '1.22rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Timer size={18} style={{ color: 'var(--accent-cyan)' }} />
              Orbital Focus Timer
            </h3>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close focus timer">
            <X size={15} />
          </button>
        </div>

        {/* Orbital Clock Readout */}
        <div
          className="sub-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
            padding: '28px 20px',
            background: 'radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.12), rgba(10, 15, 34, 0.8))',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '3rem',
              fontWeight: 600,
              letterSpacing: '0.04em',
              color: running ? 'var(--accent-cyan)' : 'var(--text)',
            }}
          >
            {formatted}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${durationMinutes === 25 ? 'btn-primary' : ''}`}
              onClick={() => changePreset(25)}
            >
              25m Sprint
            </button>
            <button
              type="button"
              className={`btn btn-sm ${durationMinutes === 50 ? 'btn-primary' : ''}`}
              onClick={() => changePreset(50)}
            >
              50m Deep Work
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!activeTopicId}
              onClick={() => setRunning((r) => !r)}
            >
              {running ? <Pause size={14} /> : <Play size={14} />}
              {running ? 'Pause' : 'Start Focus'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(durationMinutes * 60);
              }}
              title="Reset timer"
            >
              <RotateCcw size={14} />
            </button>
            {secondsLeft < durationMinutes * 60 && activeTopicId && (
              <button
                type="button"
                className="btn btn-success"
                onClick={() => {
                  setRunning(false);
                  onLogFocusMinutes(activeTopicId, elapsedMinutes);
                  setSecondsLeft(durationMinutes * 60);
                }}
              >
                <Check size={14} /> Log {roundHours(elapsedMinutes / 60)}h
              </button>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="focus-topic-select">Active Syllabus Topic</label>
          <select
            id="focus-topic-select"
            className="select"
            value={activeTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            disabled={pendingTopics.length === 0}
          >
            {pendingTopics.length === 0 ? (
              <option value="">All topics completed</option>
            ) : (
              pendingTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.completedHours}/{t.estimatedHours}h)
                </option>
              ))
            )}
          </select>
        </div>

        <div className="sub-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <div className="mono-sub">TOTAL LOGGED FOCUS</div>
            <strong>{totalFocusMinutes} minutes</strong>
            {nextSession && (
              <div className="mono-sub" style={{ marginTop: '2px' }}>
                Next scheduled: {nextSubj?.code ?? ''} {nextSession.date} @ {nextSession.startTime}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`btn btn-sm ${remindersEnabled ? 'btn-primary' : ''}`}
            onClick={handleReminderClick}
          >
            {remindersEnabled ? <Bell size={13} /> : <BellOff size={13} />}
            {remindersEnabled ? 'Reminders ON' : 'Reminders OFF'}
          </button>
        </div>
      </aside>
    </div>
  );
};
