import {
  AvailabilityConfig,
  DayCapacitySummary,
  InfeasibilityFlag,
  ScheduleResult,
  StudySession,
  Subject,
  Topic,
  UnscheduledTopicInfo,
} from '../types/planner';
import {
  addDaysISO,
  addHoursToTime,
  diffDaysISO,
  getDayOfWeekKey,
  getTodayISO,
  listDatesBetween,
  roundHours,
} from '../utils/dateUtils';

export function getDayCapacity(dateISO: string, availability: AvailabilityConfig): {
  hours: number;
  isOverride: boolean;
} {
  if (Object.prototype.hasOwnProperty.call(availability.dateOverrides, dateISO)) {
    return {
      hours: Math.max(0, roundHours(availability.dateOverrides[dateISO] ?? 0)),
      isOverride: true,
    };
  }
  const key = getDayOfWeekKey(dateISO);
  return {
    hours: Math.max(0, roundHours(availability.weeklyHours[key] ?? 0)),
    isOverride: false,
  };
}

export function getLastStudyDate(examDate: string, studyOnExamDay: boolean): string {
  return studyOnExamDay ? examDate : addDaysISO(examDate, -1);
}

export function computeTopicPriorityScore(
  topic: Topic,
  examDate: string,
  referenceDate: string
): number {
  const daysLeft = Math.max(1, diffDaysISO(referenceDate, examDate));
  const difficultyWeight = 1 + (topic.difficulty - 1) * 0.25; // 1.0 - 2.0
  const confidenceGap = 1 + (5 - topic.confidence) * 0.2; // 1.0 - 1.8
  const urgencyScore = 12 / daysLeft;
  const inProgressBoost = topic.status === 'in_progress' ? 0.6 : 0;
  return Math.round((difficultyWeight * confidenceGap * 2 + urgencyScore + inProgressBoost) * 10) / 10;
}

export function getTopicRemainingHours(topic: Topic): number {
  if (topic.status === 'completed') return 0;
  return roundHours(Math.max(0, topic.estimatedHours - topic.completedHours));
}

interface InternalTopicWork {
  topic: Topic;
  subject: Subject;
  lastStudyDate: string;
  initialRemaining: number;
  remaining: number;
  sessionsScheduled: number;
}

