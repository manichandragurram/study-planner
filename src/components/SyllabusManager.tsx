import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Subject, Topic, TopicStatus } from '../types/planner';
import { formatDisplayDate, getTodayISO, roundHours } from '../utils/dateUtils';
import { parseSyllabusText, toTopicObjects } from '../services/geminiService';

const COLOR_PALETTE = [
  '#38bdf8',
  '#818cf8',
  '#a78bfa',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#94a3b8',
  '#f1f5f9',
];

interface SyllabusManagerProps {
  subjects: Subject[];
  topics: Topic[];
  onAddSubject: (subject: Subject) => void;
  onUpdateSubject: (subject: Subject) => void;
  onDeleteSubject: (subjectId: string) => void;
  onAddTopic: (topic: Topic) => void;
  onAddManyTopics: (newTopics: Topic[]) => void;
  onUpdateTopic: (topic: Topic) => void;
  onDeleteTopic: (topicId: string) => void;
}

export const SyllabusManager: React.FC<SyllabusManagerProps> = ({
  subjects,
  topics,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  onAddTopic,
  onAddManyTopics,
  onUpdateTopic,
  onDeleteTopic,
}) => {
  // Progressive-disclosure drawers / modals
  const [activeModal, setActiveModal] = useState<'none' | 'subject' | 'topic' | 'import'>('none');

  // Dynamic filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus | 'high_risk'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  // Add Subject state
  const [subjName, setSubjName] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [subjExamDate, setSubjExamDate] = useState(getTodayISO());
  const [subjColor, setSubjColor] = useState(COLOR_PALETTE[0]);

  // Edit Subject inline
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editExamDate, setEditExamDate] = useState('');

  // Add Topic state
  const [topicSubjectId, setTopicSubjectId] = useState(subjects[0]?.id ?? '');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicHours, setTopicHours] = useState('3');
  const [topicDifficulty, setTopicDifficulty] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [topicConfidence, setTopicConfidence] = useState<1 | 2 | 3 | 4 | 5>(3);

  // Import state
  const [importSubjectId, setImportSubjectId] = useState(subjects[0]?.id ?? '');
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const activeSubjectId = subjects.some((s) => s.id === topicSubjectId)
    ? topicSubjectId
    : subjects[0]?.id ?? '';

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjName.trim() || !subjExamDate) return;
    const newSubj: Subject = {
      id: `subj-${Date.now()}`,
      name: subjName.trim(),
      code: subjCode.trim().toUpperCase() || 'SUBJ',
      examDate: subjExamDate,
      color: subjColor,
    };
    onAddSubject(newSubj);
    setTopicSubjectId(newSubj.id);
    setImportSubjectId(newSubj.id);
    setSubjName('');
    setSubjCode('');
    setSubjColor(COLOR_PALETTE[(subjects.length + 1) % COLOR_PALETTE.length]);
    setActiveModal('none');
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubjectId || !topicTitle.trim()) return;
    const est = Math.max(0.5, Math.min(40, parseFloat(topicHours) || 2));
    const newTopic: Topic = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: activeSubjectId,
      title: topicTitle.trim(),
      estimatedHours: est,
      completedHours: 0,
      difficulty: topicDifficulty,
      confidence: topicConfidence,
      status: 'pending',
    };
    onAddTopic(newTopic);
    setTopicTitle('');
    setActiveModal('none');
  };

  const logHours = (topic: Topic, delta: number) => {
    const nextDone = roundHours(
      Math.max(0, Math.min(topic.estimatedHours, topic.completedHours + delta))
    );
    const nextStatus: TopicStatus =
      nextDone >= topic.estimatedHours
        ? 'completed'
        : nextDone > 0
          ? 'in_progress'
          : 'pending';
    onUpdateTopic({
      ...topic,
      completedHours: nextDone,
      status: nextStatus,
    });
  };

  const toggleCompleted = (topic: Topic) => {
    if (topic.status === 'completed') {
      onUpdateTopic({
        ...topic,
        completedHours: 0,
        status: 'pending',
      });
    } else {
      onUpdateTopic({
        ...topic,
        completedHours: topic.estimatedHours,
        status: 'completed',
      });
    }
  };

  const handleImportSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSubjId = importSubjectId || subjects[0]?.id;
    const targetSubj = subjects.find((s) => s.id === targetSubjId);
    if (!targetSubj || !importText.trim()) return;

    setImporting(true);
    setImportStatus(null);
    try {
      const result = await parseSyllabusText(importText, targetSubj.name);
      if (result.topics.length === 0) {
        setImportStatus('No topics detected. Try one topic per line.');
      } else {
        const objs = toTopicObjects(result.topics, targetSubj.id);
        onAddManyTopics(objs);
        setImportStatus(
          `Imported ${objs.length} topics into ${targetSubj.name} via ${
            result.source === 'gemini' ? 'Gemini AI' : 'Smart Parser'
          }.`
        );
        setImportText('');
      }
    } finally {
      setImporting(false);
    }
  };

  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.examDate.localeCompare(b.examDate)),
    [subjects]
  );

  const visibleSubjects = useMemo(() => {
    if (subjectFilter === 'all') return sortedSubjects;
    return sortedSubjects.filter((s) => s.id === subjectFilter);
  }, [sortedSubjects, subjectFilter]);

  const filterTopic = (t: Topic) => {
    if (statusFilter === 'high_risk') {
      if (t.status === 'completed' || t.difficulty < 4 || t.confidence > 2) return false;
    } else if (statusFilter !== 'all' && t.status !== statusFilter) {
      return false;
    }

    const q = searchQuery.trim().toLowerCase();
    if (q && !t.title.toLowerCase().includes(q) && !(t.notes?.toLowerCase().includes(q))) {
      return false;
    }
    return true;
  };

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Clean Header + Progressive Action Buttons */}
      <div className="view-header">
        <div>
          <span className="view-kicker">// CURRICULUM REGISTRY</span>
          <h1 className="view-title">Syllabus & Topic Mastery</h1>
          <p className="view-subtitle">
            Manage exam deadlines, track progress hours, and surface high-risk topics.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setActiveModal('subject')}
          >
            <Plus size={14} /> Add Subject
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={subjects.length === 0}
            onClick={() => {
              setImportSubjectId(activeSubjectId);
              setImportStatus(null);
              setActiveModal('import');
            }}
          >
            <Sparkles size={14} style={{ color: 'var(--accent-cyan)' }} /> Smart Import
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={subjects.length === 0}
            onClick={() => setActiveModal('topic')}
          >
            <Plus size={14} /> Add Topic
          </button>
        </div>
      </div>

      {/* Dynamic Filter & Search Toolbar */}
      {subjects.length > 0 && (
        <div className="card" style={{ padding: '14px 16px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-subtle)',
                }}
              />
              <input
                className="input"
                style={{ paddingLeft: '34px' }}
                placeholder="Filter topics by title or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search syllabus topics"
              />
            </div>

            <select
              className="select"
              style={{ width: 'auto', minWidth: '170px' }}
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter by subject"
            >
              <option value="all">All Subjects ({subjects.length})</option>
              {sortedSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>

            <div className="segmented-mini" role="group" aria-label="Status filter">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'in_progress', label: 'Active' },
                  { id: 'high_risk', label: 'High Risk' },
                  { id: 'completed', label: 'Done' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`seg-btn ${statusFilter === f.id ? 'active' : ''}`}
                  onClick={() => setStatusFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subjects & Topics List */}
      {subjects.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 20px' }}>
          <BookOpen size={34} style={{ color: 'var(--accent-indigo)', marginBottom: '10px' }} />
          <h3>No subjects added yet</h3>
          <p style={{ color: 'var(--text-muted)', marginTop: '6px' }}>
            Create a subject to start building your adaptive revision schedule.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: '14px' }}
            onClick={() => setActiveModal('subject')}
          >
            <Plus size={15} /> Add First Subject
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {visibleSubjects.map((subj) => {
            const subjTopics = topics.filter((t) => t.subjectId === subj.id && filterTopic(t));
            const isEditingDate = editingSubjectId === subj.id;

            return (
              <div key={subj.id} className="subject-block">
                <div className="subject-block-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span
                      className="color-dot"
                      style={{ background: subj.color, color: subj.color }}
                    />
                    <h3 style={{ fontSize: '1.02rem' }}>{subj.name}</h3>
                    <span className="badge badge-neutral">{subj.code}</span>
                    {isEditingDate ? (
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        <input
                          type="date"
                          className="input"
                          style={{ width: 'auto', padding: '4px 8px' }}
                          value={editExamDate}
                          onChange={(e) => setEditExamDate(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            if (editExamDate) {
                              onUpdateSubject({ ...subj, examDate: editExamDate });
                            }
                            setEditingSubjectId(null);
                          }}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setEditingSubjectId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="badge badge-indigo">
                        Exam: {formatDisplayDate(subj.examDate)}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubjectId(subj.id);
                            setEditExamDate(subj.examDate);
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            padding: 0,
                            color: 'inherit',
                            display: 'inline-flex',
                          }}
                          title="Edit exam date"
                        >
                          <Edit3 size={12} />
                        </button>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setTopicSubjectId(subj.id);
                        setActiveModal('topic');
                      }}
                    >
                      <Plus size={13} /> Topic
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-ghost"
                      onClick={() => onDeleteSubject(subj.id)}
                      aria-label={`Remove ${subj.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {subjTopics.length === 0 ? (
                  <div style={{ padding: '16px 18px', color: 'var(--text-subtle)', fontSize: '0.86rem' }}>
                    No matching topics under {subj.name}.
                  </div>
                ) : (
                  <div>
                    {subjTopics.map((topic) => {
                      const pct =
                        topic.estimatedHours > 0
                          ? Math.min(
                              100,
                              Math.round((topic.completedHours / topic.estimatedHours) * 100)
                            )
                          : 0;

                      return (
                        <div
                          key={topic.id}
                          className={`topic-row ${topic.status === 'completed' ? 'completed' : ''}`}
                        >
                          <div className="topic-main">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span className="topic-title">{topic.title}</span>
                              <span
                                className={`badge ${
                                  topic.status === 'completed'
                                    ? 'badge-success'
                                    : topic.status === 'in_progress'
                                      ? 'badge-warning'
                                      : 'badge-neutral'
                                }`}
                              >
                                {topic.status === 'completed'
                                  ? 'Completed'
                                  : topic.status === 'in_progress'
                                    ? 'In Progress'
                                    : 'Pending'}
                              </span>
                            </div>
                            <div className="topic-meta">
                              <span>
                                <strong>{topic.completedHours}h</strong> / {topic.estimatedHours}h ({pct}%)
                              </span>
                              <span>• Difficulty {topic.difficulty}/5</span>
                              <span>• Confidence {topic.confidence}/5</span>
                              {topic.notes && <span>• {topic.notes}</span>}
                            </div>
                          </div>

                          <div className="topic-actions">
                            {topic.status !== 'completed' && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => logHours(topic, 0.5)}
                                >
                                  +0.5h
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => logHours(topic, 1)}
                                >
                                  +1h
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className={`btn btn-sm ${topic.status === 'completed' ? '' : 'btn-success'}`}
                              onClick={() => toggleCompleted(topic)}
                            >
                              {topic.status === 'completed' ? (
                                <>
                                  <RotateCcw size={13} /> Reopen
                                </>
                              ) : (
                                <>
                                  <Check size={13} /> Done
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger-ghost"
                              onClick={() => onDeleteTopic(topic.id)}
                              title="Delete topic"
                            >
                              <Trash2 size={14} />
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

      {/* Slide-Over Drawer: Add Subject */}
      {activeModal === 'subject' && (
        <div className="drawer-backdrop" onClick={() => setActiveModal('none')}>
          <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Add Subject & Exam Date</h3>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setActiveModal('none')}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleAddSubject} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="field">
                <label htmlFor="subj-name">Subject Name</label>
                <input
                  id="subj-name"
                  className="input"
                  placeholder="e.g. Linear Algebra"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="subj-code">Subject Code</label>
                <input
                  id="subj-code"
                  className="input"
                  placeholder="e.g. MA102"
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="subj-date">Exam Date</label>
                <input
                  id="subj-date"
                  type="date"
                  className="input"
                  value={subjExamDate}
                  onChange={(e) => setSubjExamDate(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>Orbit Marker Color</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSubjColor(c)}
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '999px',
                        background: c,
                        border:
                          subjColor === c
                            ? '2px solid #ffffff'
                            : '1px solid rgba(255,255,255,0.2)',
                        cursor: 'pointer',
                      }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setActiveModal('none')}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Plus size={15} /> Create Subject
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Slide-Over Drawer: Add Topic */}
      {activeModal === 'topic' && (
        <div className="drawer-backdrop" onClick={() => setActiveModal('none')}>
          <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Add Syllabus Topic</h3>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setActiveModal('none')}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleAddTopic} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="field">
                <label htmlFor="topic-subj">Subject</label>
                <select
                  id="topic-subj"
                  className="select"
                  value={activeSubjectId}
                  onChange={(e) => setTopicSubjectId(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="topic-title">Topic Title</label>
                <input
                  id="topic-title"
                  className="input"
                  placeholder="e.g. Eigenvalues & Diagonalization"
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="topic-hours">Est. Hours</label>
                  <input
                    id="topic-hours"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="40"
                    className="input"
                    value={topicHours}
                    onChange={(e) => setTopicHours(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="topic-diff">Difficulty (1–5)</label>
                  <select
                    id="topic-diff"
                    className="select"
                    value={topicDifficulty}
                    onChange={(e) =>
                      setTopicDifficulty(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                    }
                  >
                    <option value="1">1 — Very Easy</option>
                    <option value="2">2 — Easy</option>
                    <option value="3">3 — Moderate</option>
                    <option value="4">4 — Hard</option>
                    <option value="5">5 — Very Hard</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="topic-conf">Confidence (1–5)</label>
                  <select
                    id="topic-conf"
                    className="select"
                    value={topicConfidence}
                    onChange={(e) =>
                      setTopicConfidence(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                    }
                  >
                    <option value="1">1 — Need full review</option>
                    <option value="2">2 — Shaky</option>
                    <option value="3">3 — Okay</option>
                    <option value="4">4 — Good</option>
                    <option value="5">5 — Mastered</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setActiveModal('none')}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Plus size={15} /> Add Topic
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Modal: Smart Syllabus Import */}
      {activeModal === 'import' && (
        <div className="modal-backdrop" onClick={() => setActiveModal('none')}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} style={{ color: 'var(--accent-cyan)' }} />
                Smart Syllabus Import
              </h3>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setActiveModal('none')}>
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Paste syllabus lines below (e.g., <code>Dynamic Programming (5h, hard)</code>). Uses{' '}
              <strong>Gemini 2.5 Flash</strong> when configured, or the local parser offline.
            </p>
            <form onSubmit={handleImportSyllabus} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label htmlFor="import-subj">Target Subject</label>
                <select
                  id="import-subj"
                  className="select"
                  value={importSubjectId}
                  onChange={(e) => setImportSubjectId(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="import-raw">Syllabus Text</label>
                <textarea
                  id="import-raw"
                  className="textarea"
                  rows={6}
                  placeholder={`- Graph Algorithms & Shortest Paths (4h, hard)\n- Greedy Techniques (2.5h, medium)\n- Amortized Analysis (3h)`}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  required
                />
              </div>
              {importStatus && (
                <div className="badge badge-success" style={{ padding: '8px 12px', borderRadius: '8px' }}>
                  {importStatus}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setActiveModal('none')}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={importing}>
                  <Sparkles size={14} />
                  {importing ? 'Parsing...' : 'Parse & Import Topics'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
