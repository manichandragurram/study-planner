import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { ScheduleResult, Subject, Topic } from '../types/planner';
import { diffDaysISO, formatDisplayDate, formatShortDate, getTodayISO, roundHours } from '../utils/dateUtils';
import { buildExamGoogleCalendarUrl } from '../utils/calendarExport';
import { getTopicRemainingHours } from '../engine/scheduler';
import { useRevealOnScroll } from '../hooks/useRevealOnScroll';

interface OverviewCardsProps {
  subjects: Subject[];
  topics: Topic[];
  schedule: ScheduleResult;
  onGoToAvailability: () => void;
  onGoToSchedule: () => void;
  onGoToSyllabus: () => void;
  onGoToQuiz: () => void;
  onOpenAdvisor: () => void;
  onOpenFocus: () => void;
  onQuickBoostCapacity: (extraHoursPerDay: number) => void;
}

export const OverviewCards: React.FC<OverviewCardsProps> = ({
  subjects,
  topics,
  schedule,
  onGoToAvailability,
  onGoToSchedule,
  onGoToSyllabus,
  onGoToQuiz,
  onOpenAdvisor,
  onOpenFocus,
  onQuickBoostCapacity,
}) => {
  const today = getTodayISO();
  const [deckIndex, setDeckIndex] = useState(0);
  const [sealFlipped, setSealFlipped] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(true);
  const [showAllSubjects, setShowAllSubjects] = useState(false);

  const revealTelemetry = useRevealOnScroll();
  const revealDeck = useRevealOnScroll();

  const completedCount = topics.filter((t) => t.status === 'completed').length;
  const totalTopics = topics.length;
  const progressPct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  const sortedSubjects = [...subjects].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const upcomingExams = sortedSubjects.filter((s) => s.examDate >= today);
  const nextExam = upcomingExams[0] ?? sortedSubjects[0];
  const nextExamDays = nextExam ? diffDaysISO(today, nextExam.examDate) : null;

  const primaryDeficit = schedule.infeasibilityFlags[0]?.deficitHours ?? 0;

  const highRiskTopics = topics.filter(
    (t) => t.status !== 'completed' && t.difficulty >= 4 && t.confidence <= 2
  );

  const nextSession = schedule.sessions[0];
  const nextSessionSubject = nextSession
    ? subjects.find((s) => s.id === nextSession.subjectId)
    : undefined;
  const nextSessionTopic = nextSession
    ? topics.find((t) => t.id === nextSession.topicId)
    : undefined;

  const chartDays = schedule.daySummaries.slice(0, 14);
  const maxDayHours = Math.max(
    1,
    ...chartDays.map((d) => Math.max(d.capacityHours, d.scheduledHours))
  );

  const safeIndex = sortedSubjects.length > 0 ? deckIndex % sortedSubjects.length : 0;
  const activeSubject = sortedSubjects[safeIndex];

  const cycleDeck = (dir: -1 | 1) => {
    if (sortedSubjects.length === 0) return;
    setDeckIndex((prev) => (prev + dir + sortedSubjects.length) % sortedSubjects.length);
  };

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Section Header */}
      <div className="view-header">
        <div>
          <span className="view-kicker">
            <span className={`live-dot ${schedule.isFeasible ? '' : 'is-danger'}`} />
            Mission Control
          </span>
          <h1 className="view-title">Academic Orbit & Readiness</h1>
          <p className="view-subtitle">
            Prioritised exam preparation calibrated to your daily capacity and topic mastery.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={onOpenAdvisor}>
            <SlidersHorizontal size={13} /> What-If Simulator
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onGoToSchedule}>
            <Calendar size={13} /> View Timeline ({schedule.sessions.length})
          </button>
        </div>
      </div>

      {/* Feasibility Status Banner */}
      {topics.length > 0 && (
        <div className={`banner ${schedule.isFeasible ? 'banner-feasible' : 'banner-infeasible'}`}>
          <div className="banner-header">
            <div className="banner-title">
              {schedule.isFeasible ? (
                <>
                  <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
                  <span>
                    Workload Feasible — {schedule.totalRequiredHours}h fit within your{' '}
                    {schedule.totalAvailableHours}h window ({schedule.utilizationPercent}% capacity)
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={18} style={{ color: 'var(--danger)' }} />
                  <span>
                    Infeasible Workload Flagged — {primaryDeficit}h deficit before exam deadlines
                  </span>
                </>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {!schedule.isFeasible && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={onOpenAdvisor}
                  >
                    <SlidersHorizontal size={13} /> Resolve in What-If Advisor
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onQuickBoostCapacity(1)}
                  >
                    <TrendingUp size={13} /> Quick Fix: +1h/day
                  </button>
                </>
              )}
            </div>
          </div>

          {!schedule.isFeasible && schedule.infeasibilityFlags.length > 0 && (
            <div className="flag-card">
              <div style={{ fontWeight: 600, fontSize: '0.87rem' }}>
                {schedule.infeasibilityFlags[0].message}
              </div>
              <ul className="flag-recs">
                {schedule.infeasibilityFlags[0].recommendations.slice(0, 2).map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Next-Best-Action Card */}
      {nextSession && nextSessionTopic && (
        <div className="next-mission-card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span className="mono-tag">// NEXT RECOMMENDED REVISION BLOCK</span>
            <div style={{ fontSize: '1.15rem', fontWeight: 600, fontFamily: 'var(--font-display)' }}>
              {nextSessionTopic.title}
            </div>
            <div className="mono-sub">
              {nextSessionSubject?.code ?? 'SUBJ'} • {formatDisplayDate(nextSession.date)} at{' '}
              {nextSession.startTime} ({nextSession.durationHours}h) • {nextSession.reason}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onOpenFocus}>
              Start Focus Sprint <ArrowRight size={14} />
            </button>
            <button type="button" className="btn" onClick={onGoToQuiz}>
              Calibrate via Quiz
            </button>
          </div>
        </div>
      )}

      {/* 4 Minimalist KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Remaining Effort</span>
            <Clock size={14} />
          </div>
          <div className="kpi-value">{schedule.totalRequiredHours}h</div>
          <div className="kpi-sub">
            {schedule.totalScheduledHours}h scheduled across {schedule.sessions.length} blocks
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Available Capacity</span>
            <SlidersHorizontal size={14} />
          </div>
          <div className="kpi-value">{schedule.totalAvailableHours}h</div>
          <div className="kpi-sub">{schedule.utilizationPercent}% utilized before exams</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Syllabus Mastery</span>
            <CheckCircle2 size={14} />
          </div>
          <div className="kpi-value">
            {completedCount}/{totalTopics}
          </div>
          <div className="progress-track" style={{ marginTop: '4px' }}>
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Next Exam</span>
            <Calendar size={14} />
          </div>
          <div className="kpi-value">
            {nextExam ? (nextExamDays === 0 ? 'TODAY' : `${nextExamDays}D`) : '—'}
          </div>
          <div className="kpi-sub">
            {nextExam
              ? `${nextExam.code || nextExam.name} • ${formatDisplayDate(nextExam.examDate)}`
              : 'Add a subject exam date'}
          </div>
        </div>
      </div>

      {/* Interactive Subject Orbit Deck + 3D Readiness Seal */}
      <div
        ref={revealDeck.ref}
        className={`orbit-deck-grid reveal-section ${revealDeck.visible ? 'is-visible' : ''}`}
      >
        <div
          className="card deck-widget"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') cycleDeck(1);
            if (e.key === 'ArrowLeft') cycleDeck(-1);
          }}
          aria-label="Interactive subject deck. Use left and right arrow keys to cycle."
        >
          <div className="card-header" style={{ marginBottom: '4px' }}>
            <div>
              <span className="mono-tag">// SUBJECT ORBIT DECK</span>
              <h3 style={{ marginTop: '4px' }}>Active Exam Tracks</h3>
            </div>
            {sortedSubjects.length > 1 && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => cycleDeck(-1)}
                  aria-label="Previous subject card"
                >
                  <ArrowLeft size={13} />
                </button>
                <span className="mono-sub">
                  {safeIndex + 1}/{sortedSubjects.length}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => cycleDeck(1)}
                  aria-label="Next subject card"
                >
                  <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="deck-stack">
            {sortedSubjects.slice(0, 2).map((_, layer) => (
              <div
                key={layer}
                className="deck-back-card"
                style={{
                  transform: `translateY(${(layer + 1) * 7}px) scale(${1 - (layer + 1) * 0.035})`,
                  opacity: 0.45 - layer * 0.14,
                }}
              />
            ))}

            {activeSubject ? (
              (() => {
                const subjTopics = topics.filter((t) => t.subjectId === activeSubject.id);
                const remHours = roundHours(
                  subjTopics.reduce((sum, t) => sum + getTopicRemainingHours(t), 0)
                );
                const daysLeft = diffDaysISO(today, activeSubject.examDate);
                const hasDeficit = schedule.infeasibilityFlags.some(
                  (f) => f.subjectId === activeSubject.id
                );

                return (
                  <div className="deck-front-card" onClick={onGoToSyllabus}>
                    <div className="deck-top-row">
                      <span className="mono-tag">{activeSubject.code}</span>
                      <span className={`badge ${hasDeficit ? 'badge-danger' : 'badge-success'}`}>
                        {hasDeficit ? 'DEFICIT' : 'ON TRACK'}
                      </span>
                    </div>
                    <div className="deck-title">{activeSubject.name}</div>
                    <div className="mono-sub">
                      Exam {formatDisplayDate(activeSubject.examDate)} •{' '}
                      {daysLeft <= 0 ? 'TODAY' : `${daysLeft} days left`}
                    </div>
                    <div className="deck-pills">
                      <span className="badge badge-neutral">{remHours}h remaining</span>
                      <span className="badge badge-neutral">{subjTopics.length} topics</span>
                      <span className="badge badge-cyan">Manage Syllabus →</span>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="deck-front-card" onClick={onGoToSyllabus}>
                <div className="deck-title">No Subjects Loaded</div>
                <div className="mono-sub">Open Syllabus or load a sample preset to begin.</div>
              </div>
            )}
          </div>
        </div>

        {/* 3D Flippable Readiness Seal */}
        <div className="seal-perspective">
          <div
            className={`seal-card ${sealFlipped ? 'is-flipped' : ''}`}
            onClick={() => setSealFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSealFlipped((f) => !f);
              }
            }}
            aria-label="Inspect readiness seal"
          >
            <div className="seal-face seal-front">
              <div className="seal-ring">
                {schedule.isFeasible ? (
                  <ShieldCheck size={26} />
                ) : (
                  <ShieldAlert size={26} style={{ color: 'var(--danger)' }} />
                )}
              </div>
              <div className="dot-heading" style={{ fontSize: '1.05rem' }}>
                Readiness Seal
              </div>
              <div className="mono-sub">{progressPct}% Syllabus Completed</div>
              <span className="badge badge-indigo">
                <RotateCw size={11} /> Flip for Capacity Audit
              </span>
            </div>

            <div className="seal-face seal-back">
              <div className="mono-tag">// CAPACITY AUDIT</div>
              <div className="seal-stat-grid">
                <div>
                  <div className="mono-sub">REQUIRED</div>
                  <strong>{schedule.totalRequiredHours}h</strong>
                </div>
                <div>
                  <div className="mono-sub">CAPACITY</div>
                  <strong>{schedule.totalAvailableHours}h</strong>
                </div>
                <div>
                  <div className="mono-sub">UTILIZED</div>
                  <strong>{schedule.utilizationPercent}%</strong>
                </div>
                <div>
                  <div className="mono-sub">BLOCKS</div>
                  <strong>{schedule.sessions.length}</strong>
                </div>
              </div>
              <span className="badge badge-neutral">
                <RotateCw size={11} /> Flip Back
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Progressive Disclosure: Expandable Telemetry & Watchlist */}
      <div
        ref={revealTelemetry.ref}
        className={`card reveal-section ${revealTelemetry.visible ? 'is-visible' : ''}`}
      >
        <button
          type="button"
          className="expand-trigger"
          onClick={() => setShowAnalytics((v) => !v)}
          aria-expanded={showAnalytics}
        >
          <div>
            <span className="mono-tag">// TELEMETRY & RISK MATRIX</span>
            <h3 style={{ marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BarChart3 size={16} style={{ color: 'var(--accent-cyan)' }} />
              14-Day Capacity Load & Priority Watchlist
            </h3>
          </div>
          <span className="btn btn-sm btn-ghost">
            {showAnalytics ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {showAnalytics ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {showAnalytics && (
          <div className="two-col-grid" style={{ marginTop: '16px' }}>
            <div className="sub-panel">
              <div className="card-header" style={{ marginBottom: '6px' }}>
                <span className="mono-sub">DAILY CAPACITY [OUTLINE] VS SCHEDULED [FILL]</span>
                <button type="button" className="btn btn-sm btn-ghost" onClick={onGoToAvailability}>
                  Tune Capacity
                </button>
              </div>
              {chartDays.length > 0 ? (
                <div className="mono-chart">
                  {chartDays.map((d) => {
                    const capPct = Math.round((d.capacityHours / maxDayHours) * 100);
                    const usedPct = Math.round((d.scheduledHours / maxDayHours) * 100);
                    const hasExam = d.examsOnDate.length > 0;
                    return (
                      <div
                        key={d.date}
                        className="chart-col"
                        title={`${d.date}: ${d.scheduledHours}h / ${d.capacityHours}h`}
                      >
                        <div className="chart-bar-wrap">
                          <div className="chart-bar-cap" style={{ height: `${capPct}%` }} />
                          <div
                            className={`chart-bar-used ${hasExam ? 'is-exam' : ''}`}
                            style={{ height: `${usedPct}%` }}
                          />
                        </div>
                        <span className="chart-label">
                          {formatShortDate(d.date).replace(' ', '\n')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mono-sub">No upcoming days in planning window.</p>
              )}
            </div>

            <div className="sub-panel">
              <div className="card-header" style={{ marginBottom: '10px' }}>
                <span className="mono-sub">HIGH-DIFFICULTY × LOW-CONFIDENCE WATCHLIST</span>
                <span className={`badge ${highRiskTopics.length > 0 ? 'badge-danger' : 'badge-indigo'}`}>
                  {highRiskTopics.length} HIGH RISK
                </span>
              </div>
              {highRiskTopics.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  No topics currently sit in the high-difficulty (4–5) & low-confidence (1–2) zone.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {highRiskTopics.slice(0, 4).map((t) => {
                    const s = subjects.find((sub) => sub.id === t.subjectId);
                    return (
                      <div
                        key={t.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '9px 12px',
                          borderRadius: '10px',
                          border: '1px solid var(--border)',
                          background: 'rgba(6, 10, 24, 0.6)',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: '0.85rem' }}>{t.title}</strong>
                          <div className="mono-sub">
                            {s?.code ?? 'SUBJ'} • {getTopicRemainingHours(t)}h left
                          </div>
                        </div>
                        <span className="badge badge-danger">
                          D{t.difficulty} / C{t.confidence}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Progressive Disclosure: All Subjects Breakdown */}
      {subjects.length > 0 && (
        <div className="card">
          <button
            type="button"
            className="expand-trigger"
            onClick={() => setShowAllSubjects((v) => !v)}
            aria-expanded={showAllSubjects}
          >
            <div>
              <span className="mono-tag">// SUBJECT BREAKDOWN</span>
              <h3 style={{ marginTop: '3px' }}>
                All Subjects & Exam Countdowns ({subjects.length})
              </h3>
            </div>
            <span className="btn btn-sm btn-ghost">
              {showAllSubjects ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {showAllSubjects ? 'Hide Details' : 'Show All'}
            </span>
          </button>

          {showAllSubjects && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: '12px',
                marginTop: '16px',
              }}
            >
              {sortedSubjects.map((subj) => {
                const subjTopics = topics.filter((t) => t.subjectId === subj.id);
                const totalEst = subjTopics.reduce((s, t) => s + t.estimatedHours, 0);
                const remaining = subjTopics.reduce((s, t) => s + getTopicRemainingHours(t), 0);
                const doneHours = Math.max(0, totalEst - remaining);
                const pct = totalEst > 0 ? Math.round((doneHours / totalEst) * 100) : 0;
                const daysLeft = diffDaysISO(today, subj.examDate);
                const hasFlag = schedule.infeasibilityFlags.some((f) => f.subjectId === subj.id);

                return (
                  <div key={subj.id} className="sub-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{subj.name}</strong>
                      <span
                        className={`badge ${
                          hasFlag ? 'badge-danger' : daysLeft <= 4 ? 'badge-warning' : 'badge-indigo'
                        }`}
                      >
                        {daysLeft < 0 ? 'PASSED' : daysLeft === 0 ? 'TODAY' : `${daysLeft}D LEFT`}
                      </span>
                    </div>
                    <div className="mono-sub">
                      {formatDisplayDate(subj.examDate)} • {Math.round(remaining * 10) / 10}h remaining
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <span>{pct}% complete</span>
                      <a
                        href={buildExamGoogleCalendarUrl(subj)}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          color: 'var(--accent-cyan)',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        GCal <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
