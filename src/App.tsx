import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calendar,
  Clock,
  Cloud,
  Command,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Orbit,
  RefreshCw,
  Timer,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AvailabilityConfig,
  PlannerState,
  QuizAttempt,
  RecalculationDelta,
  ScheduleResult,
  StudySession,
  Subject,
  Topic,
  TopicStatus,
} from './types/planner';
import { generateSchedule } from './engine/scheduler';
import { SAMPLE_PRESETS, SamplePreset } from './data/samplePresets';
import {
  fetchUserPlannerState,
  getFirebaseClients,
  loadLocalState,
  saveLocalState,
  saveUserPlannerState,
  subscribeAuth,
  subscribeUserPlannerState,
} from './services/firebaseService';
import { downloadICSFile } from './utils/calendarExport';
import { roundHours } from './utils/dateUtils';
import { CosmicBackdrop } from './components/CosmicBackdrop';
import { CommandPalette, WorkspaceTab } from './components/CommandPalette';
import { WhatIfAdvisorDrawer } from './components/WhatIfAdvisorDrawer';
import { FocusDrawer } from './components/FocusDrawer';
import { OverviewCards } from './components/OverviewCards';
import { SyllabusManager } from './components/SyllabusManager';
import { AvailabilityPanel } from './components/AvailabilityPanel';
import { ScheduleView } from './components/ScheduleView';
import { CloudSettingsModal } from './components/CloudSettingsModal';
import { DocumentStudio } from './components/DocumentStudio';
import { QuizPrioritizer } from './components/QuizPrioritizer';

function getInitialState(): PlannerState {
  const saved = loadLocalState();
  if (saved && Array.isArray(saved.subjects) && Array.isArray(saved.topics)) {
    return {
      autoRecalculate: true,
      remindersEnabled: false,
      totalFocusMinutes: 0,
      quizHistory: [],
      documents: [],
      ...saved,
    };
  }
  return {
    ...SAMPLE_PRESETS[0].buildState(),
    autoRecalculate: true,
    remindersEnabled: false,
    totalFocusMinutes: 0,
    quizHistory: [],
    documents: [],
  };
}