export function generateSchedule(
  subjects: Subject[],
  topics: Topic[],
  availability: AvailabilityConfig
): ScheduleResult {
  const startDate = availability.startDate || getTodayISO();
  const subjectMap = new Map<string, Subject>(subjects.map((s) => [s.id, s]));

  const workItems: InternalTopicWork[] = [];
  for (const topic of topics) {
    const subject = subjectMap.get(topic.subjectId);
    if (!subject) continue;
    const rem = getTopicRemainingHours(topic);
    if (rem <= 0.001) continue;
    workItems.push({
      topic,
      subject,
      lastStudyDate: getLastStudyDate(subject.examDate, availability.studyOnExamDay),
      initialRemaining: rem,
      remaining: rem,
      sessionsScheduled: 0,
    });
  }

  const totalRequiredHours = roundHours(
    workItems.reduce((sum, item) => sum + item.initialRemaining, 0)
  );

  // Determine horizon end date: furthest examDate or lastStudyDate
  let horizonEnd = startDate;
  for (const s of subjects) {
    if (s.examDate > horizonEnd) horizonEnd = s.examDate;
  }
  for (const item of workItems) {
    if (item.lastStudyDate > horizonEnd) horizonEnd = item.lastStudyDate;
  }

  const allDates = listDatesBetween(startDate, horizonEnd);
  const dayCapMap = new Map<string, { capacity: number; isOverride: boolean }>();
  for (const d of allDates) {
    const { hours, isOverride } = getDayCapacity(d, availability);
    dayCapMap.set(d, { capacity: hours, isOverride });
  }

  // Helper to sum available capacity from startDate..endISO
  const getAvailableUntil = (endISO: string): number => {
    if (endISO < startDate) return 0;
    let total = 0;
    for (const d of allDates) {
      if (d > endISO) break;
      total += dayCapMap.get(d)?.capacity ?? 0;
    }
    return roundHours(total);
  };

  // Total available hours across active study window (up to latest lastStudyDate)
  let maxStudyDeadline = startDate;
  for (const item of workItems) {
    if (item.lastStudyDate > maxStudyDeadline) maxStudyDeadline = item.lastStudyDate;
  }
  const totalAvailableHours = workItems.length > 0 ? getAvailableUntil(maxStudyDeadline) : 0;

  // 1. Detect Infeasibility Flags (Per-subject & Cumulative EDF bottlenecks)
  const infeasibilityFlags: InfeasibilityFlag[] = [];

  // Per-subject feasibility check
  const sortedSubjects = [...subjects].sort((a, b) => a.examDate.localeCompare(b.examDate));
  for (const subject of sortedSubjects) {
    const subjItems = workItems.filter((w) => w.subject.id === subject.id);
    if (subjItems.length === 0) continue;
    const subjReq = roundHours(subjItems.reduce((sum, w) => sum + w.initialRemaining, 0));
    const subjLastStudy = getLastStudyDate(subject.examDate, availability.studyOnExamDay);
    const subjAvail = getAvailableUntil(subjLastStudy);

    if (subjReq > subjAvail + 0.01) {
      const deficit = roundHours(subjReq - subjAvail);
      const studyDays = Math.max(1, listDatesBetween(startDate, subjLastStudy).length);
      const extraPerDay = Math.ceil((deficit / studyDays) * 4) / 4;

      const recommendations: string[] = [];
      if (subjLastStudy < startDate) {
        recommendations.push(
          `Exam date (${subject.examDate}) has no remaining study days from ${startDate}. Enable "Study on exam day" or update the exam date.`
        );
      } else {
        recommendations.push(
          `Add +${extraPerDay.toFixed(2).replace(/\.00$/, '')}h/day over the ${studyDays} available day(s) before ${subject.examDate}.`
        );
        recommendations.push(
          `Reduce estimated scope by ${deficit}h or mark mastered subtopics as completed.`
        );
      }

      infeasibilityFlags.push({
        id: `subj-${subject.id}`,
        scope: 'subject',
        subjectId: subject.id,
        subjectName: subject.name,
        deadline: subject.examDate,
        requiredHours: subjReq,
        availableHours: subjAvail,
        deficitHours: deficit,
        severity: 'critical',
        message: `${subject.name} needs ${subjReq}h before ${subject.examDate}, but only ${subjAvail}h exist in your schedule (${deficit}h deficit).`,
        recommendations,
      });
    }
  }

  // Cumulative EDF feasibility check across overlapping deadlines
  const uniqueLastDates = Array.from(new Set(workItems.map((w) => w.lastStudyDate))).sort();
  let worstGlobalDeficit = 0;
  let worstDeadlineInfo: {
    lastStudyDate: string;
    examDates: string[];
    subjectNames: string[];
    required: number;
    available: number;
    deficit: number;
  } | null = null;

  for (const dl of uniqueLastDates) {
    const itemsUpToDl = workItems.filter((w) => w.lastStudyDate <= dl);
    const req = roundHours(itemsUpToDl.reduce((sum, w) => sum + w.initialRemaining, 0));
    const avail = getAvailableUntil(dl);
    const deficit = roundHours(req - avail);
    if (deficit > 0.01 && deficit >= worstGlobalDeficit) {
      worstGlobalDeficit = deficit;
      const involvedSubjects = Array.from(new Set(itemsUpToDl.map((w) => w.subject)));
      worstDeadlineInfo = {
        lastStudyDate: dl,
        examDates: involvedSubjects.map((s) => s.examDate).sort(),
        subjectNames: involvedSubjects.map((s) => s.name),
        required: req,
        available: avail,
        deficit,
      };
    }
  }

  if (worstDeadlineInfo) {
    const latestExam = worstDeadlineInfo.examDates[worstDeadlineInfo.examDates.length - 1];
    const studyDays = Math.max(
      1,
      listDatesBetween(startDate, worstDeadlineInfo.lastStudyDate).length
    );
    const extraPerDay = Math.ceil((worstDeadlineInfo.deficit / studyDays) * 4) / 4;

    // Suggest lowest-priority topics that could be trimmed
    const candidateTopics = workItems
      .filter((w) => w.lastStudyDate <= worstDeadlineInfo!.lastStudyDate)
      .sort(
        (a, b) =>
          computeTopicPriorityScore(a.topic, a.subject.examDate, startDate) -
          computeTopicPriorityScore(b.topic, b.subject.examDate, startDate)
      )
      .slice(0, 2)
      .map((w) => `${w.topic.title} (${w.remaining}h)`);

    const recommendations = [
      `Increase study capacity by +${extraPerDay.toFixed(2).replace(/\.00$/, '')}h/day through ${worstDeadlineInfo.lastStudyDate} (or add weekend override hours).`,
    ];
    if (candidateTopics.length > 0) {
      recommendations.push(
        `Defer or trim lower-priority topics (${candidateTopics.join(', ')}) to recover ${worstDeadlineInfo.deficit}h.`
      );
    }

    infeasibilityFlags.unshift({
      id: 'global-edf-bottleneck',
      scope: 'global',
      subjectName: worstDeadlineInfo.subjectNames.join(' + '),
      deadline: latestExam,
      requiredHours: worstDeadlineInfo.required,
      availableHours: worstDeadlineInfo.available,
      deficitHours: worstDeadlineInfo.deficit,
      severity: 'critical',
      message: `Combined workload (${worstDeadlineInfo.subjectNames.join(', ')}) requires ${worstDeadlineInfo.required}h by ${worstDeadlineInfo.lastStudyDate}, exceeding your ${worstDeadlineInfo.available}h capacity by ${worstDeadlineInfo.deficit}h.`,
      recommendations,
    });
  }

  // 2. Allocate Study Sessions Day-by-Day (EDF + Priority-Weighted + Interleaving)
  const sessions: StudySession[] = [];
  const maxBlock = Math.max(0.5, availability.maxSessionHours || 1.5);
  const scheduledPerDay = new Map<string, number>();

  for (const dateISO of allDates) {
    const dayCap = dayCapMap.get(dateISO)?.capacity ?? 0;
    if (dayCap <= 0.001) continue;

    let remainingDayCap = dayCap;
    let cursorTime = availability.preferredStartTime || '18:00';
    const usedTopicsToday = new Set<string>();
    let guard = 0;

    while (remainingDayCap >= 0.25 && guard < 24) {
      guard += 1;
      const eligible = workItems.filter(
        (w) => w.remaining > 0.01 && w.lastStudyDate >= dateISO
      );
      if (eligible.length === 0) break;

      // Check EDF urgency: find earliest deadline that must be protected
      eligible.sort((a, b) => a.lastStudyDate.localeCompare(b.lastStudyDate));
      const earliestDeadline = eligible[0].lastStudyDate;

      // Calculate remaining capacity up to each deadline (including today's remaining cap)
      const deadlineSlacks = new Map<string, number>();
      const futureDates = allDates.filter((d) => d >= dateISO);
      const uniqueEligibleDeadlines = Array.from(new Set(eligible.map((e) => e.lastStudyDate))).sort();

      for (const dl of uniqueEligibleDeadlines) {
        let capUpToDl = remainingDayCap;
        for (const fd of futureDates) {
          if (fd === dateISO) continue;
          if (fd > dl) break;
          capUpToDl += dayCapMap.get(fd)?.capacity ?? 0;
        }
        const reqUpToDl = eligible
          .filter((e) => e.lastStudyDate <= dl)
          .reduce((sum, e) => sum + e.remaining, 0);
        deadlineSlacks.set(dl, capUpToDl - reqUpToDl);
      }

      // If any deadline has tight slack (<= 4h), restrict candidate pool to deadlines up to the tightest one
      let poolDeadlineCutoff = addDaysISO(earliestDeadline, 5);
      for (const dl of uniqueEligibleDeadlines) {
        const slack = deadlineSlacks.get(dl) ?? 999;
        if (slack <= 4) {
          poolDeadlineCutoff = dl;
          break;
        }
      }

      let candidates = eligible.filter((e) => e.lastStudyDate <= poolDeadlineCutoff);
      if (candidates.length === 0) {
        candidates = eligible.filter((e) => e.lastStudyDate === earliestDeadline);
      }

      // Prefer interleaving: if there is a candidate not yet studied today, prefer it
      const freshToday = candidates.filter((c) => !usedTopicsToday.has(c.topic.id));
      const rankedPool = freshToday.length > 0 ? freshToday : candidates;

      rankedPool.sort((a, b) => {
        // Primary EDF protection if earliest deadline has tight slack
        const aIsEarliest = a.lastStudyDate === earliestDeadline;
        const bIsEarliest = b.lastStudyDate === earliestDeadline;
        const earliestSlack = deadlineSlacks.get(earliestDeadline) ?? 999;
        if (earliestSlack <= 4 && aIsEarliest !== bIsEarliest) {
          return aIsEarliest ? -1 : 1;
        }
        const scoreA = computeTopicPriorityScore(a.topic, a.subject.examDate, dateISO);
        const scoreB = computeTopicPriorityScore(b.topic, b.subject.examDate, dateISO);
        if (Math.abs(scoreB - scoreA) > 0.05) return scoreB - scoreA;
        return a.lastStudyDate.localeCompare(b.lastStudyDate);
      });

      const chosen = rankedPool[0];
      if (!chosen) break;

      const blockDuration = roundHours(
        Math.min(maxBlock, remainingDayCap, chosen.remaining)
      );
      if (blockDuration < 0.25) break;

      const daysLeft = Math.max(0, diffDaysISO(dateISO, chosen.subject.examDate));
      const priorityScore = computeTopicPriorityScore(
        chosen.topic,
        chosen.subject.examDate,
        dateISO
      );
      const isRevision =
        chosen.topic.completedHours > 0 ||
        (chosen.initialRemaining > maxBlock && chosen.remaining - blockDuration <= 0.01) ||
        daysLeft <= 2;

      const endTime = addHoursToTime(cursorTime, blockDuration);
      const reasonParts = [
        `Difficulty ${chosen.topic.difficulty}/5`,
        `Confidence ${chosen.topic.confidence}/5`,
        daysLeft === 0
          ? 'Exam today'
          : daysLeft === 1
            ? 'Exam tomorrow'
            : `Exam in ${daysLeft}d`,
      ];

      sessions.push({
        id: `sess-${dateISO}-${sessions.length + 1}-${chosen.topic.id}`,
        date: dateISO,
        startTime: cursorTime,
        endTime,
        durationHours: blockDuration,
        subjectId: chosen.subject.id,
        topicId: chosen.topic.id,
        sessionType: isRevision ? 'revision' : 'study',
        priorityScore,
        reason: reasonParts.join(' • '),
      });

      chosen.remaining = roundHours(Math.max(0, chosen.remaining - blockDuration));
      chosen.sessionsScheduled += 1;
      remainingDayCap = roundHours(Math.max(0, remainingDayCap - blockDuration));
      usedTopicsToday.add(chosen.topic.id);
      scheduledPerDay.set(
        dateISO,
        roundHours((scheduledPerDay.get(dateISO) ?? 0) + blockDuration)
      );

      // Add a realistic 15-minute break before the next session on the same day
      cursorTime = addHoursToTime(endTime, 0.25);
    }
  }

  // 3. Collect Unscheduled Overflow Topics
  const unscheduledTopics: UnscheduledTopicInfo[] = workItems
    .filter((w) => w.remaining > 0.01)
    .map((w) => ({
      topicId: w.topic.id,
      subjectId: w.subject.id,
      title: w.topic.title,
      unscheduledHours: w.remaining,
      examDate: w.subject.examDate,
    }));

  // 4. Build Day Summaries
  const examsByDate = new Map<string, Subject[]>();
  for (const s of subjects) {
    const list = examsByDate.get(s.examDate) ?? [];
    list.push(s);
    examsByDate.set(s.examDate, list);
  }

  const daySummaries: DayCapacitySummary[] = allDates.map((d) => ({
    date: d,
    capacityHours: dayCapMap.get(d)?.capacity ?? 0,
    scheduledHours: scheduledPerDay.get(d) ?? 0,
    isOverride: dayCapMap.get(d)?.isOverride ?? false,
    examsOnDate: examsByDate.get(d) ?? [],
  }));

  const totalScheduledHours = roundHours(
    sessions.reduce((sum, s) => sum + s.durationHours, 0)
  );
  const utilizationPercent =
    totalAvailableHours > 0
      ? Math.min(100, Math.round((totalScheduledHours / totalAvailableHours) * 100))
      : 0;

  return {
    sessions,
    unscheduledTopics,
    daySummaries,
    infeasibilityFlags,
    isFeasible: infeasibilityFlags.length === 0 && unscheduledTopics.length === 0,
    totalRequiredHours,
    totalAvailableHours,
    totalScheduledHours,
    utilizationPercent,
    generatedAt: new Date().toISOString(),
  };
}
