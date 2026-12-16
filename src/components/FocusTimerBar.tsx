import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { StudySession, Subject, Topic } from '../types/planner';
import { roundHours } from '../utils/dateUtils';

interface FocusTimerBarProps {
  topics: Topic[];
  subjects: Subject[];
  nextSession?: StudySession;
  remindersEnabled: boolean;
  totalFocusMinutes: number;
  onToggleReminders: () => void;
  onLogFocusMinutes: (topicId: string, minutes: number) => void;
}

export const FocusTimerBar: React.FC<FocusTimerBarProps> = ({
  topics,
  subjects,
  nextSession,
  remindersEnabled,
  totalFocusMinutes,
  onToggleReminders,
  onLogFocusMinutes,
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

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (activeTopicId) {
            onLogFocusMinutes(activeTopicId, durationMinutes);
          }
          if (remindersEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('StudyPulse Focus Complete', {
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

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const handleReminderClick = async () => {
    if (!remindersEnabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission failure
      }
    }
    onToggleReminders();
  };

  const nextSubj = nextSession
    ? subjects.find((s) => s.id === nextSession.subjectId)
    : undefined;
  const nextTopic = nextSession
    ? topics.find((t) => t.id === nextSession.topicId)
    : undefined;

  return (
    <div className="focus-bar">
      <div className="focus-bar-left">
        <div className="focus-clock">
          <Timer size={15} style={{ color: running ? 'var(--accent-red)' : 'var(--text-muted)' }} />
          <span className="dot-heading" style={{ fontSize: '1.15rem' }}>
            {mm}:{ss}
          </span>
        </div>

        <select
          className="select"
          style={{ width: 'auto', maxWidth: '240px', padding: '5px 10px', fontSize: '0.78rem' }}
          value={activeTopicId}
          onChange={(e) => setSelectedTopicId(e.target.value)}
          disabled={pendingTopics.length === 0}
          aria-label="Focus timer topic"
        >
          {pendingTopics.length === 0 ? (
            <option value="">All topics completed</option>
          ) : (
            pendingTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))
          )}
        </select>

        <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm ${durationMinutes === 25 ? 'btn-primary' : ''}`}
            onClick={() => changePreset(25)}
          >
            25m
          </button>
          <button
            type="button"
            className={`btn btn-sm ${durationMinutes === 50 ? 'btn-primary' : ''}`}
            onClick={() => changePreset(50)}
          >
            50m
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!activeTopicId}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? <Pause size={12} /> : <Play size={12} />}
            {running ? 'Pause' : 'Focus'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(durationMinutes * 60);
            }}
            title="Reset timer"
          >
            <RotateCcw size={12} />
          </button>
          {secondsLeft < durationMinutes * 60 && activeTopicId && (
            <button
              type="button"
              className="btn btn-sm btn-success"
              onClick={() => {
                setRunning(false);
                onLogFocusMinutes(activeTopicId, elapsedMinutes);
                setSecondsLeft(durationMinutes * 60);
              }}
            >
              <Check size={12} /> Log {roundHours(elapsedMinutes / 60)}h
            </button>
          )}
        </div>
      </div>

      <div className="focus-bar-right">
        {nextSession && nextTopic && (
          <span className="mono-sub">
            NEXT: {nextSubj?.code ?? ''} {nextSession.date} @ {nextSession.startTime}
          </span>
        )}
        <span className="badge badge-neutral">
          LOGGED: {totalFocusMinutes}M
        </span>
        <button
          type="button"
          className={`btn btn-sm ${remindersEnabled ? 'btn-primary' : ''}`}
          onClick={handleReminderClick}
          title="Toggle browser study reminders"
        >
          {remindersEnabled ? <Bell size={12} /> : <BellOff size={12} />}
          {remindersEnabled ? 'Reminders ON' : 'Reminders'}
        </button>
      </div>
    </div>
  );
};
