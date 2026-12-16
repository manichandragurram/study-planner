import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Download,
  GitCommitHorizontal,
  List,
  RefreshCw,
} from 'lucide-react';
import {
  RecalculationDelta,
  ScheduleResult,
  StudySession,
  Subject,
  Topic,
} from '../types/planner';
import { formatDisplayDate } from '../utils/dateUtils';
import {
  buildGoogleCalendarUrl,
  downloadICSFile,
} from '../utils/calendarExport';

interface ScheduleViewProps {
  schedule: ScheduleResult;
  subjects: Subject[];
  topics: Topic[];
  lastDelta: RecalculationDelta | null;
  onRecalculate: () => void;
  onCompleteSession: (session: StudySession) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  schedule,
  subjects,
  topics,
  lastDelta,
  onRecalculate,
  onCompleteSession,
}) => {
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'timeline' | 'agenda'>('timeline');

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  const filteredSessions =
    filterSubjectId === 'all'
      ? schedule.sessions
      : schedule.sessions.filter((s) => s.subjectId === filterSubjectId);

  const sessionsByDate = new Map<string, StudySession[]>();
  for (const s of filteredSessions) {
    const arr = sessionsByDate.get(s.date) ?? [];
    arr.push(s);
    sessionsByDate.set(s.date, arr);
  }

  const visibleDays = schedule.daySummaries.filter((d) => {
    const hasSessions = (sessionsByDate.get(d.date)?.length ?? 0) > 0;
    const hasExams = d.examsOnDate.length > 0;
    return hasSessions || hasExams;
  });

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="view-header">
        <div>
          <span className="view-kicker">// ADAPTIVE TIMELINE</span>
          <h1 className="view-title">Revision Schedule</h1>
          <p className="view-subtitle">
            Sessions ordered by exam proximity, topic difficulty, and quiz confidence.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={schedule.sessions.length === 0 && subjects.length === 0}
            onClick={() => downloadICSFile(schedule.sessions, subjects, topics)}
          >
            <Download size={13} /> Export .ics
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onRecalculate}>
            <RefreshCw size={13} /> Recalculate
          </button>
        </div>
      </div>

      {/* Filter & View Switcher Bar */}
      <div className="card" style={{ padding: '14px 18px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="segmented-mini" role="group" aria-label="Schedule View Mode">
              <button
                type="button"
                className={`seg-btn ${viewMode === 'timeline' ? 'active' : ''}`}
                onClick={() => setViewMode('timeline')}
              >
                <GitCommitHorizontal size={13} /> Timeline
              </button>
              <button
                type="button"
                className={`seg-btn ${viewMode === 'agenda' ? 'active' : ''}`}
                onClick={() => setViewMode('agenda')}
              >
                <List size={13} /> Agenda
              </button>
            </div>

            <select
              className="select"
              style={{ width: 'auto' }}
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              aria-label="Filter schedule by subject"
            >
              <option value="all">All Subjects ({schedule.sessions.length} blocks)</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          {lastDelta && (
            <span className="badge badge-cyan">
              Updated: {lastDelta.sessionsCount} blocks ({lastDelta.newScheduledHours}h)
            </span>
          )}
        </div>
      </div>

      {/* Unscheduled Overflow Warning */}
      {schedule.unscheduledTopics.length > 0 && (
        <div className="banner banner-infeasible">
          <div className="banner-title">
            <AlertCircle size={18} style={{ color: 'var(--danger)' }} />
            <span>
              Unscheduled Overflow ({schedule.unscheduledTopics.length} topics exceed available capacity)
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {schedule.unscheduledTopics.map((u) => {
              const subj = subjectMap.get(u.subjectId);
              return (
                <div key={u.topicId} className="flag-card" style={{ padding: '8px 12px' }}>
                  <strong>{subj?.code ?? 'SUBJ'}:</strong> {u.title} —{' '}
                  <strong style={{ color: 'var(--danger)' }}>{u.unscheduledHours}h unplaced</strong>{' '}
                  (Exam {formatDisplayDate(u.examDate)})
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State */}
      {visibleDays.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '44px 20px' }}>
          <Calendar size={34} style={{ color: 'var(--accent-indigo)', marginBottom: '10px' }} />
          <h3>No study sessions scheduled</h3>
          <p style={{ color: 'var(--text-muted)', marginTop: '6px' }}>
            Add pending topics or increase your daily study availability to generate sessions.
          </p>
        </div>
      ) : viewMode === 'timeline' ? (
        <div className="v-timeline">
          <div className="v-timeline-spine" aria-hidden="true" />
          {visibleDays.map((day, idx) => {
            const daySessions = sessionsByDate.get(day.date) ?? [];
            const side = idx % 2 === 0 ? 'left' : 'right';
            const isExamDay = day.examsOnDate.length > 0;
            const pct =
              day.capacityHours > 0
                ? Math.min(100, Math.round((day.scheduledHours / day.capacityHours) * 100))
                : 0;

            return (
              <div key={day.date} className={`v-timeline-item ${side}`}>
                <div
                  className={`v-timeline-node ${isExamDay ? 'is-exam' : ''}`}
                  aria-hidden="true"
                />
                <div className="v-timeline-card">
                  <div className="v-timeline-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="mono-tag">DAY {String(idx + 1).padStart(2, '0')}</span>
                      <strong>{formatDisplayDate(day.date)}</strong>
                    </div>
                    <span className="mono-sub">
                      {day.scheduledHours}h / {day.capacityHours}h ({pct}%)
                    </span>
                  </div>

                  {isExamDay && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {day.examsOnDate.map((ex) => (
                        <span key={ex.id} className="badge badge-danger">
                          Exam: {ex.code} — {ex.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {daySessions.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {daySessions.map((sess) => {
                        const subj = subjectMap.get(sess.subjectId);
                        const topic = topicMap.get(sess.topicId);

                        return (
                          <div key={sess.id} className="timeline-session-row">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <span className="mono-sub" style={{ color: 'var(--text)' }}>
                                {sess.startTime}–{sess.endTime} ({sess.durationHours}h)
                              </span>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <span className="badge badge-neutral">{subj?.code ?? 'SUBJ'}</span>
                                <span
                                  className={`badge ${
                                    sess.sessionType === 'revision' ? 'badge-warning' : 'badge-indigo'
                                  }`}
                                >
                                  {sess.sessionType === 'revision' ? 'REV' : 'STUDY'}
                                </span>
                              </div>
                            </div>
                            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                              {topic?.title ?? 'Topic'}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                              {sess.reason}
                            </div>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                              <a
                                href={buildGoogleCalendarUrl(sess, subj, topic)}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-sm"
                              >
                                <CalendarPlus size={12} /> GCal
                              </a>
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() => onCompleteSession(sess)}
                              >
                                <CheckCircle2 size={12} /> Complete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {visibleDays.map((day) => {
            const daySessions = sessionsByDate.get(day.date) ?? [];
            const pct =
              day.capacityHours > 0
                ? Math.min(100, Math.round((day.scheduledHours / day.capacityHours) * 100))
                : 0;

            return (
              <div key={day.date} className="day-card">
                <div className="day-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.98rem' }}>
                      {formatDisplayDate(day.date)}
                    </strong>
                    {day.isOverride && (
                      <span className="badge badge-warning">Custom Override</span>
                    )}
                    {day.examsOnDate.map((ex) => (
                      <span key={ex.id} className="badge badge-danger">
                        Exam: {ex.code} — {ex.name}
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: '180px' }}>
                    <span className="mono-sub" style={{ whiteSpace: 'nowrap' }}>
                      {day.scheduledHours}h / {day.capacityHours}h
                    </span>
                    <div className="progress-track" style={{ width: '90px' }}>
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                {daySessions.length > 0 && (
                  <div className="session-list">
                    {daySessions.map((sess) => {
                      const subj = subjectMap.get(sess.subjectId);
                      const topic = topicMap.get(sess.topicId);

                      return (
                        <div key={sess.id} className="session-item">
                          <div className="session-time">
                            {sess.startTime} – {sess.endTime}
                            <div className="mono-sub">{sess.durationHours}h block</div>
                          </div>

                          <div className="session-info">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span
                                className="color-dot"
                                style={{
                                  background: subj?.color ?? 'var(--accent-cyan)',
                                  color: subj?.color ?? 'var(--accent-cyan)',
                                }}
                              />
                              <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                                {topic?.title ?? 'Topic'}
                              </span>
                              <span className="badge badge-neutral">
                                {subj?.code ?? 'SUBJ'}
                              </span>
                              <span
                                className={`badge ${
                                  sess.sessionType === 'revision' ? 'badge-warning' : 'badge-indigo'
                                }`}
                              >
                                {sess.sessionType === 'revision' ? 'REVISION' : 'STUDY'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {sess.reason} • Priority {sess.priorityScore}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <a
                              href={buildGoogleCalendarUrl(sess, subj, topic)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm"
                            >
                              <CalendarPlus size={13} /> GCal
                            </a>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => onCompleteSession(sess)}
                            >
                              <CheckCircle2 size={13} /> Complete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
