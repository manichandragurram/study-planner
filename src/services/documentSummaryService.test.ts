import { describe, expect, it } from 'vitest';
import { summarizeLocally } from './documentSummaryService';

describe('summarizeLocally', () => {
  it('extracts TL;DR, key points, exam focus, and suggested topics from study notes', () => {
    const sampleNotes = `
# Unit 1: Dynamic Programming & Optimal Substructure
Dynamic programming solves complex optimization problems by breaking them into overlapping subproblems.
Memoization stores previously computed results in a lookup table to avoid redundant recursion.
Theorem: A problem exhibits optimal substructure if an optimal solution contains optimal solutions to subproblems.

# Unit 2: Graph Shortest Paths
Dijkstra algorithm finds single-source shortest paths in graphs with non-negative edge weights in O(E log V) complexity.
Bellman-Ford handles negative edge weights and detects negative weight cycles in O(VE) time.
`;

    const summary = summarizeLocally(sampleNotes, 'algorithms_notes.md');
    expect(summary.wordCount).toBeGreaterThan(30);
    expect(summary.tldr.length).toBeGreaterThan(20);
    expect(summary.keyPoints.length).toBeGreaterThan(0);
    expect(summary.examFocus.length).toBeGreaterThan(0);
    expect(summary.suggestedTopics.length).toBe(2);
    expect(summary.suggestedTopics[0].title).toContain('Dynamic Programming');
    expect(summary.source).toBe('local-extractive');
  });

  it('handles empty text gracefully', () => {
    const empty = summarizeLocally('   ', 'scan.pdf');
    expect(empty.wordCount).toBe(0);
    expect(empty.tldr).toContain('No extractable text');
    expect(empty.suggestedTopics).toHaveLength(0);
  });
});