export function App() {
  const [state, setState] = useState<PlannerState>(getInitialState);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [showPresetsModal, setShowPresetsModal] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showAdvisorDrawer, setShowAdvisorDrawer] = useState(false);
  const [showFocusDrawer, setShowFocusDrawer] = useState(false);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusClockText, setFocusClockText] = useState('25:00');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [lastDelta, setLastDelta] = useState<RecalculationDelta | null>(null);

  // Firebase Auth & Firestore Sync State
  const [user, setUser] = useState<User | null>(null);
  const [fbReady, setFbReady] = useState(() => getFirebaseClients().configured);
  const skipNextRemotePush = useRef(false);

  const autoRecalculate = state.autoRecalculate !== false;

  const [frozenSchedule, setFrozenSchedule] = useState<ScheduleResult>(() =>
    generateSchedule(state.subjects, state.topics, state.availability)
  );

  const liveSchedule = useMemo(
    () => generateSchedule(state.subjects, state.topics, state.availability),
    [state.subjects, state.topics, state.availability]
  );

  const schedule = autoRecalculate ? liveSchedule : frozenSchedule;

  useEffect(() => {
    if (autoRecalculate) {
      setFrozenSchedule(liveSchedule);
    }
  }, [autoRecalculate, liveSchedule]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShowPresetsModal(false);
        setShowCloudModal(false);
        setShowAdvisorDrawer(false);
        setShowFocusDrawer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Persist locally on every state update
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeAuth((nextUser) => {
      setUser(nextUser);
    });
    return unsub;
  }, [fbReady]);

  // Load & subscribe to Firestore when signed in
  useEffect(() => {
    if (!user) return;
    let active = true;

    fetchUserPlannerState(user.uid)
      .then((remote) => {
        if (!active) return;
        if (remote && Array.isArray(remote.subjects)) {
          skipNextRemotePush.current = true;
          setState(remote);
        } else {
          saveUserPlannerState(user.uid, state).catch(() => {});
        }
      })
      .catch(() => {});

    const unsubSnap = subscribeUserPlannerState(
      user.uid,
      (remote) => {
        skipNextRemotePush.current = true;
        setState(remote);
      },
      () => {}
    );

    return () => {
      active = false;
      unsubSnap();
    };
  }, [user]);

  // Debounced Firestore sync on local edits
  useEffect(() => {
    if (!user) return;
    if (skipNextRemotePush.current) {
      skipNextRemotePush.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveUserPlannerState(user.uid, state).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [state, user]);

  const applyStateChange = useCallback(
    (updater: (prev: PlannerState) => PlannerState, reason?: string) => {
      const prevScheduled = schedule.totalScheduledHours;
      const prevDeficit = schedule.infeasibilityFlags[0]?.deficitHours ?? 0;

      setState((prev) => {
        const next = updater(prev);
        const nextSched = generateSchedule(next.subjects, next.topics, next.availability);
        const newDeficit = nextSched.infeasibilityFlags[0]?.deficitHours ?? 0;

        if (next.autoRecalculate !== false) {
          setLastDelta({
            previousScheduledHours: prevScheduled,
            newScheduledHours: nextSched.totalScheduledHours,
            previousDeficitHours: prevDeficit,
            newDeficitHours: newDeficit,
            sessionsCount: nextSched.sessions.length,
            timestamp: new Date().toISOString(),
          });
        }

        return {
          ...next,
          lastRecalculatedAt: new Date().toISOString(),
        };
      });

      if (reason) {
        setToastMsg(reason);
      }
    },
    [schedule.totalScheduledHours, schedule.infeasibilityFlags]
  );

  const handleManualRecalculate = () => {
    setFrozenSchedule(liveSchedule);
    setLastDelta({
      previousScheduledHours: schedule.totalScheduledHours,
      newScheduledHours: liveSchedule.totalScheduledHours,
      previousDeficitHours: schedule.infeasibilityFlags[0]?.deficitHours ?? 0,
      newDeficitHours: liveSchedule.infeasibilityFlags[0]?.deficitHours ?? 0,
      sessionsCount: liveSchedule.sessions.length,
      timestamp: new Date().toISOString(),
    });
    setToastMsg('Schedule recalculated from current progress, quiz scores, and availability.');
  };

  const handleQuickBoostCapacity = (extraPerDay: number) => {
    applyStateChange((prev) => {
      const wh = prev.availability.weeklyHours;
      return {
        ...prev,
        availability: {
          ...prev.availability,
          weeklyHours: {
            sun: Math.min(16, wh.sun + extraPerDay),
            mon: Math.min(16, wh.mon + extraPerDay),
            tue: Math.min(16, wh.tue + extraPerDay),
            wed: Math.min(16, wh.wed + extraPerDay),
            thu: Math.min(16, wh.thu + extraPerDay),
            fri: Math.min(16, wh.fri + extraPerDay),
            sat: Math.min(16, wh.sat + extraPerDay),
          },
        },
      };
    }, `Added +${extraPerDay}h/day to your weekly availability and recalculated.`);
  };

  const handleCompleteSession = (session: StudySession) => {
    applyStateChange((prev) => {
      const nextTopics = prev.topics.map((t) => {
        if (t.id !== session.topicId) return t;
        const nextDone = roundHours(
          Math.min(t.estimatedHours, t.completedHours + session.durationHours)
        );
        const nextStatus: TopicStatus =
          nextDone >= t.estimatedHours ? 'completed' : 'in_progress';
        return {
          ...t,
          completedHours: nextDone,
          status: nextStatus,
        };
      });
      return { ...prev, topics: nextTopics };
    }, `Logged ${session.durationHours}h study block and recalculated remaining schedule.`);
  };

  const handleQuickLogTopic = (topic: Topic) => {
    applyStateChange((prev) => ({
      ...prev,
      topics: prev.topics.map((t) => {
        if (t.id !== topic.id) return t;
        const nextDone = roundHours(Math.min(t.estimatedHours, t.completedHours + 0.5));
        return {
          ...t,
          completedHours: nextDone,
          status: nextDone >= t.estimatedHours ? 'completed' : 'in_progress',
        };
      }),
    }), `Logged +0.5h on "${topic.title}" and recalculated schedule.`);
  };

  const handleApplyQuizResult = (attempt: QuizAttempt) => {
    applyStateChange((prev) => ({
      ...prev,
      topics: prev.topics.map((t) =>
        t.id === attempt.topicId ? { ...t, confidence: attempt.newConfidence } : t
      ),
      quizHistory: [attempt, ...(prev.quizHistory ?? [])],
    }), `Quiz scored ${attempt.scorePercent}% on "${attempt.topicTitle}" — Confidence updated (${attempt.previousConfidence}/5 → ${attempt.newConfidence}/5).`);
  };

  const handleLogFocusMinutes = useCallback(
    (topicId: string, minutes: number) => {
      const addedHours = roundHours(minutes / 60);
      applyStateChange((prev) => ({
        ...prev,
        totalFocusMinutes: (prev.totalFocusMinutes ?? 0) + minutes,
        topics: prev.topics.map((t) => {
          if (t.id !== topicId) return t;
          const nextDone = roundHours(
            Math.min(t.estimatedHours, t.completedHours + addedHours)
          );
          return {
            ...t,
            completedHours: nextDone,
            status: nextDone >= t.estimatedHours ? 'completed' : 'in_progress',
          };
        }),
      }), `Focus timer logged +${minutes}m (${addedHours}h) and updated schedule.`);
    },
    [applyStateChange]
  );

  const handleFocusRunningState = useCallback((running: boolean, text: string) => {
    setFocusRunning(running);
    setFocusClockText(text);
  }, []);

  const loadPreset = (preset: SamplePreset) => {
    const built = preset.buildState();
    applyStateChange(
      (prev) => ({
        ...prev,
        ...built,
        autoRecalculate: true,
      }),
      `Loaded sample syllabus: "${preset.name}".`
    );
    setShowPresetsModal(false);
  };

  const navItems: {
    id: WorkspaceTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={14} /> },
    {
      id: 'schedule',
      label: 'Timeline',
      icon: <Calendar size={14} />,
      count: schedule.sessions.length,
    },
    {
      id: 'syllabus',
      label: 'Syllabus',
      icon: <BookOpen size={14} />,
      count: state.topics.length,
    },
    { id: 'quiz', label: 'Quiz', icon: <Brain size={14} /> },
    {
      id: 'documents',
      label: 'Briefs',
      icon: <FileText size={14} />,
      count: state.documents?.length ?? 0,
    },
    { id: 'availability', label: 'Capacity', icon: <Clock size={14} /> },
  ];

  return (
    <div className="app-shell">
      <CosmicBackdrop />

      {/* Minimal Cosmic Topbar */}
      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => setActiveTab('overview')}
          title="Return to Mission Control"
        >
          <div className="brand-orbit">
            <Orbit size={18} />
          </div>
          <div>
            <div className="brand-title">
              <span>CHRONOS</span>
              <span
                className={`live-dot ${schedule.isFeasible ? '' : 'is-danger'}`}
                title={schedule.isFeasible ? 'Schedule Feasible' : 'Deficit Detected'}
              />
            </div>
            <div className="brand-subtitle">
              {state.activePresetName ? state.activePresetName : 'DEEP-SPACE EXAM PLANNER'}
            </div>
          </div>
        </button>

        {/* Focused Route / View Rail */}
        <nav className="top-nav-rail" aria-label="Workspace Sections">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-pill ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.count !== undefined && <span className="nav-count">{item.count}</span>}
            </button>
          ))}
        </nav>

        {/* Smart Controls & Drawers */}
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowCommandPalette(true)}
            title="Open Command Palette (Ctrl+K)"
          >
            <Command size={13} />
            <span>Search</span>
            <span className="kbd-chip">Ctrl+K</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${focusRunning ? 'btn-primary' : ''}`}
            onClick={() => setShowFocusDrawer(true)}
            title="Open Focus Timer"
          >
            <Timer size={13} />
            <span>{focusRunning ? focusClockText : 'Focus'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowPresetsModal(true)}
            title="Load Sample Syllabi"
          >
            <FolderOpen size={13} />
            <span>Presets</span>
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowCloudModal(true)}
            title="Cloud Sync & Gemini AI Settings"
            aria-label="Cloud Sync & Gemini AI Settings"
          >
            <Cloud size={13} style={{ color: user ? 'var(--success)' : 'var(--accent-cyan)' }} />
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleManualRecalculate}
            title="Recalculate Schedule Now"
            aria-label="Recalculate schedule"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      </header>

      {/* Focused Single-Purpose Workspace */}
      <main className="main-container">
        {toastMsg && (
          <div className="toast-bar" role="status">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
              }}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div key={activeTab} className="tab-panel-enter">
          {activeTab === 'overview' && (
            <OverviewCards
              subjects={state.subjects}
              topics={state.topics}
              schedule={schedule}
              onGoToAvailability={() => setActiveTab('availability')}
              onGoToSchedule={() => setActiveTab('schedule')}
              onGoToSyllabus={() => setActiveTab('syllabus')}
              onGoToQuiz={() => setActiveTab('quiz')}
              onOpenAdvisor={() => setShowAdvisorDrawer(true)}
              onOpenFocus={() => setShowFocusDrawer(true)}
              onQuickBoostCapacity={handleQuickBoostCapacity}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              schedule={schedule}
              subjects={state.subjects}
              topics={state.topics}
              lastDelta={lastDelta}
              onRecalculate={handleManualRecalculate}
              onCompleteSession={handleCompleteSession}
            />
          )}

          {activeTab === 'syllabus' && (
            <SyllabusManager
              subjects={state.subjects}
              topics={state.topics}
              onAddSubject={(subj: Subject) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    activePresetName: undefined,
                    subjects: [...prev.subjects, subj],
                  }),
                  `Added subject "${subj.name}".`
                )
              }
              onUpdateSubject={(subj: Subject) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    subjects: prev.subjects.map((s) => (s.id === subj.id ? subj : s)),
                  }),
                  `Updated exam schedule for ${subj.name} and recalculated.`
                )
              }
              onDeleteSubject={(subjectId: string) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    subjects: prev.subjects.filter((s) => s.id !== subjectId),
                    topics: prev.topics.filter((t) => t.subjectId !== subjectId),
                  }),
                  'Removed subject and recalculated schedule.'
                )
              }
              onAddTopic={(topic: Topic) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    activePresetName: undefined,
                    topics: [...prev.topics, topic],
                  }),
                  `Added topic "${topic.title}" and updated schedule.`
                )
              }
              onAddManyTopics={(newTopics: Topic[]) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    activePresetName: undefined,
                    topics: [...prev.topics, ...newTopics],
                  }),
                  `Imported ${newTopics.length} topics and recalculated schedule.`
                )
              }
              onUpdateTopic={(topic: Topic) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    topics: prev.topics.map((t) => (t.id === topic.id ? topic : t)),
                  }),
                  `Updated "${topic.title}" (${topic.completedHours}/${topic.estimatedHours}h) and recalculated.`
                )
              }
              onDeleteTopic={(topicId: string) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    topics: prev.topics.filter((t) => t.id !== topicId),
                  }),
                  'Removed topic and recalculated schedule.'
                )
              }
            />
          )}

          {activeTab === 'quiz' && (
            <QuizPrioritizer
              subjects={state.subjects}
              topics={state.topics}
              quizHistory={state.quizHistory ?? []}
              onApplyQuizResult={handleApplyQuizResult}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentStudio
              documents={state.documents ?? []}
              subjects={state.subjects}
              onAddDocument={(doc) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    documents: [doc, ...(prev.documents ?? [])],
                  }),
                  `Summarized "${doc.fileName}" (${doc.keyPoints.length} key takeaways).`
                )
              }
              onDeleteDocument={(docId) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    documents: (prev.documents ?? []).filter((d) => d.id !== docId),
                  }),
                  'Removed document summary.'
                )
              }
              onPushTopicsToSyllabus={(newTopics) =>
                applyStateChange(
                  (prev) => ({
                    ...prev,
                    topics: [...prev.topics, ...newTopics],
                  }),
                  `Added ${newTopics.length} extracted topics to your syllabus and recalculated schedule.`
                )
              }
            />
          )}

          {activeTab === 'availability' && (
            <AvailabilityPanel
              availability={state.availability}
              onChange={(nextAvail: AvailabilityConfig) =>
                applyStateChange(
                  (prev) => ({ ...prev, availability: nextAvail }),
                  'Updated study availability and recalculated schedule.'
                )
              }
            />
          )}
        </div>
      </main>

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        subjects={state.subjects}
        topics={state.topics}
        onNavigate={(tab) => setActiveTab(tab)}
        onRecalculate={handleManualRecalculate}
        onExportICS={() => downloadICSFile(schedule.sessions, state.subjects, state.topics)}
        onOpenAdvisor={() => setShowAdvisorDrawer(true)}
        onOpenFocus={() => setShowFocusDrawer(true)}
        onOpenCloud={() => setShowCloudModal(true)}
        onLoadPreset={loadPreset}
        onLogTopicQuick={handleQuickLogTopic}
      />

      {/* Smart What-If Feasibility Advisor Drawer */}
      <WhatIfAdvisorDrawer
        open={showAdvisorDrawer}
        onClose={() => setShowAdvisorDrawer(false)}
        subjects={state.subjects}
        topics={state.topics}
        availability={state.availability}
        currentSchedule={schedule}
        onApplyAvailability={(nextAvail, summary) =>
          applyStateChange((prev) => ({ ...prev, availability: nextAvail }), summary)
        }
      />

      {/* Compact Orbital Focus Timer Drawer */}
      <FocusDrawer
        open={showFocusDrawer}
        onClose={() => setShowFocusDrawer(false)}
        topics={state.topics}
        subjects={state.subjects}
        nextSession={schedule.sessions[0]}
        remindersEnabled={Boolean(state.remindersEnabled)}
        totalFocusMinutes={state.totalFocusMinutes ?? 0}
        onToggleReminders={() =>
          applyStateChange(
            (prev) => ({ ...prev, remindersEnabled: !prev.remindersEnabled }),
            state.remindersEnabled
              ? 'Study reminders paused.'
              : 'Study reminders enabled for focus sessions.'
          )
        }
        onLogFocusMinutes={handleLogFocusMinutes}
        onRunningStateChange={handleFocusRunningState}
      />

      {/* Sample Presets Modal */}
      {showPresetsModal && (
        <div className="modal-backdrop" onClick={() => setShowPresetsModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Sample Syllabi & Exam Schedules</h3>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setShowPresetsModal(false)}
              >
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Load a ready-made dataset to test balanced revision scheduling or infeasible workload detection.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {SAMPLE_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="preset-card"
                  onClick={() => loadPreset(preset)}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <strong>{preset.name}</strong>
                      <span
                        className={`badge ${
                          preset.id === 'eng-crunch' ? 'badge-danger' : 'badge-success'
                        }`}
                      >
                        {preset.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {preset.description}
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm btn-primary">
                    Load
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Firebase & Gemini Settings Modal */}
      {showCloudModal && (
        <CloudSettingsModal
          user={user}
          firebaseConfigured={fbReady}
          onClose={() => setShowCloudModal(false)}
          onConfigSaved={() => {
            setFbReady(getFirebaseClients().configured);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
}

export default App;
