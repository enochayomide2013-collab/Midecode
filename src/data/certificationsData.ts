import type { CapstoneExam } from '../types/mideocode';

export const CAPSTONE_EXAMS: CapstoneExam[] = [
  {
    id: 'fullstack-js-react',
    title: 'Full-Stack JavaScript & React Engineer Certification',
    category: 'Web Engineering',
    description:
      'Prove your mastery of React lifecycle, state management, asynchronous JavaScript event loops, API design, and resilient frontend architecture.',
    timeLimitMinutes: 20,
    passingScorePct: 75,
    badgeIcon: 'Code2',
    badgeColor: 'blue',
    competencies: [
      'React Hooks & State Architecture',
      'Asynchronous Event Loops & Promises',
      'TypeScript Type Narrowing & Generics',
      'Security & Cross-Site Scripting (XSS) Prevention',
      'Performance Optimization & Memoization',
    ],
    questions: [
      {
        id: 'fs-1',
        topic: 'React Hooks',
        prompt:
          'In React, why should functions passed to useEffect that depend on props or state be wrapped in useCallback or included in the dependency array?',
        options: [
          'To ensure React rebuilds the virtual DOM on every render frame.',
          'To prevent stale closures from referencing outdated state values across renders.',
          'To force garbage collection of previous component instances.',
          'React throws an uncatchable syntax error if any function is omitted.',
        ],
        correctIndex: 1,
        explanation:
          'Omitting changing functions or state from useEffect dependencies leads to stale closures, where the effect callback continues referencing captured values from an older render.',
      },
      {
        id: 'fs-2',
        topic: 'JavaScript Concurrency',
        prompt:
          'What is the precise execution order of Promise microtasks vs setTimeout macrotasks when the call stack clears?',
        options: [
          'All macrotasks in the queue run before any microtasks.',
          'All microtasks run to completion immediately when the call stack empties, before the next macrotask is dequeued.',
          'Microtasks and macrotasks are interleaved alternately one by one.',
          'Microtasks only execute once the browser finishes repainting the DOM.',
        ],
        correctIndex: 1,
        explanation:
          'In the JavaScript event loop, microtasks (like Promise.then callbacks) drain completely until the microtask queue is empty before the event loop advances to execute the next macrotask.',
      },
      {
        id: 'fs-3',
        topic: 'Security Architecture',
        prompt:
          'Which pattern is the most secure defense against Cross-Site Scripting (XSS) when displaying user-generated rich text?',
        options: [
          'Encoding all strings into base64 before inserting into innerHTML.',
          'Passing untrusted markup directly into dangerouslySetInnerHTML without parsing.',
          'Sanitizing HTML using a strict allowlist DOM sanitizer (e.g., DOMPurify) and escaping untrusted text.',
          'Storing user input solely in sessionStorage to prevent network access.',
        ],
        correctIndex: 2,
        explanation:
          'A robust sanitizer like DOMPurify parses the HTML tree and strips out script tags, malicious attributes (like onload/onerror), and unwhitelisted protocols.',
      },
      {
        id: 'fs-4',
        topic: 'State Management',
        prompt:
          'What is the primary benefit of using a reducer pattern (such as useReducer) over multiple useState calls in complex components?',
        options: [
          'useReducer eliminates asynchronous state updates entirely.',
          'It centralizes state transitions into predictable, testable pure functions based on explicit action types.',
          'It bypasses React component re-rendering cycles.',
          'It automatically persists component state to localStorage.',
        ],
        correctIndex: 1,
        explanation:
          'Reducers separate how state changes (the actions) from how the component triggers them, making complex state flows deterministic, debuggable, and easier to test.',
      },
      {
        id: 'fs-5',
        topic: 'TypeScript',
        prompt:
          'When designing reusable generic interfaces in TypeScript, what does the "unknown" type enforce compared to "any"?',
        options: [
          'unknown allows any method invocation without type checking.',
          'unknown is identical to never and cannot hold any value.',
          'unknown is type-safe; values must be narrowed using type guards before operations can be performed on them.',
          'unknown can only be assigned to string or boolean types.',
        ],
        correctIndex: 2,
        explanation:
          'unknown is the type-safe counterpart of any. Any value can be assigned to unknown, but TypeScript forbids reading properties or calling methods on it without prior type narrowing.',
      },
      {
        id: 'fs-6',
        topic: 'Performance',
        prompt:
          'When should useMemo be applied to an expensive calculation inside a React component?',
        options: [
          'Wrap every primitive calculation in useMemo by default.',
          'Only when the calculation is computationally intensive and its input dependencies change less frequently than other component renders.',
          'Only inside custom hooks that communicate directly with Web Workers.',
          'useMemo should only be used to wrap JSX elements, never raw data.',
        ],
        correctIndex: 1,
        explanation:
          'useMemo has memory and comparison overhead. It provides tangible gains only for heavy algorithms or when preserving referential equality for child memoized components.',
      },
    ],
    challenge: {
      id: 'fs-challenge-lru',
      title: 'Implement an LRU Cache Eviction Policy',
      problemStatement:
        'Write a function `createLRUCache(capacity)` that returns an object with `get(key)` and `put(key, value)`. When the cache exceeds `capacity`, it must evict the least recently used key. Both `get` and `put` should update recent usage.',
      language: 'javascript',
      starterCode: `function createLRUCache(capacity) {\n  const cache = new Map();\n  return {\n    get(key) {\n      if (!cache.has(key)) return -1;\n      const val = cache.get(key);\n      cache.delete(key);\n      cache.set(key, val);\n      return val;\n    },\n    put(key, value) {\n      if (cache.has(key)) {\n        cache.delete(key);\n      } else if (cache.size >= capacity) {\n        const oldestKey = cache.keys().next().value;\n        cache.delete(oldestKey);\n      }\n      cache.set(key, value);\n    }\n  };\n}`,
      testCases: [
        {
          input: 'put(1, 10), put(2, 20), get(1), put(3, 30)',
          expected: 'get(2) returns -1, get(1) returns 10, get(3) returns 30',
          description: 'Key 2 is evicted as least recently used after key 1 is accessed.',
        },
        {
          input: 'capacity = 1, put(1, 100), put(2, 200)',
          expected: 'get(1) returns -1, get(2) returns 200',
          description: 'Capacity 1 evicts existing key on next insertion.',
        },
        {
          input: 'get(99)',
          expected: 'returns -1 for non-existent key',
          description: 'Missing keys return -1.',
        },
      ],
    },
  },
  {
    id: 'algorithms-data-structures',
    title: 'Algorithms & Computational Thinking Specialist Certification',
    category: 'Computer Science',
    description:
      'Validate your analytical problem-solving with rigorous assessments on Big-O complexity, graphs, hash collisions, dynamic programming, and recursion.',
    timeLimitMinutes: 20,
    passingScorePct: 75,
    badgeIcon: 'Award',
    badgeColor: 'emerald',
    competencies: [
      'Asymptotic Time & Space Complexity Analysis',
      'Dynamic Programming & Optimal Substructure',
      'Graph Traversals (BFS, DFS, Dijkstra)',
      'Tree Balancing & Binary Search Properties',
      'Sorting & Searching Invariants',
    ],
    questions: [
      {
        id: 'algo-1',
        topic: 'Complexity',
        prompt:
          'What is the worst-case time complexity of QuickSort when a naive first-element pivot selection is applied to an already sorted array?',
        options: ['O(N log N)', 'O(N^2)', 'O(N)', 'O(log N)'],
        correctIndex: 1,
        explanation:
          'When the array is already sorted and the first element is selected as pivot, partitions are maximally unbalanced (0 and N-1 elements), resulting in O(N^2) recursive depth.',
      },
      {
        id: 'algo-2',
        topic: 'Hash Maps',
        prompt:
          'In a hash table using separate chaining, what happens to lookup performance when the load factor increases significantly beyond 1.0 without rehashing?',
        options: [
          'Memory allocation crashes immediately.',
          'Average lookup time degrades from O(1) toward O(N) as bucket chains grow longer.',
          'Hash codes become negative automatically.',
          'Lookup remains strictly O(1) regardless of load factor.',
        ],
        correctIndex: 1,
        explanation:
          'When many keys hash to the same bucket without capacity expansion (rehashing), linear traversal of bucket collision linked lists degrades performance toward O(N).',
      },
      {
        id: 'algo-3',
        topic: 'Dynamic Programming',
        prompt:
          'What two core attributes determine whether a problem can be solved effectively using Dynamic Programming?',
        options: [
          'Linear indexing and sorted inputs.',
          'Optimal substructure and overlapping subproblems.',
          'Greedy choices and deterministic hashing.',
          'Binary branching and leaf node pruning.',
        ],
        correctIndex: 1,
        explanation:
          'Dynamic programming applies when the optimal solution can be constructed from optimal solutions to subproblems (optimal substructure) and the same subproblems are solved repeatedly (overlapping subproblems).',
      },
      {
        id: 'algo-4',
        topic: 'Trees',
        prompt:
          'In an AVL Tree or Red-Black Tree, what invariant is preserved upon insertions or deletions?',
        options: [
          'All nodes must have exactly two children.',
          'The height of the tree remains bounded to O(log N) through balancing rotations.',
          'Keys are ordered in descending sequence from root to leaves.',
          'The tree must be completely filled at every level.',
        ],
        correctIndex: 1,
        explanation:
          'Self-balancing binary search trees enforce height bounds through tree rotations, ensuring that search, insertion, and deletion operations remain guaranteed O(log N) worst-case.',
      },
      {
        id: 'algo-5',
        topic: 'Graphs',
        prompt:
          'Which algorithm is guaranteed to find the shortest path in an unweighted directed or undirected graph?',
        options: [
          'Depth-First Search (DFS)',
          'Breadth-First Search (BFS)',
          'Kruskal’s Minimum Spanning Tree Algorithm',
          'Floyd-Warshall All-Pairs Algorithm only',
        ],
        correctIndex: 1,
        explanation:
          'Because BFS explores vertices level by level radiating outward from the source, the first time a vertex is reached corresponds to the minimum number of edges (shortest path in unweighted graphs).',
      },
      {
        id: 'algo-6',
        topic: 'Bit Manipulation',
        prompt:
          'What does the expression `(n & (n - 1)) === 0` evaluate to for any positive integer `n`?',
        options: [
          'Checks if n is an odd number.',
          'Checks if n is a power of 2.',
          'Computes the square root of n.',
          'Checks if n is divisible by 3.',
        ],
        correctIndex: 1,
        explanation:
          'Subtracting 1 from a power of 2 flips all bits up to the single set bit. A bitwise AND between n and n-1 therefore clears the only set bit, yielding 0.',
      },
    ],
    challenge: {
      id: 'algo-challenge-water',
      title: 'Trapping Rainwater Container Problem',
      problemStatement:
        'Given `height` array representing an elevation map where the width of each bar is 1, compute how much water it can trap after raining.',
      language: 'javascript',
      starterCode: `function trapRainWater(height) {\n  let left = 0, right = height.length - 1;\n  let leftMax = 0, rightMax = 0;\n  let trapped = 0;\n  while (left < right) {\n    if (height[left] < height[right]) {\n      if (height[left] >= leftMax) {\n        leftMax = height[left];\n      } else {\n        trapped += leftMax - height[left];\n      }\n      left++;\n    } else {\n      if (height[right] >= rightMax) {\n        rightMax = height[right];\n      } else {\n        trapped += rightMax - height[right];\n      }\n      right--;\n    }\n  }\n  return trapped;\n}`,
      testCases: [
        {
          input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]',
          expected: '6',
          description: 'Standard multi-basin elevation profile traps 6 units of water.',
        },
        {
          input: 'height = [4,2,0,3,2,5]',
          expected: '9',
          description: 'Deep canyon traps 9 units between boundary walls.',
        },
        {
          input: 'height = [1,2,3,4,5]',
          expected: '0',
          description: 'Monotonically increasing terrain cannot trap any water.',
        },
      ],
    },
  },
  {
    id: 'python-systems-architect',
    title: 'Python Software Systems Architect Certification',
    category: 'Backend & Systems',
    description:
      'Demonstrate deep proficiency in Pythonic architecture, decorators, generators, memory management, concurrent processing, and scalable design patterns.',
    timeLimitMinutes: 20,
    passingScorePct: 75,
    badgeIcon: 'Compass',
    badgeColor: 'amber',
    competencies: [
      'Pythonic Idioms & Dunder Methods',
      'Generators, Iterators & Memory Streaming',
      'Context Managers & Resource Cleanup',
      'Concurrency: asyncio vs Multiprocessing vs Threading',
      'Object-Oriented Design & Encapsulation',
    ],
    questions: [
      {
        id: 'py-1',
        topic: 'Concurrency',
        prompt:
          'How does the Global Interpreter Lock (GIL) in standard CPython influence multithreaded CPU-bound tasks vs I/O-bound tasks?',
        options: [
          'It speeds up CPU-bound tasks by parallelizing bytecode across all cores.',
          'It restricts CPU-bound execution to one thread at a time, whereas I/O-bound tasks release the GIL during network/disk waits.',
          'It has no effect on threads; it only applies to async functions.',
          'It prevents multiple processes from accessing the operating system filesystem.',
        ],
        correctIndex: 1,
        explanation:
          'CPython’s GIL allows only one native thread to execute Python bytecode at once. While CPU-bound threads fight for the lock, I/O operations release the GIL so other threads can run concurrently.',
      },
      {
        id: 'py-2',
        topic: 'Generators',
        prompt:
          'What is the fundamental architectural advantage of using `yield` in a generator function instead of returning a list?',
        options: [
          'Generators run in a separate background thread automatically.',
          'Generators produce items lazily on demand with O(1) memory consumption rather than materializing the full dataset in RAM.',
          'Generators are faster at random indexing than lists.',
          'Yield prevents any exceptions from being thrown inside loops.',
        ],
        correctIndex: 1,
        explanation:
          'Generators evaluate on the fly (lazy evaluation), maintaining their execution state between calls. This allows processing massive files or unbounded streams with minimal constant memory.',
      },
      {
        id: 'py-3',
        topic: 'Decorators',
        prompt:
          'Why is `functools.wraps` recommended when authoring custom Python decorators?',
        options: [
          'To prevent the decorated function from executing asynchronously.',
          'To preserve the original function’s metadata (__name__, __doc__, type annotations) on the wrapper.',
          'To bypass argument validation checks.',
          'To force the wrapper function to be static.',
        ],
        correctIndex: 1,
        explanation:
          'Without @functools.wraps, introspection tools and documentation generators will see the wrapper’s name and docstring instead of the original wrapped function.',
      },
      {
        id: 'py-4',
        topic: 'Memory Management',
        prompt:
          'How does Python detect and reclaim cyclic reference chains (e.g., Object A references Object B, and Object B references Object A)?',
        options: [
          'CPython crashes with an OutOfMemoryError when cycles occur.',
          'Through generational cyclical garbage collection running alongside reference counting.',
          'Cycles are automatically resolved by the operating system kernel.',
          'Python uses strict compile-time borrow checking like Rust.',
        ],
        correctIndex: 1,
        explanation:
          'While immediate reference counting handles objects whose counts drop to zero, cyclic dependencies with non-zero reference counts are identified and collected by CPython’s cyclic generational garbage collector.',
      },
      {
        id: 'py-5',
        topic: 'Context Managers',
        prompt:
          'Which special dunder methods must a class implement to be compatible with Python’s `with` statement?',
        options: [
          '__start__ and __stop__',
          '__enter__ and __exit__',
          '__open__ and __close__',
          '__init__ and __del__',
        ],
        correctIndex: 1,
        explanation:
          'The context manager protocol requires `__enter__` to acquire the resource and `__exit__` to handle cleanup and optional exception suppression.',
      },
      {
        id: 'py-6',
        topic: 'Asyncio',
        prompt:
          'In Python asyncio, what happens if a synchronous blocking call (like `time.sleep(5)`) is executed inside an `async def` coroutine?',
        options: [
          'asyncio converts it into a non-blocking coroutine automatically.',
          'It blocks the entire event loop thread, freezing all concurrent coroutines for 5 seconds.',
          'It spawns a new OS process transparently.',
          'The Python interpreter raises a BlockingCallWarning and continues.',
        ],
        correctIndex: 1,
        explanation:
          'Because the asyncio event loop runs on a single thread, any blocking synchronous call stops the loop from advancing other pending tasks. Non-blocking `asyncio.sleep` or `run_in_executor` should be used.',
      },
    ],
    challenge: {
      id: 'py-challenge-flatten',
      title: 'Nested Dictionary Key Flattener',
      problemStatement:
        'Write a function `flatten_dictionary(d, parent_key="", sep=".")` that takes an arbitrarily nested dictionary and returns a flattened dictionary where keys are concatenated using `sep`.',
      language: 'python',
      starterCode: `def flatten_dictionary(d, parent_key="", sep="."):\n    items = []\n    for k, v in d.items():\n        new_key = f"{parent_key}{sep}{k}" if parent_key else k\n        if isinstance(v, dict):\n            items.extend(flatten_dictionary(v, new_key, sep=sep).items())\n        else:\n            items.append((new_key, v))\n    return dict(items)`,
      testCases: [
        {
          input: '{"user": {"profile": {"name": "Alex"}}, "active": True}',
          expected: '{"user.profile.name": "Alex", "active": True}',
          description: 'Deep nested objects flatten with dot separator.',
        },
        {
          input: '{"a": 1, "b": {"c": 2}}',
          expected: '{"a": 1, "b.c": 2}',
          description: 'Single level nesting flattens correctly.',
        },
      ],
    },
  },
  {
    id: 'database-cloud-storage',
    title: 'Database Design & Cloud Data Specialist Certification',
    category: 'Data & Databases',
    description:
      'Validate your command over SQL optimization, indexing structures (B-Tree vs Hash), transaction ACID guarantees, and NoSQL document modeling.',
    timeLimitMinutes: 20,
    passingScorePct: 75,
    badgeIcon: 'FlaskConical',
    badgeColor: 'violet',
    competencies: [
      'Relational ACID & Transaction Isolation Levels',
      'B-Tree Index Design & Composite Key Order',
      'NoSQL Document Modeling vs Relational Normalization',
      'Query Optimization & Execution Plan Analysis (EXPLAIN)',
      'Data Integrity, Foreign Keys & Constraints',
    ],
    questions: [
      {
        id: 'db-1',
        topic: 'Transactions',
        prompt:
          'In SQL transaction isolation, what anomaly does the "Serializable" isolation level prevent that "Repeatable Read" does not in standard ANSI SQL?',
        options: [
          'Dirty Reads (reading uncommitted writes).',
          'Non-Repeatable Reads (row values changing between reads).',
          'Phantom Reads (new rows matching range predicates appearing between reads).',
          'Database deadlocks.',
        ],
        correctIndex: 2,
        explanation:
          'Serializable isolation prevents phantom reads by locking or versioning predicate ranges, ensuring that another transaction cannot insert new matching rows into the range before commit.',
      },
      {
        id: 'db-2',
        topic: 'Indexing',
        prompt:
          'If a composite B-Tree index is created on `(user_id, status, created_at)`, which query CANNOT take advantage of this index efficiently?',
        options: [
          'WHERE user_id = 42 AND status = "active"',
          'WHERE user_id = 42',
          'WHERE status = "active" AND created_at > NOW()',
          'WHERE user_id = 42 AND status = "active" ORDER BY created_at',
        ],
        correctIndex: 2,
        explanation:
          'B-Trees follow the "leftmost prefix" rule. A query filtering only on `status` and `created_at` skips the first leading column (`user_id`), preventing efficient tree traversal index lookup.',
      },
      {
        id: 'db-3',
        topic: 'Normalization',
        prompt:
          'What requirement distinguishes Third Normal Form (3NF) from Second Normal Form (2NF)?',
        options: [
          'Eliminating repeating groups and arrays.',
          'Ensuring every non-prime attribute is fully functionally dependent on the entire primary key.',
          'Ensuring no non-prime attribute is transitively dependent on the primary key (no transitive dependencies).',
          'Denormalizing all foreign keys into JSON columns.',
        ],
        correctIndex: 2,
        explanation:
          '3NF requires that the relation is in 2NF and that no non-key column depends on another non-key column (transitive dependency: X -> Y -> Z).',
      },
      {
        id: 'db-4',
        topic: 'NoSQL Modeling',
        prompt:
          'When designing Firestore or MongoDB collections, when is subcollection/reference embedding preferred over document array embedding?',
        options: [
          'When data is strictly read-only and never updated.',
          'When the child data set is unbounded or expected to grow past the document size limit (e.g. 1MB in Firestore).',
          'When queries require full-text search.',
          'Array embedding is always preferred under all circumstances.',
        ],
        correctIndex: 1,
        explanation:
          'Embedding arrays inside a single document risks hitting document size limits and causes costly write amplification on large arrays. Unbounded or high-velocity collections should be stored in separate documents or subcollections.',
      },
      {
        id: 'db-5',
        topic: 'Query Plans',
        prompt:
          'What does an "Index Scan" followed by a high number of "Heap Fetches" indicate in an EXPLAIN ANALYZE report?',
        options: [
          'The database cannot connect to disk storage.',
          'The index found the relevant row pointers, but the query needed columns not present in the index, requiring secondary disk page reads for each row.',
          'The table has zero rows.',
          'The query optimizer converted the query into a full table scan.',
        ],
        correctIndex: 1,
        explanation:
          'When an index is not a "covering index" (it does not include all requested SELECT columns), the database must fetch the remaining data pages from the heap (table storage).',
      },
      {
        id: 'db-6',
        topic: 'ACID Guarantees',
        prompt:
          'What does the "D" (Durability) in ACID guarantee even during an unexpected server power outage immediately following a committed transaction?',
        options: [
          'All table constraints are rechecked automatically.',
          'Committed data changes have been written to non-volatile storage (via write-ahead logs / WAL) and will survive a crash.',
          'The database will duplicate all data to a secondary cloud region within 1 millisecond.',
          'Every client request receives a cryptographically signed receipt.',
        ],
        correctIndex: 1,
        explanation:
          'Durability guarantees that once a transaction has committed, its updates are permanently recorded in durable non-volatile storage (such as disk via WAL) and will not be lost if the server crashes.',
      },
    ],
    challenge: {
      id: 'db-challenge-aggregate',
      title: 'In-Memory Group-By Aggregator',
      problemStatement:
        'Write a function `groupByAndAggregate(records, groupKey, aggKey, op)` that groups an array of objects by `groupKey` and aggregates `aggKey` using `op` ("sum" | "avg" | "count").',
      language: 'javascript',
      starterCode: `function groupByAndAggregate(records, groupKey, aggKey, op) {\n  const groups = new Map();\n  for (const r of records) {\n    const k = r[groupKey];\n    if (!groups.has(k)) groups.set(k, []);\n    groups.get(k).push(r[aggKey]);\n  }\n  const result = {};\n  for (const [k, vals] of groups.entries()) {\n    if (op === "count") {\n      result[k] = vals.length;\n    } else if (op === "sum") {\n      result[k] = vals.reduce((s, v) => s + Number(v), 0);\n    } else if (op === "avg") {\n      result[k] = vals.reduce((s, v) => s + Number(v), 0) / (vals.length || 1);\n    }\n  }\n  return result;\n}`,
      testCases: [
        {
          input: 'records = [{ dept: "Engineering", salary: 100 }, { dept: "Engineering", salary: 120 }, { dept: "Sales", salary: 80 }], op = "avg"',
          expected: '{"Engineering": 110, "Sales": 80}',
          description: 'Averages grouped by department correctly.',
        },
        {
          input: 'op = "count"',
          expected: '{"Engineering": 2, "Sales": 1}',
          description: 'Counts occurrences per group.',
        },
      ],
    },
  },
];
