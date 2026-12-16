export type DayOfWeekKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export type TopicStatus = 'pending' | 'in_progress' | 'completed';

export interface Subject {
  id: string;
  name: string;
  code: string;
  examDate: string; // YYYY-MM-DD
  color: string;
}

export interface Topic {
  id: string;
  subjectId: string;
  title: string;
  estimatedHours: number;
  completedHours: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  confidence: 1 | 2 | 3 | 4 | 5;
  status: TopicStatus;
  notes?: string;
}

export interface AvailabilityConfig {
  startDate: string; // YYYY-MM-DD
  weeklyHours: Record<DayOfWeekKey, number>;
  preferredStartTime: string; // HH:MM (24h)
  maxSessionHours: number;
  studyOnExamDay: boolean;
  dateOverrides: Record<string, number>;
}

export interface StudySession {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationHours: number;
  subjectId: string;
  topicId: string;
  sessionType: 'study' | 'revision';
  priorityScore: number;
  reason: string;
}

export interface DayCapacitySummary {
  date: string;
  capacityHours: number;
  scheduledHours: number;
  isOverride: boolean;
  examsOnDate: Subject[];
}

export interface UnscheduledTopicInfo {
  topicId: string;
  subjectId: string;
  title: string;
  unscheduledHours: number;
  examDate: string;
}

export interface InfeasibilityFlag {
  id: string;
  scope: 'global' | 'subject';
  subjectId?: string;
  subjectName: string;
  deadline: string;
  requiredHours: number;
  availableHours: number;
  deficitHours: number;
  severity: 'warning' | 'critical';
  message: string;
  recommendations: string[];
}

export interface ScheduleResult {
  sessions: StudySession[];
  unscheduledTopics: UnscheduledTopicInfo[];
  daySummaries: DayCapacitySummary[];
  infeasibilityFlags: InfeasibilityFlag[];
  isFeasible: boolean;
  totalRequiredHours: number;
  totalAvailableHours: number;
  totalScheduledHours: number;
  utilizationPercent: number;
  generatedAt: string;
}

export interface SuggestedStudyTopic {
  title: string;
  estimatedHours: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export interface DocumentSummary {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  wordCount: number;
  pageCount?: number;
  readingMinutes: number;
  tldr: string;
  keyPoints: string[];
  examFocus: string[];
  suggestedTopics: SuggestedStudyTopic[];
  source: 'gemini' | 'local-extractive';
  subjectId?: string;
  createdAt: string;
  rawExcerpt: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  topicId: string;
  subjectId: string;
  topicTitle: string;
  scorePercent: number;
  previousConfidence: 1 | 2 | 3 | 4 | 5;
  newConfidence: 1 | 2 | 3 | 4 | 5;
  source: 'gemini' | 'local-bank';
  takenAt: string;
}

export interface PlannerState {
  subjects: Subject[];
  topics: Topic[];
  availability: AvailabilityConfig;
  documents?: DocumentSummary[];
  quizHistory?: QuizAttempt[];
  autoRecalculate?: boolean;
  remindersEnabled?: boolean;
  totalFocusMinutes?: number;
  activePresetName?: string;
  lastRecalculatedAt?: string;
}

export interface RecalculationDelta {
  previousScheduledHours: number;
  newScheduledHours: number;
  previousDeficitHours: number;
  newDeficitHours: number;
  sessionsCount: number;
  timestamp: string;
}
