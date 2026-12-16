import { describe, expect, it } from 'vitest';
import {
  buildExamGoogleCalendarUrl,
  buildGoogleCalendarUrl,
  buildICSContent,
} from './calendarExport';
import { StudySession, Subject, Topic } from '../types/planner';

describe('calendarExport', () => {
  const subject: Subject = {
    id: 's1',
    name: 'Operating Systems',
    code: 'CS302',
    examDate: '2026-12-24',
    color: '#0ea5e9',
  };

  const topic: Topic = {
    id: 't1',
    subjectId: 's1',
    title: 'Virtual Memory & Paging',
    estimatedHours: 4,
    completedHours: 0,
    difficulty: 5,
    confidence: 2,
    status: 'pending',
  };

  const session: StudySession = {
    id: 'sess-1',
    date: '2026-12-18',
    startTime: '17:30',
    endTime: '19:00',
    durationHours: 1.5,
    subjectId: 's1',
    topicId: 't1',
    sessionType: 'study',
    priorityScore: 9.2,
    reason: 'Difficulty 5/5 • Exam in 6d',
  };

  it('builds valid RFC-5545 VCALENDAR output with study sessions and exam events', () => {
    const ics = buildICSContent([session], [subject], [topic]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).toContain('SUMMARY:[Study] CS302: Virtual Memory & Paging');
    expect(ics).toContain('DTSTART:20261218T173000');
    expect(ics).toContain('DTEND:20261218T190000');
    expect(ics).toContain('SUMMARY:EXAM: Operating Systems (CS302)');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224');
    expect(ics).toContain('BEGIN:VALARM');
  });

  it('builds valid Google Calendar template links for sessions and exams', () => {
    const sessUrl = buildGoogleCalendarUrl(session, subject, topic);
    expect(sessUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(sessUrl).toContain('action=TEMPLATE');
    expect(sessUrl).toContain('20261218T173000%2F20261218T190000');

    const examUrl = buildExamGoogleCalendarUrl(subject);
    expect(examUrl).toContain('EXAM%3A+Operating+Systems');
    expect(examUrl).toContain('20261224%2F20261225');
  });
});
