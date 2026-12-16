import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Calendar,
  Clock,
  Cloud,
  Download,
  FileText,
  FolderOpen,
  LayoutDashboard,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react';
import { Subject, Topic } from '../types/planner';
import { SAMPLE_PRESETS, SamplePreset } from '../data/samplePresets';

export type WorkspaceTab =
  | 'overview'
  | 'schedule'
  | 'syllabus'
  | 'quiz'
  | 'documents'
  | 'availability';

interface CommandItem {
  id: string;
  group: 'Navigate' | 'Smart Actions' | 'Topics' | 'Sample Syllabi';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  topics: Topic[];
  onNavigate: (tab: WorkspaceTab) => void;
  onRecalculate: () => void;
  onExportICS: () => void;
  onOpenAdvisor: () => void;
  onOpenFocus: () => void;
  onOpenCloud: () => void;
  onLoadPreset: (preset: SamplePreset) => void;
  onLogTopicQuick: (topic: Topic) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  subjects,
  topics,
  onNavigate,
  onRecalculate,
  onExportICS,
  onOpenAdvisor,
  onOpenFocus,
  onOpenCloud,
  onLoadPreset,
  onLogTopicQuick,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const allItems = useMemo<CommandItem[]>(() => {
    const navItems: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigate',
        label: 'Mission Control (Overview)',
        hint: 'Readiness & next action',
        icon: <LayoutDashboard size={15} />,
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-schedule',
        group: 'Navigate',
        label: 'Revision Timeline',
        hint: 'Daily blocks & calendar',
        icon: <Calendar size={15} />,
        run: () => onNavigate('schedule'),
      },
      {
        id: 'nav-syllabus',
        group: 'Navigate',
        label: 'Syllabus & Topics',
        hint: `${topics.length} topics`,
        icon: <BookOpen size={15} />,
        run: () => onNavigate('syllabus'),
      },
      {
        id: 'nav-quiz',
        group: 'Navigate',
        label: 'Quiz Prioritiser',
        hint: 'Calibrate topic confidence',
        icon: <Brain size={15} />,
        run: () => onNavigate('quiz'),
      },
      {
        id: 'nav-documents',
        group: 'Navigate',
        label: 'Document Briefs',
        hint: 'PDF & notes extraction',
        icon: <FileText size={15} />,
        run: () => onNavigate('documents'),
      },
      {
        id: 'nav-availability',
        group: 'Navigate',
        label: 'Study Availability & Capacity',
        hint: 'Weekly hours & overrides',
        icon: <Clock size={15} />,
        run: () => onNavigate('availability'),
      },
    ];

    const actionItems: CommandItem[] = [
      {
        id: 'act-advisor',
        group: 'Smart Actions',
        label: 'Open What-If Feasibility Simulator',
        hint: 'Simulate extra hours or exam-day study',
        icon: <SlidersHorizontal size={15} />,
        run: onOpenAdvisor,
      },
      {
        id: 'act-recalc',
        group: 'Smart Actions',
        label: 'Recalculate Revision Schedule',
        hint: 'Re-run priority engine now',
        icon: <RefreshCw size={15} />,
        run: onRecalculate,
      },
      {
        id: 'act-focus',
        group: 'Smart Actions',
        label: 'Open Deep-Space Focus Timer',
        hint: '25m / 50m countdown',
        icon: <Timer size={15} />,
        run: onOpenFocus,
      },
      {
        id: 'act-ics',
        group: 'Smart Actions',
        label: 'Export Calendar (.ics)',
        hint: 'Download sessions & exam dates',
        icon: <Download size={15} />,
        run: onExportICS,
      },
      {
        id: 'act-cloud',
        group: 'Smart Actions',
        label: 'Cloud Sync & Gemini AI Settings',
        hint: 'Configure BYOK or Firebase',
        icon: <Cloud size={15} />,
        run: onOpenCloud,
      },
    ];

    const topicItems: CommandItem[] = topics
      .filter((t) => t.status !== 'completed')
      .slice(0, 12)
      .map((t) => {
        const subj = subjectMap.get(t.subjectId);
        return {
          id: `topic-${t.id}`,
          group: 'Topics',
          label: `Log +0.5h on "${t.title}"`,
          hint: `${subj?.code ?? 'SUBJ'} • ${t.completedHours}/${t.estimatedHours}h • D${t.difficulty}/C${t.confidence}`,
          icon: <ArrowRight size={14} />,
          run: () => onLogTopicQuick(t),
        };
      });

    const presetItems: CommandItem[] = SAMPLE_PRESETS.map((preset) => ({
      id: `preset-${preset.id}`,
      group: 'Sample Syllabi',
      label: `Load preset: ${preset.name}`,
      hint: preset.badge,
      icon: <FolderOpen size={15} />,
      run: () => onLoadPreset(preset),
    }));

    return [...navItems, ...actionItems, ...topicItems, ...presetItems];
  }, [
    topics,
    subjectMap,
    onNavigate,
    onOpenAdvisor,
    onRecalculate,
    onOpenFocus,
    onExportICS,
    onOpenCloud,
    onLogTopicQuick,
    onLoadPreset,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  if (!open) return null;

  const execute = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="cmd-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="cmd-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={17} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            className="cmd-input"
            placeholder="Jump to a view, simulate capacity, log topic progress, or load a preset..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[safeIndex]);
              }
            }}
          />
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onClose}
            aria-label="Close command palette"
          >
            <X size={14} />
          </button>
        </div>

        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No matching commands or topics.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`cmd-item ${idx === safeIndex ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => execute(item)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <span style={{ color: 'var(--accent-indigo)', display: 'inline-flex', flexShrink: 0 }}>
                    {item.icon}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.label}
                    </div>
                    {item.hint && (
                      <div className="mono-sub" style={{ fontSize: '0.7rem' }}>
                        {item.hint}
                      </div>
                    )}
                  </div>
                </div>
                <span className="badge badge-neutral">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
