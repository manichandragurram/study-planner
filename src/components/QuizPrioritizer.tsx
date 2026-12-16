import React, { useState } from 'react';
import {
  Award,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { QuizAttempt, QuizQuestion, Subject, Topic } from '../types/planner';
import {
  calibrateConfidenceFromScore,
  generateDiagnosticQuiz,
} from '../services/quizService';

interface QuizPrioritizerProps {
  subjects: Subject[];
  topics: Topic[];
  quizHistory: QuizAttempt[];
  onApplyQuizResult: (attempt: QuizAttempt) => void;
}

export const QuizPrioritizer: React.FC<QuizPrioritizerProps> = ({
  subjects,
  topics,
  quizHistory,
  onApplyQuizResult,
}) => {
  const pendingTopics = topics.filter((t) => t.status !== 'completed');
  const candidateTopics = pendingTopics.length > 0 ? pendingTopics : topics;

  const [selectedTopicId, setSelectedTopicId] = useState(candidateTopics[0]?.id ?? '');
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [quizSource, setQuizSource] = useState<'gemini' | 'local-bank'>('local-bank');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const activeTopic =
    topics.find((t) => t.id === selectedTopicId) ?? candidateTopics[0] ?? null;
  const activeSubject = activeTopic
    ? subjects.find((s) => s.id === activeTopic.subjectId)
    : undefined;

  const startQuiz = async () => {
    if (!activeTopic) return;
    setLoading(true);
    setSubmitted(false);
    setAnswers({});
    try {
      const res = await generateDiagnosticQuiz(
        activeTopic.title,
        activeSubject?.name ?? 'Academic Course',
        activeTopic.difficulty
      );
      setQuestions(res.questions);
      setQuizSource(res.source);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuiz = () => {
    if (!questions || !activeTopic) return;
    let correct = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) correct += 1;
    }
    const scorePercent = Math.round((correct / questions.length) * 100);
    const newConfidence = calibrateConfidenceFromScore(scorePercent);

    const attempt: QuizAttempt = {
      id: `quiz-${Date.now()}`,
      topicId: activeTopic.id,
      subjectId: activeTopic.subjectId,
      topicTitle: activeTopic.title,
      scorePercent,
      previousConfidence: activeTopic.confidence,
      newConfidence,
      source: quizSource,
      takenAt: new Date().toISOString(),
    };

    setSubmitted(true);
    onApplyQuizResult(attempt);
  };

  const allAnswered =
    questions !== null && questions.every((q) => answers[q.id] !== undefined);

  const computedScore =
    submitted && questions
      ? Math.round(
          (questions.filter((q) => answers[q.id] === q.correctIndex).length /
            questions.length) *
            100
        )
      : null;

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="view-header">
        <div>
          <span className="view-kicker">// CONFIDENCE CALIBRATION</span>
          <h1 className="view-title">Diagnostic Quiz Prioritiser</h1>
          <p className="view-subtitle">
            Low quiz scores lower topic confidence and automatically boost that topic in your revision timeline.
          </p>
        </div>
        <span className="badge badge-indigo">
          {quizSource === 'gemini' ? 'Gemini 2.5 Flash' : 'Diagnostic Engine'}
        </span>
      </div>

      {/* Launcher Card */}
      <div className="card">
        {candidateTopics.length === 0 ? (
          <p className="mono-sub">Add syllabus topics first to run diagnostic quizzes.</p>
        ) : (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'end' }}>
            <div className="field" style={{ flex: '1 1 280px' }}>
              <label htmlFor="quiz-topic">Target Syllabus Topic</label>
              <select
                id="quiz-topic"
                className="select"
                value={activeTopic?.id ?? ''}
                onChange={(e) => {
                  setSelectedTopicId(e.target.value);
                  setQuestions(null);
                  setSubmitted(false);
                }}
              >
                {candidateTopics.map((t) => {
                  const s = subjects.find((sub) => sub.id === t.subjectId);
                  return (
                    <option key={t.id} value={t.id}>
                      {s?.code ?? 'SUBJ'} — {t.title} (Conf: {t.confidence}/5, Diff: {t.difficulty}/5)
                    </option>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={loading || !activeTopic}
              onClick={startQuiz}
            >
              {loading ? (
                <>
                  <RefreshCw size={14} /> Generating...
                </>
              ) : (
                <>
                  <Play size={14} /> {questions ? 'New Quiz' : 'Start 4-Question Quiz'}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Active Quiz Panel */}
      {questions && activeTopic && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Brain size={17} style={{ color: 'var(--accent-cyan)' }} />
              <strong>{activeTopic.title}</strong>
            </div>
            {computedScore !== null && (
              <span className={`badge ${computedScore >= 75 ? 'badge-success' : 'badge-danger'}`}>
                Score: {computedScore}% • Confidence → {calibrateConfidenceFromScore(computedScore)}/5
              </span>
            )}
          </div>

          {questions.map((q, qIdx) => {
            const chosen = answers[q.id];
            return (
              <div key={q.id} className="sub-panel">
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '10px' }}>
                  <span className="mono-tag" style={{ marginRight: '8px' }}>
                    Q{qIdx + 1}
                  </span>
                  {q.prompt}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {q.options.map((opt, oIdx) => {
                    const isSelected = chosen === oIdx;
                    const isCorrect = oIdx === q.correctIndex;
                    let borderColor = 'var(--border)';
                    let bg = 'rgba(6, 10, 24, 0.72)';

                    if (submitted) {
                      if (isCorrect) {
                        borderColor = 'var(--success)';
                        bg = 'rgba(52, 211, 153, 0.14)';
                      } else if (isSelected && !isCorrect) {
                        borderColor = 'var(--danger)';
                        bg = 'rgba(251, 113, 133, 0.14)';
                      }
                    } else if (isSelected) {
                      borderColor = 'var(--accent-cyan)';
                      bg = 'rgba(56, 189, 248, 0.14)';
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                        style={{
                          textAlign: 'left',
                          padding: '10px 13px',
                          borderRadius: '10px',
                          border: `1px solid ${borderColor}`,
                          background: bg,
                          color: 'var(--text)',
                          cursor: submitted ? 'default' : 'pointer',
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          transition: 'all 160ms ease',
                        }}
                      >
                        <span>{opt}</span>
                        {submitted && isCorrect && <CheckCircle2 size={14} style={{ color: 'var(--success)' }} />}
                        {submitted && isSelected && !isCorrect && (
                          <XCircle size={14} style={{ color: 'var(--danger)' }} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <div className="mono-sub" style={{ marginTop: '8px', color: 'var(--text-muted)' }}>
                    Note: {q.explanation}
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!allAnswered}
                onClick={handleSubmitQuiz}
              >
                <Sparkles size={14} /> Submit & Recalibrate Priority
              </button>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Quiz Calibration History */}
      {quizHistory.length > 0 && (
        <div className="card">
          <button
            type="button"
            className="expand-trigger"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={17} style={{ color: 'var(--accent-indigo)' }} />
              <h3>Calibration History ({quizHistory.length})</h3>
            </div>
            <span className="btn btn-sm btn-ghost">
              {showHistory ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {showHistory ? 'Hide' : 'Show'}
            </span>
          </button>

          {showHistory && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
              {quizHistory.slice(0, 8).map((h) => (
                <div
                  key={h.id}
                  className="sub-panel"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '0.88rem' }}>{h.topicTitle}</strong>
                    <div className="mono-sub">
                      Confidence {h.previousConfidence}/5 → {h.newConfidence}/5
                    </div>
                  </div>
                  <span className={`badge ${h.scorePercent >= 75 ? 'badge-success' : 'badge-danger'}`}>
                    {h.scorePercent}% score
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
