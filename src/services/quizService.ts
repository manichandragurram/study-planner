import { QuizQuestion } from '../types/planner';
import { getGeminiApiKey } from './geminiService';

export function calibrateConfidenceFromScore(
  scorePercent: number
): 1 | 2 | 3 | 4 | 5 {
  if (scorePercent >= 90) return 5;
  if (scorePercent >= 75) return 4;
  if (scorePercent >= 50) return 3;
  if (scorePercent >= 25) return 2;
  return 1;
}

export async function generateDiagnosticQuiz(
  topicTitle: string,
  subjectName: string,
  difficulty: number
): Promise<{ questions: QuizQuestion[]; source: 'gemini' | 'local-bank' }> {
  const apiKey = getGeminiApiKey();

  if (apiKey) {
    try {
      const prompt = `Create a 4-question multiple-choice diagnostic quiz to assess a student's mastery of "${topicTitle}" in the subject "${subjectName}" (difficulty ${difficulty}/5).
Return ONLY valid JSON array of 4 objects with exact keys:
- "id": string
- "prompt": string (concise, exam-style question)
- "options": array of 4 distinct string choices
- "correctIndex": integer 0..3
- "explanation": 1-sentence explanation of the correct answer`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      if (resp.ok) {
        const data = await resp.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw) as Array<Partial<QuizQuestion>>;
          if (Array.isArray(parsed) && parsed.length >= 3) {
            return {
              source: 'gemini',
              questions: parsed.slice(0, 4).map((q, idx) => ({
                id: String(q.id || `gq-${idx}`),
                prompt: String(q.prompt || 'Concept check'),
                options: Array.isArray(q.options) && q.options.length >= 4
                  ? q.options.slice(0, 4).map(String)
                  : ['Option A', 'Option B', 'Option C', 'Option D'],
                correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
                explanation: String(q.explanation || 'Review this concept in your notes.'),
              })),
            };
          }
        }
      }
    } catch {
      // Fall back to local diagnostic bank
    }
  }

  return {
    source: 'local-bank',
    questions: buildLocalDiagnosticQuiz(topicTitle, subjectName),
  };
}

