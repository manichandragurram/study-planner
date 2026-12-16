import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { AvailabilityConfig, ScheduleResult, Subject, Topic } from '../types/planner';
import { generateSchedule } from '../engine/scheduler';

interface WhatIfAdvisorDrawerProps {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  topics: Topic[];
  availability: AvailabilityConfig;
  currentSchedule: ScheduleResult;
  onApplyAvailability: (next: AvailabilityConfig, summary: string) => void;
}

export const WhatIfAdvisorDrawer: React.FC<WhatIfAdvisorDrawerProps> = ({
  open,
  onClose,
  subjects,
  topics,
  availability,
  currentSchedule,
  onApplyAvailability,
}) => {
  const [extraDailyHours, setExtraDailyHours] = useState(0);
  const [allowExamDay, setAllowExamDay] = useState(availability.studyOnExamDay);
  const [maxBlock, setMaxBlock] = useState(availability.maxSessionHours);

  const simulatedAvailability = useMemo<AvailabilityConfig>(() => {
    const wh = availability.weeklyHours;
    return {
      ...availability,
      studyOnExamDay: allowExamDay,
      maxSessionHours: maxBlock,
      weeklyHours: {
        sun: Math.min(16, wh.sun + extraDailyHours),
        mon: Math.min(16, wh.mon + extraDailyHours),
        tue: Math.min(16, wh.tue + extraDailyHours),
        wed: Math.min(16, wh.wed + extraDailyHours),
        thu: Math.min(16, wh.thu + extraDailyHours),
        fri: Math.min(16, wh.fri + extraDailyHours),
        sat: Math.min(16, wh.sat + extraDailyHours),
      },
    };
  }, [availability, extraDailyHours, allowExamDay, maxBlock]);

  const simulatedSchedule = useMemo(
    () => generateSchedule(subjects, topics, simulatedAvailability),
    [subjects, topics, simulatedAvailability]
  );

  const currentDeficit = currentSchedule.infeasibilityFlags[0]?.deficitHours ?? 0;
  const simDeficit = simulatedSchedule.infeasibilityFlags[0]?.deficitHours ?? 0;

  const highRiskCount = topics.filter(
    (t) => t.status !== 'completed' && t.difficulty >= 4 && t.confidence <= 2
  ).length;

  const hasChanges =
    extraDailyHours !== 0 ||
    allowExamDay !== availability.studyOnExamDay ||
    maxBlock !== availability.maxSessionHours;

  if (!open) return null;

  return (
    <div
      className="drawer-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="What-If Feasibility Simulator"
    >
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
          <div>
            <span className="mono-tag">// SMART CAPACITY SIMULATOR</span>
            <h3 style={{ marginTop: '4px', fontSize: '1.22rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SlidersHorizontal size={18} style={{ color: 'var(--accent-cyan)' }} />
              What-If Feasibility Advisor
            </h3>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close simulator">
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Preview how daily study adjustments change feasibility before committing them to your live schedule.
        </p>

        {/* Live Telemetry Comparison */}
        <div className="sub-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="mono-tag">SIMULATED OUTCOME</span>
            <span className={`badge ${simulatedSchedule.isFeasible ? 'badge-success' : 'badge-danger'}`}>
              {simulatedSchedule.isFeasible ? (
                <>
                  <CheckCircle2 size={12} /> FEASIBLE
                </>
              ) : (
                <>
                  <AlertTriangle size={12} /> {simDeficit}H DEFICIT
                </>
              )}
            </span>
          </div>

          <div className="seal-stat-grid">
            <div>
              <div className="mono-sub">SCHEDULED HOURS</div>
              <strong>
                {currentSchedule.totalScheduledHours}h → {simulatedSchedule.totalScheduledHours}h
              </strong>
            </div>
            <div>
              <div className="mono-sub">DEFICIT DELTA</div>
              <strong style={{ color: simDeficit === 0 ? 'var(--success)' : 'var(--danger)' }}>
                {currentDeficit}h → {simDeficit}h
              </strong>
            </div>
            <div>
              <div className="mono-sub">UTILIZATION</div>
              <strong>{simulatedSchedule.utilizationPercent}%</strong>
            </div>
            <div>
              <div className="mono-sub">UNPLACED TOPICS</div>
              <strong>{simulatedSchedule.unscheduledTopics.length}</strong>
            </div>
          </div>
        </div>

        {/* Simulation Controls */}
        <div className="sub-panel" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="field">
            <label htmlFor="sim-boost">Daily Capacity Boost: +{extraDailyHours}h / day</label>
            <input
              id="sim-boost"
              type="range"
              min="0"
              max="4"
              step="0.5"
              value={extraDailyHours}
              onChange={(e) => setExtraDailyHours(parseFloat(e.target.value))}
              style={{ accentColor: 'var(--accent-cyan)' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between' }} className="mono-sub">
              <span>+0h</span>
              <span>+1h</span>
              <span>+2h</span>
              <span>+3h</span>
              <span>+4h</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="sim-block">Max Session Block Length</label>
            <select
              id="sim-block"
              className="select"
              value={maxBlock}
              onChange={(e) => setMaxBlock(parseFloat(e.target.value))}
            >
              <option value="1">1.0h blocks</option>
              <option value="1.5">1.5h blocks</option>
              <option value="2">2.0h blocks</option>
              <option value="3">3.0h blocks</option>
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.86rem' }}>
            <input
              type="checkbox"
              checked={allowExamDay}
              onChange={(e) => setAllowExamDay(e.target.checked)}
              style={{ accentColor: 'var(--accent-indigo)' }}
            />
            <span>Allow light revision on exam day</span>
          </label>
        </div>

        {/* Tactical Insights */}
        <div className="sub-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div className="mono-tag" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={12} /> ENGINE RECOMMENDATIONS
          </div>
          {simulatedSchedule.isFeasible ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              All {simulatedSchedule.totalRequiredHours}h of pending study fit cleanly before exam deadlines
              {highRiskCount > 0 ? `. Prioritize the ${highRiskCount} high-difficulty / low-confidence topic(s) first.` : '.'}
            </p>
          ) : (
            <ul className="flag-recs" style={{ margin: 0 }}>
              {simulatedSchedule.infeasibilityFlags[0]?.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ marginTop: 'auto', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!hasChanges}
            onClick={() => {
              onApplyAvailability(
                simulatedAvailability,
                `Applied What-If plan (+${extraDailyHours}h/day) and recalculated schedule.`
              );
              onClose();
            }}
          >
            <TrendingUp size={14} /> Apply Simulated Plan
          </button>
        </div>
      </aside>
    </div>
  );
};
