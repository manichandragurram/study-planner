import { describe, expect, it } from 'vitest';
import { generateSchedule } from './scheduler';
import { AvailabilityConfig, Subject, Topic } from '../types/planner';
import { SAMPLE_PRESETS } from '../data/samplePresets';

const baseAvailability: AvailabilityConfig = {
  startDate: '2026-12-16',
  weeklyHours: {
    sun: 4,
    mon: 3,
    tue: 3,
    wed: 3,
    thu: 3,
    fri: 3,
    sat: 4,
  },
  preferredStartTime: '18:00',
  maxSessionHours: 1.5,
  studyOnExamDay: false,
  dateOverrides: {},
};

describe('generateSchedule', () => {
  it('produces a feasible schedule when capacity exceeds required hours', () => {
    const preset = SAMPLE_PRESETS[0].buildState('2026-12-16');
    const result = generateSchedule(preset.subjects, preset.topics, preset.availability);

    expect(result.isFeasible).toBe(true);
    expect(result.infeasibilityFlags).toHaveLength(0);
    expect(result.unscheduledTopics).toHaveLength(0);
    expect(result.totalScheduledHours).toBe(result.totalRequiredHours);
    expect(result.sessions.length).toBeGreaterThan(0);

    // Ensure no session is scheduled on or after the subject's exam date when studyOnExamDay=false
    const subjectMap = new Map(preset.subjects.map((s) => [s.id, s]));
    for (const session of result.sessions) {
      const subj = subjectMap.get(session.subjectId)!;
      expect(session.date < subj.examDate).toBe(true);
    }
  });

  it('flags infeasible workloads and computes exact deficit hours', () => {
    const preset = SAMPLE_PRESETS[1].buildState('2026-12-16');
    const result = generateSchedule(preset.subjects, preset.topics, preset.availability);

    expect(result.isFeasible).toBe(false);
    expect(result.infeasibilityFlags.length).toBeGreaterThan(0);
    expect(result.unscheduledTopics.length).toBeGreaterThan(0);
    const globalFlag = result.infeasibilityFlags.find((f) => f.scope === 'global');
    expect(globalFlag).toBeDefined();
    expect(globalFlag!.deficitHours).toBeGreaterThan(0);
    expect(globalFlag!.recommendations.length).toBeGreaterThan(0);
  });

  it('respects daily capacity and dateOverrides (blackout days)', () => {
    const subjects: Subject[] = [
      { id: 's1', name: 'Math', code: 'M101', examDate: '2026-12-20', color: '#6366f1' },
    ];
    const topics: Topic[] = [
      {
        id: 't1',
        subjectId: 's1',
        title: 'Calculus',
        estimatedHours: 6,
        completedHours: 0,
        difficulty: 4,
        confidence: 3,
        status: 'pending',
      },
    ];
    const availability: AvailabilityConfig = {
      ...baseAvailability,
      dateOverrides: {
        '2026-12-17': 0, // blackout day
      },
    };

    const result = generateSchedule(subjects, topics, availability);
    const sessionsOnBlackout = result.sessions.filter((s) => s.date === '2026-12-17');
    expect(sessionsOnBlackout).toHaveLength(0);
    expect(result.isFeasible).toBe(true);
    expect(result.totalScheduledHours).toBe(6);
  });

  it('recalculates accurately when completedHours increases', () => {
    const subjects: Subject[] = [
      { id: 's1', name: 'Physics', code: 'P101', examDate: '2026-12-19', color: '#0ea5e9' },
    ];
    const topicsBefore: Topic[] = [
      {
        id: 't1',
        subjectId: 's1',
        title: 'Quantum Mechanics',
        estimatedHours: 12,
        completedHours: 0,
        difficulty: 5,
        confidence: 2,
        status: 'pending',
      },
    ];
    const before = generateSchedule(subjects, topicsBefore, baseAvailability);
    expect(before.isFeasible).toBe(false); // 3 days * 3h = 9h < 12h

    const topicsAfter: Topic[] = [
      {
        ...topicsBefore[0],
        completedHours: 4,
        status: 'in_progress',
      },
    ];
    const after = generateSchedule(subjects, topicsAfter, baseAvailability);
    expect(after.isFeasible).toBe(true); // 8h remaining <= 9h available
    expect(after.totalRequiredHours).toBe(8);
  });
});
