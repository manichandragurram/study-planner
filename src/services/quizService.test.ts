import { describe, expect, it } from 'vitest';
import {
  buildLocalDiagnosticQuiz,
  calibrateConfidenceFromScore,
} from './quizService';

describe('quizService', () => {
  it('calibrates confidence monotonically from quiz score', () => {
    expect(calibrateConfidenceFromScore(95)).toBe(5);
    expect(calibrateConfidenceFromScore(75)).toBe(4);
    expect(calibrateConfidenceFromScore(50)).toBe(3);
    expect(calibrateConfidenceFromScore(25)).toBe(2);
    expect(calibrateConfidenceFromScore(0)).toBe(1);
  });

  it('builds topic-specific diagnostic questions for known topics and generic fallback', () => {
    const dpQuiz = buildLocalDiagnosticQuiz('Dynamic Programming & Memoization', 'CS201');
    expect(dpQuiz).toHaveLength(4);
    expect(dpQuiz[0].prompt).toContain('Dynamic Programming');

    const genericQuiz = buildLocalDiagnosticQuiz('Thermodynamic Entropy', 'ME204');
    expect(genericQuiz).toHaveLength(4);
    expect(genericQuiz[0].prompt).toContain('Thermodynamic Entropy');
  });
});
