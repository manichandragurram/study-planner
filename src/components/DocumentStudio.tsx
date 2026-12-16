import React, { useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DocumentSummary, Subject, Topic } from '../types/planner';
import { summarizeUploadedDocument } from '../services/documentSummaryService';

interface DocumentStudioProps {
  documents: DocumentSummary[];
  subjects: Subject[];
  onAddDocument: (doc: DocumentSummary) => void;
  onDeleteDocument: (docId: string) => void;
  onPushTopicsToSyllabus: (topics: Topic[]) => void;
}

const SAMPLE_LECTURE_NOTES = `# Unit 1: Virtual Memory & Paging
Virtual memory decouples a process's logical address space from physical RAM, enabling execution of programs larger than physical memory.
A Page Table translates virtual page numbers (VPN) to physical frame numbers (PFN), accelerated by the Translation Lookaside Buffer (TLB).
Theorem: Effective Access Time (EAT) = h * (TLB + mem) + (1 - h) * (TLB + 2 * mem), where h is the TLB hit rate.

# Unit 2: Page Replacement Algorithms
Optimal (Belady's) algorithm replaces the page not used for the longest time in the future, serving as a theoretical benchmark.
Least Recently Used (LRU) approximates optimal replacement using recency; FIFO suffers from Belady's anomaly where more frames cause more page faults.

# Unit 3: Thrashing & Working Set Model
Thrashing occurs when a process spends more time paging than executing instructions due to insufficient physical frames.
The Working Set Model prevents thrashing by ensuring each active process holds its working set W(t, delta) in memory before scheduling.`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DocumentStudio: React.FC<DocumentStudioProps> = ({
  documents,
  subjects,
  onAddDocument,
  onDeleteDocument,
  onPushTopicsToSyllabus,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id ?? '');
  const [isDragging, setIsDragging] = useState(false);
  const [processingName, setProcessingName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedDocIds, setExpandedDocIds] = useState<Record<string, boolean>>({});
  const [pushedDocIds, setPushedDocIds] = useState<Record<string, boolean>>({});

  const activeSubjectId = subjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : subjects[0]?.id ?? '';

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setErrorMsg(null);

    for (const file of files) {
      setProcessingName(file.name);
      try {
        const summary = await summarizeUploadedDocument(file, activeSubjectId || undefined);
        onAddDocument(summary);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Failed to process "${file.name}": ${err.message}`
            : `Failed to process "${file.name}".`
        );
      }
    }
    setProcessingName(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleSampleNoteUpload = () => {
    const sampleFile = new File(
      [SAMPLE_LECTURE_NOTES],
      'OS_Virtual_Memory_Lecture.md',
      { type: 'text/markdown' }
    );
    void processFiles([sampleFile]);
  };

  const handlePushTopics = (doc: DocumentSummary) => {
    const targetSubjId =
      doc.subjectId && subjects.some((s) => s.id === doc.subjectId)
        ? doc.subjectId
        : activeSubjectId;
    if (!targetSubjId || doc.suggestedTopics.length === 0) return;

    const newTopics: Topic[] = doc.suggestedTopics.map((st, idx) => ({
      id: `t-doc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      subjectId: targetSubjId,
      title: st.title,
      estimatedHours: st.estimatedHours,
      completedHours: 0,
      difficulty: st.difficulty,
      confidence: 3,
      status: 'pending',
      notes: `Extracted from ${doc.fileName}`,
    }));

    onPushTopicsToSyllabus(newTopics);
    setPushedDocIds((prev) => ({ ...prev, [doc.id]: true }));
  };

  const toggleExcerpt = (docId: string) => {
    setExpandedDocIds((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  return (
    <div className="stagger-stack" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="view-header">
        <div>
          <span className="view-kicker">// DOCUMENT INTELLIGENCE</span>
          <h1 className="view-title">Lecture Briefs & Extraction</h1>
          <p className="view-subtitle">
            Drop PDFs or notes to extract concise exam briefs and push study blocks straight to your syllabus.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {subjects.length > 0 && (
            <select
              className="select"
              style={{ width: 'auto', minWidth: '180px' }}
              value={activeSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              aria-label="Link document to subject"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  Link: {s.code} — {s.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleSampleNoteUpload}
            disabled={Boolean(processingName)}
          >
            <Sparkles size={13} style={{ color: 'var(--accent-cyan)' }} /> Demo Note
          </button>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="card">
        <div
          className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !processingName && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !processingName) {
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.csv,.json,.tex,.log"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files) {
                void processFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <div className="dropzone-icon">
            <Upload size={22} />
          </div>

          {processingName ? (
            <div style={{ textAlign: 'center' }}>
              <div className="dot-heading" style={{ fontSize: '1.05rem' }}>
                Scanning {processingName}...
              </div>
              <div className="mono-sub" style={{ marginTop: '4px' }}>
                Extracting text & synthesizing exam brief
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontWeight: 600, fontSize: '0.96rem' }}>
                Drop study document here or click to browse
              </div>
              <div className="mono-sub" style={{ marginTop: '4px' }}>
                Supports .PDF • .MD • .TXT • .CSV • .JSON
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="badge badge-danger" style={{ marginTop: '12px', padding: '8px 12px' }}>
            {errorMsg}
          </div>
        )}
      </div>

      {/* Briefs Feed */}
      {documents.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '42px 20px' }}>
          <FileText size={32} style={{ color: 'var(--accent-indigo)', marginBottom: '10px' }} />
          <h3>No document briefs yet</h3>
          <p style={{ color: 'var(--text-muted)', marginTop: '6px', maxWidth: '460px', marginInline: 'auto' }}>
            Upload a lecture PDF or click <strong>Demo Note</strong> above to generate an instant brief and suggested study topics.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {documents.map((doc) => {
            const linkedSubj = subjects.find((s) => s.id === doc.subjectId);
            const isExpanded = Boolean(expandedDocIds[doc.id]);
            const isPushed = Boolean(pushedDocIds[doc.id]);

            return (
              <article key={doc.id} className="card">
                <div className="card-header" style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <FileText size={16} style={{ color: 'var(--accent-cyan)' }} />
                      <h3 style={{ fontSize: '1.05rem' }}>{doc.fileName}</h3>
                      <span className="badge badge-neutral">
                        {doc.source === 'gemini' ? 'Gemini 2.5 Flash' : 'Local Extractive'}
                      </span>
                      {linkedSubj && <span className="badge badge-indigo">{linkedSubj.code}</span>}
                    </div>
                    <div className="mono-sub">
                      {formatBytes(doc.fileSizeBytes)}
                      {doc.pageCount ? ` • ${doc.pageCount} pages` : ''}
                      {` • ${doc.wordCount} words • ~${doc.readingMinutes} min read`}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-danger-ghost"
                    onClick={() => onDeleteDocument(doc.id)}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>

                <div className="tldr-box">
                  <div className="mono-tag" style={{ marginBottom: '5px' }}>
                    // BRIEF SUMMARY (TL;DR)
                  </div>
                  <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.6 }}>{doc.tldr}</p>
                </div>

                <div className="two-col-grid" style={{ marginTop: '14px' }}>
                  <div className="sub-panel">
                    <div className="mono-tag" style={{ marginBottom: '8px' }}>
                      // KEY TAKEAWAYS
                    </div>
                    <ul className="brief-list">
                      {doc.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="sub-panel">
                    <div className="mono-tag" style={{ marginBottom: '8px', color: 'var(--danger)' }}>
                      // HIGH-YIELD EXAM FOCUS
                    </div>
                    <ul className="brief-list">
                      {doc.examFocus.map((ef, i) => (
                        <li key={i}>{ef}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {doc.suggestedTopics.length > 0 && (
                  <div
                    style={{
                      marginTop: '14px',
                      paddingTop: '14px',
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Layers size={12} /> DETECTED TOPICS:
                      </span>
                      {doc.suggestedTopics.map((st, idx) => (
                        <span key={idx} className="badge badge-neutral">
                          {st.title} ({st.estimatedHours}h)
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      className={`btn btn-sm ${isPushed ? 'btn-success' : 'btn-primary'}`}
                      disabled={subjects.length === 0 || isPushed}
                      onClick={() => handlePushTopics(doc)}
                    >
                      {isPushed ? (
                        <>
                          <ArrowUpRight size={14} /> Added to Syllabus
                        </>
                      ) : (
                        <>
                          <Plus size={14} /> Push to Syllabus
                        </>
                      )}
                    </button>
                  </div>
                )}

                {doc.rawExcerpt && (
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => toggleExcerpt(doc.id)}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {isExpanded ? 'Hide Source Excerpt' : 'View Source Excerpt'}
                    </button>
                    {isExpanded && <pre className="excerpt-pre">{doc.rawExcerpt}</pre>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