export function buildLocalDiagnosticQuiz(
  topicTitle: string,
  subjectName: string
): QuizQuestion[] {
  const t = topicTitle.toLowerCase();

  if (/dynamic programming|memoization|knapsack|dp/.test(t)) {
    return [
      {
        id: 'dp-1',
        prompt: 'Which two properties must a problem exhibit to be solved efficiently with Dynamic Programming?',
        options: [
          'Optimal substructure and overlapping subproblems',
          'Greedy choice property and disjoint subproblems',
          'Bipartite structure and linear constraints',
          'Constant branching factor and randomized pivots',
        ],
        correctIndex: 0,
        explanation: 'DP caches overlapping subproblems and combines optimal sub-solutions via optimal substructure.',
      },
      {
        id: 'dp-2',
        prompt: 'What is the main difference between top-down memoization and bottom-up tabulation?',
        options: [
          'Memoization uses recursion + cache; tabulation fills an iterative table',
          'Tabulation only works for graph problems',
          'Memoization always uses O(1) auxiliary space',
          'Tabulation cannot solve 0/1 Knapsack',
        ],
        correctIndex: 0,
        explanation: 'Memoization evaluates states lazily via recursion, while tabulation iterates in topological order.',
      },
      {
        id: 'dp-3',
        prompt: 'What is the standard time complexity of 0/1 Knapsack with N items and capacity W?',
        options: ['O(N log W)', 'O(N · W)', 'O(2^N)', 'O(N + W)'],
        correctIndex: 1,
        explanation: 'The DP state table has N × W entries, each computed in O(1) time.',
      },
      {
        id: 'dp-4',
        prompt: 'When reducing 2D DP space to 1D for 0/1 Knapsack, in which order must you iterate capacity W?',
        options: [
          'Ascending from 0 to W',
          'Descending from W down to weight[i]',
          'Random order',
          'Only even indices',
        ],
        correctIndex: 1,
        explanation: 'Iterating backwards prevents reusing the same item multiple times in the same iteration.',
      },
    ];
  }

  if (/graph|dijkstra|bellman|shortest|tree|avl/.test(t)) {
    return [
      {
        id: 'gr-1',
        prompt: 'Under what condition does Dijkstra’s algorithm fail to guarantee shortest paths?',
        options: [
          'When the graph is directed',
          'When edges have negative weights',
          'When the graph contains cycles of positive weight',
          'When vertices have degree > 2',
        ],
        correctIndex: 1,
        explanation: 'Dijkstra assumes path costs increase monotonically, which breaks with negative edge weights.',
      },
      {
        id: 'gr-2',
        prompt: 'What is the worst-case time complexity of Bellman-Ford on V vertices and E edges?',
        options: ['O(V log E)', 'O(V + E)', 'O(V · E)', 'O(V^3)'],
        correctIndex: 2,
        explanation: 'Bellman-Ford relaxes all E edges across V - 1 passes.',
      },
      {
        id: 'gr-3',
        prompt: 'How does Bellman-Ford detect a negative-weight cycle reachable from the source?',
        options: [
          'A V-th relaxation pass still reduces a distance estimate',
          'The priority queue becomes empty early',
          'DFS encounters a cross edge',
          'In-degree of the source exceeds 1',
        ],
        correctIndex: 0,
        explanation: 'Shortest simple paths have at most V - 1 edges; any further improvement implies a negative cycle.',
      },
      {
        id: 'gr-4',
        prompt: 'What balance factor range is maintained at every node in an AVL tree?',
        options: ['0 only', '-1, 0, or +1', '-2 to +2', 'Any non-negative integer'],
        correctIndex: 1,
        explanation: 'AVL trees enforce |height(left) - height(right)| <= 1 via rotations.',
      },
    ];
  }

  if (/virtual memory|paging|tlb|scheduling|deadlock|concurrency|semaphore/.test(t)) {
    return [
      {
        id: 'os-1',
        prompt: 'Which hardware structure caches recent virtual-to-physical page translations?',
        options: [
          'Translation Lookaside Buffer (TLB)',
          'Interrupt Descriptor Table (IDT)',
          'Branch Target Buffer (BTB)',
          'DMA Controller',
        ],
        correctIndex: 0,
        explanation: 'The TLB speeds up address translation by caching recent VPN-to-PFN mappings.',
      },
      {
        id: 'os-2',
        prompt: 'Which page replacement policy can exhibit Belady’s Anomaly (more frames -> more page faults)?',
        options: ['Optimal', 'LRU', 'FIFO', 'LFU with aging'],
        correctIndex: 2,
        explanation: 'FIFO is not a stack algorithm, so increasing frames can paradoxically increase faults.',
      },
      {
        id: 'os-3',
        prompt: 'Which four Coffman conditions must all hold simultaneously for deadlock?',
        options: [
          'Mutual exclusion, hold & wait, no preemption, circular wait',
          'Starvation, thrashing, priority inversion, race condition',
          'Mutual exclusion, paging, preemption, spinlock',
          'Semaphore wait, busy loop, context switch, interrupt mask',
        ],
        correctIndex: 0,
        explanation: 'Breaking any one of the four Coffman conditions prevents deadlock.',
      },
      {
        id: 'os-4',
        prompt: 'What causes thrashing in a multiprogramming operating system?',
        options: [
          'Too many CPU cores idle',
          'Combined working sets exceed available physical RAM frames',
          'TLB hit rate reaches 100%',
          'Disk cache is larger than L1 cache',
        ],
        correctIndex: 1,
        explanation: 'Processes continuously fault and swap pages when physical frames cannot hold their working sets.',
      },
    ];
  }

  if (/normalization|bcnf|b\+|index|acid|2pl|sql|database/.test(t)) {
    return [
      {
        id: 'db-1',
        prompt: 'A relation is in Boyce-Codd Normal Form (BCNF) if for every non-trivial FD X -> Y:',
        options: [
          'Y is a prime attribute',
          'X is a superkey',
          'X and Y are disjoint',
          'Y contains no partial dependencies only',
        ],
        correctIndex: 1,
        explanation: 'BCNF requires the determinant X of every non-trivial functional dependency to be a superkey.',
      },
      {
        id: 'db-2',
        prompt: 'Why are B+ Trees preferred over standard B-Trees for database range queries?',
        options: [
          'All data pointers live at leaf nodes linked sequentially',
          'B+ Trees require zero disk I/O',
          'B+ Trees do not need rebalancing on inserts',
          'B+ Trees only store hash keys',
        ],
        correctIndex: 0,
        explanation: 'Linked leaf nodes make sequential range scans fast while keeping internal nodes compact.',
      },
      {
        id: 'db-3',
        prompt: 'What does Strict Two-Phase Locking (Strict 2PL) guarantee?',
        options: [
          'Zero deadlocks ever occur',
          'Conflict serializability and cascadeless rollbacks',
          'Lock-free reads without isolation',
          'Automatic schema normalization',
        ],
        correctIndex: 1,
        explanation: 'Holding exclusive locks until commit/abort prevents dirty reads and cascading aborts.',
      },
      {
        id: 'db-4',
        prompt: 'In ACID transactions, which property ensures committed updates survive power loss?',
        options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
        correctIndex: 3,
        explanation: 'Durability persists committed changes to non-volatile storage (often via write-ahead logging).',
      },
    ];
  }

  // Generic rigorous exam-readiness check tailored to any topic
  return [
    {
      id: `gen-1`,
      prompt: `For "${topicTitle}" (${subjectName}), can you derive or explain its core definition/mechanism from memory without notes?`,
      options: [
        'Yes — I can write the full proof/derivation cleanly without hints',
        'Mostly — I recall the main idea but miss edge cases or formulas',
        'Partially — I recognize terms when shown but struggle to recall cold',
        'Not yet — I need a full foundational review',
      ],
      correctIndex: 0,
      explanation: 'Active recall without notes is the strongest indicator of exam-day readiness.',
    },
    {
      id: `gen-2`,
      prompt: `If an exam question combines "${topicTitle}" with another topic in ${subjectName}, how ready are you to solve a multi-step problem under time pressure?`,
      options: [
        'Confident — I have solved timed past-paper variants',
        'Moderate — I can solve textbook examples slowly',
        'Low — I get stuck setting up the first step',
        'Unprepared — I have not practiced problems yet',
      ],
      correctIndex: 0,
      explanation: 'Mixed timed problems test transfer beyond passive reading.',
    },
    {
      id: `gen-3`,
      prompt: `Which study strategy yields the highest score gain for "${topicTitle}" before the exam?`,
      options: [
        'Timed active-recall problem sets + error-log review',
        'Re-reading highlighted notes passively multiple times',
        'Skipping practice problems to save time',
        'Memorizing answers without checking assumptions',
      ],
      correctIndex: 0,
      explanation: 'Active retrieval practice and targeted error review consistently outperform passive re-reading.',
    },
    {
      id: `gen-4`,
      prompt: `How accurately can you spot common pitfalls, boundary conditions, or formula assumptions in "${topicTitle}"?`,
      options: [
        'I actively check all boundary conditions and units',
        'I catch obvious mistakes when checking work',
        'I frequently miss edge cases or sign/unit errors',
        'I am unsure what the common pitfalls are',
      ],
      correctIndex: 0,
      explanation: 'Boundary conditions separate partial credit from full marks on exams.',
    },
  ];
}
