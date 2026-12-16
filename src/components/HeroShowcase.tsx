import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ScheduleResult, Subject, Topic } from '../types/planner';
import { diffDaysISO, formatDisplayDate, getTodayISO, roundHours } from '../utils/dateUtils';
import { getTopicRemainingHours } from '../engine/scheduler';
import { buildExamGoogleCalendarUrl } from '../utils/calendarExport';

interface HeroShowcaseProps {
  subjects: Subject[];
  topics: Topic[];
  schedule: ScheduleResult;
  autoRecalculate: boolean;
  onToggleAutoRecalculate: () => void;
  onEnterWorkspace: (tab?: 'overview' | 'schedule' | 'syllabus' | 'quiz' | 'documents' | 'availability') => void;
  onOpenPresets: () => void;
}

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  subjects,
  topics,
  schedule,
  autoRecalculate,
  onToggleAutoRecalculate,
  onEnterWorkspace,
  onOpenPresets,
}) => {
  const today = getTodayISO();
  const [deckIndex, setDeckIndex] = useState(0);
  const [sealFlipped, setSealFlipped] = useState(false);
  const [inspectedSubject, setInspectedSubject] = useState<Subject | null>(null);

  const sortedSubjects = [...subjects].sort((a, b) =>
    a.examDate.localeCompare(b.examDate)
  );
  const safeIndex =
    sortedSubjects.length > 0 ? deckIndex % sortedSubjects.length : 0;
  const activeSubject = sortedSubjects[safeIndex];

  const completedTopics = topics.filter((t) => t.status === 'completed').length;
  const completionPct =
    topics.length > 0 ? Math.round((completedTopics / topics.length) * 100) : 0;

  const nextSubject = sortedSubjects.find((s) => s.examDate >= today) ?? sortedSubjects[0];
  const nextDays = nextSubject ? diffDaysISO(today, nextSubject.examDate) : null;

  const cycleDeck = (dir: -1 | 1) => {
    if (sortedSubjects.length === 0) return;
    setDeckIndex((prev) => (prev + dir + sortedSubjects.length) % sortedSubjects.length);
  };

  const getSubjectMetrics = (subj: Subject) => {
    const subjTopics = topics.filter((t) => t.subjectId === subj.id);
    const remHours = roundHours(
      subjTopics.reduce((sum, t) => sum + getTopicRemainingHours(t), 0)
    );
    const daysLeft = diffDaysISO(today, subj.examDate);
    const hasDeficit = schedule.infeasibilityFlags.some(
      (f) => f.subjectId === subj.id
    );
    return { subjTopics, remHours, daysLeft, hasDeficit };
  };

  return (
    <section className="hero-band">
      {/* Subtle Monochrome Light Streaks */}
      <div className="hero-streaks" aria-hidden="true">
        <span className="streak streak-1" />
        <span className="streak streak-2" />
        <span className="streak streak-3" />
        <span className="streak streak-4" />
      </div>

      <div className="hero-inner">
        {/* Top Metadata Pill */}
        <div className="hero-pill">
          <span className="live-dot" />
          <span>
            ADAPTIVE EXAM ENGINE • {subjects.length} SUBJECTS •{' '}
            {autoRecalculate ? 'AUTO-RECALC LIVE' : 'MANUAL DRAFT'}
          </span>
        </div>

        {/* Interactive Display Headline with Embedded Pill Switch */}
        <h1 className="hero-headline" aria-label="Plan to Progress">
          <span className="hero-line">PLAN TO</span>
          <span className="hero-line hero-line-switch">
            <span>PR</span>
            <button
              type="button"
              role="switch"
              aria-checked={autoRecalculate}
              aria-label="Toggle live adaptive recalculation"
              className={`inline-pill-switch ${autoRecalculate ? 'is-on' : 'is-off'}`}
              onClick={onToggleAutoRecalculate}
              title={
                autoRecalculate
                  ? 'Adaptive Recalculation: ON (click to switch to Draft)'
                  : 'Manual Draft Mode (click to enable Adaptive Live)'
              }
            >
              <span className="inline-pill-knob">
                {autoRecalculate ? <Check size={14} strokeWidth={3} /> : <span className="knob-dot" />}
              </span>
            </button>
            <span>GRESS</span>
          </span>
        </h1>

        <p className="hero-lead">
          Prioritise hard syllabus topics, enforce real daily study availability, flag
          infeasible exam crunches early, and dynamically recalculate every time your
          progress or quiz scores shift.
        </p>

        {/* Primary Hero CTAs */}
        <div className="hero-cta-row">
          <button
            type="button"
            className="btn btn-primary hero-btn-lg"
            onClick={() => onEnterWorkspace('overview')}
          >
            Open Command Workspace <ArrowRight size={15} />
          </button>
          <button
            type="button"
            className="btn hero-btn-lg"
            onClick={() => onEnterWorkspace('documents')}
          >
            <FileText size={15} /> Summarize Docs
          </button>
          <button
            type="button"
            className="btn hero-btn-lg"
            onClick={onOpenPresets}
          >
            <FolderOpen size={15} /> Sample Syllabi
          </button>
        </div>

        {/* Tactile Bento Row: Telemetry Card + Stacked Subject Deck + 3D Flippable Readiness Seal */}
        <div className="hero-widgets-grid">
          {/* Widget 1: Live Telemetry */}
          <div className="telemetry-widget">
            <div className="mono-tag">// LIVE TELEMETRY</div>
            <div className="telemetry-value">
              {nextDays !== null ? (nextDays <= 0 ? 'TODAY' : `${nextDays}D`) : '—'}
            </div>
            <div className="mono-sub">
              {nextSubject
                ? `NEXT: ${nextSubject.code} (${formatDisplayDate(nextSubject.examDate)})`
                : 'NO EXAMS SCHEDULED'}
            </div>
            <div className="telemetry-footer">
              <span
                className={`badge ${
                  schedule.isFeasible ? 'badge-indigo' : 'badge-danger'
                }`}
              >
                {schedule.isFeasible ? 'FEASIBLE' : 'DEFICIT FLAGGED'}
              </span>
              <span className="mono-sub">
                {schedule.totalRequiredHours}H / {schedule.totalAvailableHours}H
              </span>
            </div>
          </div>

          {/* Widget 2: Stacked Subject Deck (Click/Keyboard Interactive) */}
          <div
            className="deck-widget"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') cycleDeck(1);
              if (e.key === 'ArrowLeft') cycleDeck(-1);
            }}
            aria-label="Interactive subject deck. Use left and right arrow keys to cycle."
          >
            <div className="deck-stack">
              {sortedSubjects.slice(0, 3).map((_, layer) => (
                <div
                  key={layer}
                  className="deck-back-card"
                  style={{
                    transform: `translateY(${(layer + 1) * 7}px) scale(${
                      1 - (layer + 1) * 0.035
                    }) rotate(${layer % 2 === 0 ? -1.4 : 1.4}deg)`,
                    opacity: 0.45 - layer * 0.12,
                  }}
                />
              ))}

              {activeSubject ? (
                (() => {
                  const { subjTopics, remHours, daysLeft, hasDeficit } =
                    getSubjectMetrics(activeSubject);
                  return (
                    <div
                      className="deck-front-card"
                      onClick={() => setInspectedSubject(activeSubject)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setInspectedSubject(activeSubject);
                      }}
                    >
                      <div className="deck-top-row">
                        <span className="mono-tag">
                          SUBJECT DECK • {safeIndex + 1}/{sortedSubjects.length}
                        </span>
                        <span
                          className={`badge ${
                            hasDeficit ? 'badge-danger' : 'badge-success'
                          }`}
                        >
                          {hasDeficit ? 'DEFICIT' : 'ON TRACK'}
                        </span>
                      </div>

                      <div className="deck-title">{activeSubject.name}</div>
                      <div className="mono-sub">
                        {activeSubject.code} • EXAM {formatDisplayDate(activeSubject.examDate)} (
                        {daysLeft <= 0 ? 'TODAY' : `${daysLeft}D`})
                      </div>

                      <div className="deck-pills">
                        <span className="badge badge-neutral">
                          {remHours}H REMAINING
                        </span>
                        <span className="badge badge-neutral">
                          {subjTopics.length} TOPICS
                        </span>
                        <span className="badge badge-indigo">INSPECT →</span>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="deck-front-card">
                  <div className="deck-title">No Subjects Loaded</div>
                  <div className="mono-sub">Add subjects or load a sample preset.</div>
                </div>
              )}
            </div>

            {sortedSubjects.length > 1 && (
              <div className="deck-controls">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => cycleDeck(-1)}
                  aria-label="Previous subject card"
                >
                  <ArrowLeft size={13} />
                </button>
                <span className="mono-sub">CYCLE DECK</span>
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

          {/* Widget 3: 3D Flippable Readiness Seal */}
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
              {/* Front */}
              <div className="seal-face seal-front">
                <div className="seal-ring">
                  {schedule.isFeasible ? (
                    <ShieldCheck size={26} />
                  ) : (
                    <ShieldAlert size={26} style={{ color: 'var(--danger)' }} />
                  )}
                </div>
                <div className="dot-heading" style={{ fontSize: '0.96rem' }}>
                  READINESS SEAL
                </div>
                <div className="mono-sub">
                  {completionPct}% SYLLABUS DONE
                </div>
                <span className="badge badge-neutral">
                  <RotateCw size={11} /> INSPECT SEAL
                </span>
              </div>

              {/* Back */}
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
                  <RotateCw size={11} /> FLIP BACK
                </span>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="scroll-cue"
          onClick={() => onEnterWorkspace('schedule')}
        >
          <span>JUMP TO REVISION TIMELINE</span>
          <ArrowDown size={14} />
        </button>
      </div>

      {/* Subject Credential Inspection Modal */}
      {inspectedSubject && (
        <div className="modal-backdrop" onClick={() => setInspectedSubject(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const { subjTopics, remHours, daysLeft, hasDeficit } =
                getSubjectMetrics(inspectedSubject);
              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span className="mono-tag">SUBJECT CREDENTIAL // {inspectedSubject.code}</span>
                      <h3 style={{ marginTop: '4px' }}>{inspectedSubject.name}</h3>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setInspectedSubject(null)}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="seal-stat-grid" style={{ padding: '12px', background: 'var(--surface-elevated)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div>
                      <div className="mono-sub">EXAM DATE</div>
                      <strong>{formatDisplayDate(inspectedSubject.examDate)}</strong>
                    </div>
                    <div>
                      <div className="mono-sub">COUNTDOWN</div>
                      <strong>{daysLeft <= 0 ? 'TODAY' : `${daysLeft} days`}</strong>
                    </div>
                    <div>
                      <div className="mono-sub">REMAINING</div>
                      <strong>{remHours}h</strong>
                    </div>
                    <div>
                      <div className="mono-sub">STATUS</div>
                      <strong style={{ color: hasDeficit ? 'var(--danger)' : 'var(--text)' }}>
                        {hasDeficit ? 'DEFICIT' : 'FEASIBLE'}
                      </strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="mono-tag">// SYLLABUS TOPICS ({subjTopics.length})</div>
                    {subjTopics.map((t) => (
                      <div
                        key={t.id}
                        style={{
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border)',
                          background: 'var(--surface-elevated)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '10px',
                          fontSize: '0.84rem',
                        }}
                      >
                        <span>{t.title}</span>
                        <span className="mono-sub">
                          {t.completedHours}/{t.estimatedHours}h • D{t.difficulty}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <a
                      href={buildExamGoogleCalendarUrl(inspectedSubject)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm"
                    >
                      <ExternalLink size={13} /> Add Exam to Google Cal
                    </a>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setInspectedSubject(null);
                          onEnterWorkspace('quiz');
                        }}
                      >
                        Take Diagnostic Quiz
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setInspectedSubject(null);
                          onEnterWorkspace('syllabus');
                        }}
                      >
                        Manage Topics
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </section>
  );
};
