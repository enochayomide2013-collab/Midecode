import type { CapstoneExam } from '../types/mideocode';

export const CAPSTONE_EXAMS: CapstoneExam[] = [
  // =========================================================================
  // 1. FULL-STACK JAVASCRIPT & REACT ENGINEER CERTIFICATION
  // =========================================================================
  {
    id: 'fullstack-js-react',
    title: 'Full-Stack JavaScript & React Engineer Certification',
    category: 'Web Engineering',
    description:
      'Prove your mastery of React lifecycle, state architecture, asynchronous JavaScript event loops, TypeScript safety, web security, and bug remediation across 25 theory questions and 2 code-correction labs.',
    timeLimitMinutes: 45,
    passingScorePct: 75,
    badgeIcon: 'Code2',
    badgeColor: 'blue',
    competencies: [
      'React Hooks, Lifecycle & Reconciliation',
      'Asynchronous Event Loops & Promises',
      'TypeScript Type Narrowing & Generics',
      'Web Security, XSS & CSRF Mitigation',
      'Debugging & State Immutability Patterns',
    ],
    questions: [
      {
        id: 'fs-1',
        topic: 'React Hooks',
        prompt:
          'Why should functions or values referenced inside useEffect be included in its dependency array (or memoized with useCallback)?',
        options: [
          'To force React to rebuild the entire DOM tree on every animation frame.',
          'To prevent stale closures from referencing outdated props or state values across renders.',
          'To trigger immediate garbage collection of unused child components.',
          'JavaScript throws a runtime SyntaxError if the dependency array is incomplete.',
        ],
        correctIndex: 1,
        explanation:
          'Omitting changing values from useEffect dependencies causes stale closures where the effect continues reading variables captured from an earlier render.',
      },
      {
        id: 'fs-2',
        topic: 'JavaScript Concurrency',
        prompt:
          'What is the execution order of Promise microtasks versus setTimeout macrotasks when the call stack becomes empty?',
        options: [
          'All macrotasks execute before any microtasks run.',
          'The microtask queue drains completely immediately after the call stack clears, before the next macrotask runs.',
          'Microtasks and macrotasks strictly alternate one-for-one.',
          'Microtasks execute only after requestAnimationFrame completes.',
        ],
        correctIndex: 1,
        explanation:
          'After each task finishes and the call stack empties, the event loop processes all pending microtasks before dequeuing the next macrotask.',
      },
      {
        id: 'fs-3',
        topic: 'Security Architecture',
        prompt:
          'Which defense reliably mitigates Cross-Site Scripting (XSS) when rendering user-authored rich HTML content?',
        options: [
          'Encoding strings into Base64 and assigning directly to innerHTML.',
          'Passing raw strings into dangerouslySetInnerHTML without escaping.',
          'Sanitizing markup with a strict allowlist DOM sanitizer (e.g., DOMPurify) before rendering.',
          'Storing user input in sessionStorage instead of React state.',
        ],
        correctIndex: 2,
        explanation:
          'An allowlist HTML sanitizer parses the DOM tree and strips executable script tags, inline event handlers, and dangerous URI schemes.',
      },
      {
        id: 'fs-4',
        topic: 'State Management',
        prompt:
          'What is the main architectural advantage of useReducer over multiple useState hooks for complex interdependent state?',
        options: [
          'useReducer skips React re-renders automatically.',
          'It centralizes state transitions into pure, deterministic, easily testable action handlers.',
          'It automatically syncs state to localStorage.',
          'It runs state updates on a background Web Worker.',
        ],
        correctIndex: 1,
        explanation:
          'Reducers decouple what happened (actions) from how state updates (pure reducer function), preventing invalid intermediate state combinations.',
      },
      {
        id: 'fs-5',
        topic: 'TypeScript',
        prompt:
          'How does TypeScript enforce stricter safety on the "unknown" type compared to "any"?',
        options: [
          'unknown permits arbitrary property access without type checks.',
          'unknown cannot hold primitive values.',
          'unknown requires explicit type narrowing (type guards) before properties or methods can be accessed.',
          'unknown is erased at runtime while any is preserved.',
        ],
        correctIndex: 2,
        explanation:
          'unknown accepts any value on assignment, but TypeScript forbids operating on it until narrowed via typeof, instanceof, or custom type guards.',
      },
      {
        id: 'fs-6',
        topic: 'Performance',
        prompt:
          'When is useMemo genuinely beneficial inside a React component?',
        options: [
          'Around every arithmetic operation and string concatenation.',
          'When a calculation is computationally expensive or when preserving object reference identity prevents unnecessary memoized child re-renders.',
          'Only inside class component render methods.',
          'Whenever calling fetch inside a click handler.',
        ],
        correctIndex: 1,
        explanation:
          'useMemo adds comparison and memory overhead, so it shines for heavy derived computations or stabilizing referential equality passed to React.memo children.',
      },
      {
        id: 'fs-7',
        topic: 'React Keys',
        prompt:
          'Why is using an array index as the React "key" prop problematic in lists that reorder, insert, or delete items?',
        options: [
          'React forbids numeric keys in JSX.',
          'Index keys couple component state and DOM nodes to position rather than item identity, causing misapplied state after mutations.',
          'Array indices always cause infinite render loops.',
          'Keys are sent to the backend database during hydration.',
        ],
        correctIndex: 1,
        explanation:
          'When items shift positions, index keys stay identical for different data items, leading React reconciliation to reuse the wrong DOM state (e.g., input focus/values).',
      },
      {
        id: 'fs-8',
        topic: 'JavaScript Closures',
        prompt:
          'In a loop declared with `var i = 0; i < 3; i++` scheduling `setTimeout(() => console.log(i), 0)`, what gets logged and why?',
        options: [
          '0, 1, 2 because setTimeout copies primitives immediately.',
          '3, 3, 3 because `var` is function-scoped and all callbacks share the same final binding of `i`.',
          'undefined, undefined, undefined because `var` is hoisted as null.',
          'ReferenceError because `i` leaves scope.',
        ],
        correctIndex: 1,
        explanation:
          '`var` creates one shared variable across loop iterations; by the time timeouts run, the loop has finished and `i` equals 3. Using `let` creates a fresh per-iteration binding.',
      },
      {
        id: 'fs-9',
        topic: 'Promise Combinators',
        prompt:
          'Which Promise combinator waits for all promises to settle (fulfilled or rejected) and returns each promise’s outcome object?',
        options: ['Promise.all', 'Promise.race', 'Promise.allSettled', 'Promise.any'],
        correctIndex: 2,
        explanation:
          'Promise.allSettled never short-circuits on rejection and resolves with an array of `{ status: "fulfilled" | "rejected", value | reason }` descriptors.',
      },
      {
        id: 'fs-10',
        topic: 'React Cleanup',
        prompt:
          'What happens if a useEffect registers a `window.addEventListener` or `setInterval` without returning a cleanup function?',
        options: [
          'React automatically removes listeners when dependencies change.',
          'Duplicate listeners/timers accumulate across re-renders and persist after unmount, causing memory leaks and stale updates.',
          'The browser throws a SecurityError.',
          'Nothing happens unless StrictMode is disabled.',
        ],
        correctIndex: 1,
        explanation:
          'Returning a cleanup function lets React unsubscribe timers, sockets, and DOM listeners before re-running the effect or unmounting the component.',
      },
      {
        id: 'fs-11',
        topic: 'HTTP & Cookies',
        prompt:
          'Which cookie attribute prevents client-side JavaScript (`document.cookie`) from reading an authentication session cookie?',
        options: ['Secure', 'HttpOnly', 'SameSite=Lax', 'Max-Age'],
        correctIndex: 1,
        explanation:
          'HttpOnly instructs browsers to attach the cookie only to HTTP requests and hide it completely from `document.cookie`, shielding session tokens from XSS theft.',
      },
      {
        id: 'fs-12',
        topic: 'CSRF Protection',
        prompt:
          'Which SameSite cookie policy blocks cookies from being sent on cross-site POST requests while still sending them on top-level GET navigations?',
        options: ['SameSite=None', 'SameSite=Lax', 'SameSite=Open', 'SameSite=Cross'],
        correctIndex: 1,
        explanation:
          'SameSite=Lax withholds cookies on cross-origin subrequests and POST forms while allowing safe top-level link navigations.',
      },
      {
        id: 'fs-13',
        topic: 'React Refs',
        prompt:
          'How does mutating `ref.current` produced by `useRef` differ from calling a `useState` setter?',
        options: [
          'Mutating `ref.current` triggers an asynchronous full re-render.',
          'Mutating `ref.current` updates a persistent mutable container synchronously without scheduling a component re-render.',
          'useRef resets to initialValue on every render.',
          'useRef values can only hold DOM elements, never numbers or timers.',
        ],
        correctIndex: 1,
        explanation:
          'Refs persist across renders and allow synchronous mutation without re-rendering, ideal for DOM nodes, timer IDs, and previous value tracking.',
      },
      {
        id: 'fs-14',
        topic: 'Immutability',
        prompt:
          'Why does mutating an existing array in React state (`items.push(x); setItems(items)`) typically fail to update the UI?',
        options: [
          'Array.prototype.push is asynchronous.',
          'React uses `Object.is` reference comparison and sees the exact same array reference, bailing out of the re-render.',
          'setItems freezes arrays in strict mode.',
          'Push deletes existing elements during reconciliation.',
        ],
        correctIndex: 1,
        explanation:
          'React compares previous and next state by reference identity (`Object.is`). Returning a new array (`[...items, x]`) signals that state changed.',
      },
      {
        id: 'fs-15',
        topic: 'Web Storage',
        prompt:
          'What is the key behavioral difference between `localStorage` and `sessionStorage`?',
        options: [
          'localStorage is encrypted automatically whereas sessionStorage is plaintext.',
          'localStorage persists across browser restarts across all same-origin tabs, while sessionStorage clears when its specific tab/window closes.',
          'sessionStorage is accessible directly from backend Express routes.',
          'localStorage only supports numbers.',
        ],
        correctIndex: 1,
        explanation:
          'Both share the same synchronous origin-scoped API, but sessionStorage lifetime is bound to the single top-level browsing context (tab).',
      },
      {
        id: 'fs-16',
        topic: 'TypeScript Discriminated Unions',
        prompt:
          'What makes a TypeScript union type a "discriminated union"?',
        options: [
          'Every member extends Error.',
          'Every member shares a common literal property (e.g., `status: "loading" | "success" | "error"`) enabling exhaustive switch narrowing.',
          'It contains at least one `any` member.',
          'It uses runtime decorators on class fields.',
        ],
        correctIndex: 1,
        explanation:
          'A shared literal discriminant tag allows TypeScript control-flow analysis to narrow the exact member fields automatically.',
      },
      {
        id: 'fs-17',
        topic: 'REST API Semantics',
        prompt:
          'Which HTTP status code is most appropriate when a client submits malformed JSON or fails field validation on a POST request?',
        options: ['200 OK', '400 Bad Request (or 422 Unprocessable Entity)', '401 Unauthorized', '503 Service Unavailable'],
        correctIndex: 1,
        explanation:
          '400 (or 422 for semantic schema validation) communicates a client input error, whereas 401 indicates missing/invalid authentication and 5xx indicates server failure.',
      },
      {
        id: 'fs-18',
        topic: 'CORS',
        prompt:
          'When does a browser issue an automatic HTTP `OPTIONS` preflight request before a `fetch()` call?',
        options: [
          'Before every GET request to the same origin.',
          'On cross-origin requests that use non-simple methods (like PUT/DELETE) or custom headers (like Authorization or application/json Content-Type).',
          'Only when HTTPS certificates expire.',
          'Whenever cookies are absent.',
        ],
        correctIndex: 1,
        explanation:
          'Cross-origin requests outside the "simple request" safelist trigger an OPTIONS preflight asking the server for `Access-Control-Allow-*` permission.',
      },
      {
        id: 'fs-19',
        topic: 'JavaScript Prototypes & This',
        prompt:
          'How does an arrow function determine its `this` binding compared to a regular `function` declaration?',
        options: [
          'Arrow functions bind `this` dynamically to whichever object invokes them.',
          'Arrow functions capture `this` lexically from their enclosing scope at creation time.',
          'Arrow functions always set `this` to `null`.',
          'Arrow functions create a new `this` on `.bind()` calls.',
        ],
        correctIndex: 1,
        explanation:
          'Arrow functions have no own `this` binding and inherit `this` lexically from the surrounding scope, unaffected by `.call`, `.apply`, or `.bind`.',
      },
      {
        id: 'fs-20',
        topic: 'React Error Boundaries',
        prompt:
          'Which errors are NOT caught by a React Error Boundary component?',
        options: [
          'Errors thrown inside child component render methods.',
          'Errors thrown inside lifecycle methods of descendant components.',
          'Errors thrown asynchronously inside event handlers (`onClick`), `setTimeout`, or unresolved Promises.',
          'Errors thrown inside child constructors.',
        ],
        correctIndex: 2,
        explanation:
          'Error Boundaries catch rendering and commit-phase errors; asynchronous callbacks and event handlers require `try/catch` or promise `.catch()`.',
      },
      {
        id: 'fs-21',
        topic: 'AbortController',
        prompt:
          'What is the purpose of passing an `AbortController.signal` to `fetch()` inside a React search effect?',
        options: [
          'To compress JSON payloads with gzip.',
          'To cancel stale in-flight requests when a newer query fires or the component unmounts, preventing race conditions.',
          'To bypass CORS headers.',
          'To retry failed requests exponentially.',
        ],
        correctIndex: 1,
        explanation:
          'Canceling superseded requests prevents slower earlier responses from overwriting newer search results (race conditions).',
      },
      {
        id: 'fs-22',
        topic: 'JavaScript Equality',
        prompt:
          'Why is `===` preferred over `==` in production JavaScript applications?',
        options: [
          '`==` cannot compare strings.',
          '`===` compares both value and type without implicit type coercion surprises (such as `"" == 0` being true).',
          '`===` performs deep structural object equality.',
          '`==` throws an error on `null` and `undefined`.',
        ],
        correctIndex: 1,
        explanation:
          'Strict equality (`===`) avoids JavaScript’s coercive abstract equality rules that treat `0 == ""`, `false == "0"`, etc. as true.',
      },
      {
        id: 'fs-23',
        topic: 'Bundle Optimization',
        prompt:
          'What does `React.lazy()` combined with `<Suspense>` accomplish in a large single-page application?',
        options: [
          'Automatically converts JSX into WebAssembly.',
          'Enables route/component-level code splitting so heavy chunks download only when needed.',
          'Prevents CSS stylesheets from loading.',
          'Caches API responses inside IndexedDB.',
        ],
        correctIndex: 1,
        explanation:
          'Dynamic `import()` via `React.lazy` splits bundles into on-demand chunks, reducing initial JavaScript parse and download time.',
      },
      {
        id: 'fs-24',
        topic: 'DOM Event Delegation',
        prompt:
          'How does event delegation improve performance when rendering a table with 2,000 interactive rows?',
        options: [
          'It disables event bubbling completely.',
          'A single listener attached to a parent container intercepts bubbled events via `event.target`, saving thousands of individual listener allocations.',
          'It moves click handlers to CSS pseudo-elements.',
          'It runs DOM updates outside the main thread.',
        ],
        correctIndex: 1,
        explanation:
          'Leveraging event bubbling reduces memory footprint and avoids attaching/detaching listeners as rows mount or unmount.',
      },
      {
        id: 'fs-25',
        topic: 'Accessibility (a11y)',
        prompt:
          'Why should interactive controls use native `<button>` elements instead of `<div onClick={...}>`?',
        options: [
          'Native buttons automatically execute asynchronously.',
          'Native `<button>` provides built-in keyboard focusability (Tab), Enter/Space activation, disabled semantics, and screen-reader roles out of the box.',
          '`<div>` elements do not support CSS hover styles.',
          'React refuses to attach onClick to `<div>`.',
        ],
        correctIndex: 1,
        explanation:
          'Using semantic `<button>` elements guarantees keyboard accessibility and assistive technology compatibility without reimplementing ARIA and key handlers.',
      },
    ],
    part2Challenge: {
      id: 'fs-part2-lru',
      partLabel: 'Part 2: Debug & Solve Buggy Code',
      title: 'Fix the Broken LRU Cache Simulator',
      problemStatement:
        'Implement `simulateLRUCache(capacity, operations)` where each operation is either `["put", key, value]` or `["get", key]`. The function must return an array containing the integer result of every `"get"` operation (`-1` if missing). Evict the LEAST recently used key when full; both `get` and updating an existing key in `put` count as recent usage.',
      bugSummary:
        'The current code behaves like a FIFO queue instead of an LRU cache and has 3 bugs: (1) `get()` returns the value without refreshing the key to most-recently-used, (2) updating an existing key in `put()` fails to refresh its recency order, and (3) `capacity <= 0` throws or stores entries instead of ignoring writes.',
      language: 'javascript',
      functionName: 'simulateLRUCache',
      starterCode: `function simulateLRUCache(capacity, operations) {
  const cache = new Map();
  const outputs = [];

  for (const op of operations) {
    const type = op[0];
    const key = op[1];

    if (type === "get") {
      if (!cache.has(key)) {
        outputs.push(-1);
      } else {
        // BUG 1: Returns value without refreshing recency order!
        outputs.push(cache.get(key));
      }
    } else if (type === "put") {
      const value = op[2];
      // BUG 2: Missing capacity <= 0 guard!

      if (cache.has(key)) {
        // BUG 3: Updating existing key without deleting/re-inserting keeps stale order!
        cache.set(key, value);
      } else {
        if (cache.size >= capacity) {
          const oldestKey = cache.keys().next().value;
          cache.delete(oldestKey);
        }
        cache.set(key, value);
      }
    }
  }

  return outputs;
}`,
      testCases: [
        {
          input: 'capacity=2, ops=[put(1,10), put(2,20), get(1), put(3,30), get(2), get(1), get(3)]',
          args: [
            2,
            [
              ['put', 1, 10],
              ['put', 2, 20],
              ['get', 1],
              ['put', 3, 30],
              ['get', 2],
              ['get', 1],
              ['get', 3],
            ],
          ],
          expected: [10, -1, 10, 30],
          expectedLabel: '[10, -1, 10, 30]',
          description: 'get(1) refreshes key 1 so put(3,30) evicts key 2.',
        },
        {
          input: 'capacity=2, ops=[put(1,1), put(2,2), put(1,100), put(3,3), get(2), get(1)]',
          args: [
            2,
            [
              ['put', 1, 1],
              ['put', 2, 2],
              ['put', 1, 100],
              ['put', 3, 3],
              ['get', 2],
              ['get', 1],
            ],
          ],
          expected: [-1, 100],
          expectedLabel: '[-1, 100]',
          description: 'Updating existing key 1 via put refreshes its recency so key 2 is evicted.',
        },
        {
          input: 'capacity=1, ops=[put(1,5), put(2,10), get(1), get(2)]',
          args: [1, [['put', 1, 5], ['put', 2, 10], ['get', 1], ['get', 2]]],
          expected: [-1, 10],
          expectedLabel: '[-1, 10]',
          description: 'Capacity 1 retains only the latest inserted/used key.',
        },
        {
          input: 'capacity=0, ops=[put(1,10), get(1)]',
          args: [0, [['put', 1, 10], ['get', 1]]],
          expected: [-1],
          expectedLabel: '[-1]',
          description: 'Zero capacity cache stores nothing and returns -1.',
        },
      ],
    },
    part3Challenge: {
      id: 'fs-part3-cart',
      partLabel: 'Part 3: Correct Wrong Code',
      title: 'Fix the Immutable Shopping Cart Merger',
      problemStatement:
        'Correct `mergeCartItems(existingItems, incomingItems)` so it returns a brand-new sorted array (sorted ascending by numeric `id`) without mutating `existingItems` or `incomingItems`. Items sharing the same `id` must sum their `qty` and adopt the latest `price` and `name`. Any item whose resulting `qty <= 0` must be removed.',
      bugSummary:
        'The starter implementation has 4 bugs: (1) mutates existingItems in-place, (2) overwrites qty instead of adding quantities together, (3) keeps items with qty <= 0, and (4) returns unsorted items.',
      language: 'javascript',
      functionName: 'mergeCartItems',
      starterCode: `function mergeCartItems(existingItems, incomingItems) {
  // BUG 1: Mutates the input array and objects directly!
  const result = existingItems;

  for (const incoming of incomingItems) {
    const found = result.find((item) => item.id === incoming.id);
    if (found) {
      // BUG 2: Overwrites qty instead of summing!
      found.qty = incoming.qty;
      found.price = incoming.price;
      found.name = incoming.name;
    } else {
      result.push(incoming);
    }
  }

  // BUG 3: Does not filter out items with qty <= 0
  // BUG 4: Does not sort ascending by id
  return result;
}`,
      testCases: [
        {
          input: 'existing=[{id:2,name:"Mouse",price:25,qty:1}], incoming=[{id:1,name:"Pad",price:15,qty:2},{id:2,name:"Mouse",price:22,qty:2}]',
          args: [
            [{ id: 2, name: 'Mouse', price: 25, qty: 1 }],
            [
              { id: 1, name: 'Pad', price: 15, qty: 2 },
              { id: 2, name: 'Mouse', price: 22, qty: 2 },
            ],
          ],
          expected: [
            { id: 1, name: 'Pad', price: 15, qty: 2 },
            { id: 2, name: 'Mouse', price: 22, qty: 3 },
          ],
          expectedLabel: '[{id:1, qty:2}, {id:2, price:22, qty:3}]',
          description: 'Sums matching quantities, updates price, and sorts ascending by id.',
        },
        {
          input: 'Remove item when merged qty <= 0',
          args: [
            [
              { id: 1, name: 'Cable', price: 10, qty: 2 },
              { id: 3, name: 'Hub', price: 40, qty: 1 },
            ],
            [{ id: 1, name: 'Cable', price: 10, qty: -2 }],
          ],
          expected: [{ id: 3, name: 'Hub', price: 40, qty: 1 }],
          expectedLabel: '[{id:3, name:"Hub", price:40, qty:1}]',
          description: 'Drops items whose combined quantity becomes 0 or negative.',
        },
        {
          input: 'Skip incoming item with qty <= 0 when not in cart',
          args: [
            [],
            [
              { id: 5, name: 'Stand', price: 30, qty: 0 },
              { id: 2, name: 'Lamp', price: 20, qty: 1 },
            ],
          ],
          expected: [{ id: 2, name: 'Lamp', price: 20, qty: 1 }],
          expectedLabel: '[{id:2, name:"Lamp", price:20, qty:1}]',
          description: 'Does not add non-positive quantity items.',
        },
        {
          input: 'Verify immutability & numeric id sorting (id 10 after id 2)',
          args: [
            [{ id: 10, name: 'Monitor', price: 200, qty: 1 }],
            [{ id: 2, name: 'Keycap', price: 12, qty: 4 }],
          ],
          expected: [
            { id: 2, name: 'Keycap', price: 12, qty: 4 },
            { id: 10, name: 'Monitor', price: 200, qty: 1 },
          ],
          expectedLabel: '[{id:2...}, {id:10...}]',
          description: 'Uses numeric comparison (a.id - b.id) rather than string sorting.',
        },
      ],
    },
  },

  // =========================================================================
  // 2. ALGORITHMS & COMPUTATIONAL THINKING SPECIALIST CERTIFICATION
  // =========================================================================
  {
    id: 'algorithms-data-structures',
    title: 'Algorithms & Computational Thinking Specialist Certification',
    category: 'Computer Science',
    description:
      'Validate your problem-solving mastery across Big-O complexity, dynamic programming, graph algorithms, trees, heaps, and hands-on algorithm bug fixing.',
    timeLimitMinutes: 45,
    passingScorePct: 75,
    badgeIcon: 'Award',
    badgeColor: 'emerald',
    competencies: [
      'Asymptotic Time & Space Complexity',
      'Dynamic Programming & Memoization',
      'Graph Traversals & Shortest Paths',
      'Balanced Trees, Heaps & Hash Collisions',
      'Two-Pointer & Binary Search Boundary Correction',
    ],
    questions: [
      {
        id: 'algo-1',
        topic: 'Complexity',
        prompt:
          'What is the worst-case time complexity of QuickSort when choosing the first element as pivot on an already sorted array?',
        options: ['O(N log N)', 'O(N^2)', 'O(N)', 'O(log N)'],
        correctIndex: 1,
        explanation:
          'Choosing an extreme pivot on sorted data yields maximally unbalanced partitions (0 and N-1), causing O(N) recursion depth and O(N^2) work.',
      },
      {
        id: 'algo-2',
        topic: 'Hash Maps',
        prompt:
          'In a hash table using separate chaining, what happens to average lookup speed as the load factor grows far above 1.0 without rehashing?',
        options: [
          'Lookup remains strictly O(1).',
          'Lookup degrades toward O(N) as collision chains lengthen.',
          'Hash keys automatically sort themselves.',
          'The hash function begins returning floats.',
        ],
        correctIndex: 1,
        explanation:
          'Longer bucket collision chains force linear scanning inside each bucket, degrading lookups toward O(N).',
      },
      {
        id: 'algo-3',
        topic: 'Dynamic Programming',
        prompt:
          'Which two problem properties make Dynamic Programming effective?',
        options: [
          'Sorted array input and constant memory.',
          'Optimal substructure and overlapping subproblems.',
          'Greedy choice property and zero cycles.',
          'Binary branching and disjoint partitions.',
        ],
        correctIndex: 1,
        explanation:
          'DP combines cached solutions to overlapping subproblems where the global optimum builds from optimal subproblem solutions.',
      },
      {
        id: 'algo-4',
        topic: 'Self-Balancing Trees',
        prompt:
          'What invariant do AVL and Red-Black trees enforce across insertions and deletions?',
        options: [
          'Every internal node has exactly 3 children.',
          'Tree height remains O(log N) via rotations/recoloring.',
          'Leaf values are stored only in an external array.',
          'Keys descend from root to left child.',
        ],
        correctIndex: 1,
        explanation:
          'Height-balancing invariants keep tree height logarithmic in N, guaranteeing O(log N) worst-case search, insert, and delete.',
      },
      {
        id: 'algo-5',
        topic: 'Graphs',
        prompt:
          'Which algorithm guarantees finding the shortest path (fewest edges) from a source vertex in an unweighted graph?',
        options: [
          'Depth-First Search (DFS)',
          'Breadth-First Search (BFS)',
          'Kruskal’s MST',
          'Topological Sort',
        ],
        correctIndex: 1,
        explanation:
          'BFS explores vertices in non-decreasing edge distance from the source, reaching any vertex first via a minimum-edge path.',
      },
      {
        id: 'algo-6',
        topic: 'Bit Manipulation',
        prompt:
          'For a positive integer `n`, what does `(n & (n - 1)) === 0` test?',
        options: [
          'Whether `n` is odd.',
          'Whether `n` is a power of 2.',
          'Whether `n` is prime.',
          'Whether `n` is divisible by 4.',
        ],
        correctIndex: 1,
        explanation:
          'Powers of 2 have exactly one set bit. `n - 1` flips that bit and all lower bits, so `n & (n - 1)` becomes 0 only for powers of 2.',
      },
      {
        id: 'algo-7',
        topic: 'Priority Queues / Heaps',
        prompt:
          'What is the time complexity of finding the K largest elements in an unsorted stream of N items using a Min-Heap of size K?',
        options: ['O(N log N)', 'O(N log K)', 'O(K log N)', 'O(N^2)'],
        correctIndex: 1,
        explanation:
          'Maintaining a min-heap capped at size K performs at most one O(log K) push/pop per item across N items, yielding O(N log K) time and O(K) space.',
      },
      {
        id: 'algo-8',
        topic: 'Merge Sort',
        prompt:
          'What is the worst-case time and auxiliary space complexity of standard top-down Merge Sort on an array of N items?',
        options: [
          'O(N^2) time, O(1) space',
          'O(N log N) time, O(N) auxiliary space',
          'O(N log N) time, O(1) auxiliary space',
          'O(N) time, O(N) space',
        ],
        correctIndex: 1,
        explanation:
          'Merge Sort always splits evenly into log N levels of O(N) merge steps, requiring O(N) temporary buffer space.',
      },
      {
        id: 'algo-9',
        topic: 'Dijkstra’s Algorithm',
        prompt:
          'Under what condition can standard Dijkstra’s algorithm produce an incorrect shortest path?',
        options: [
          'When the graph contains cycles of positive weight.',
          'When the graph contains negative edge weights.',
          'When the graph is undirected.',
          'When nodes have self-loops with positive weight.',
        ],
        correctIndex: 1,
        explanation:
          'Dijkstra greedily finalizes the closest unvisited node assuming future edges cannot reduce path cost, which breaks when negative edges exist (use Bellman-Ford instead).',
      },
      {
        id: 'algo-10',
        topic: 'Topological Sort',
        prompt:
          'Which graph structure is required for a valid topological ordering of vertices to exist?',
        options: [
          'An undirected connected graph.',
          'A Directed Acyclic Graph (DAG).',
          'A complete weighted graph.',
          'A bipartite tree only.',
        ],
        correctIndex: 1,
        explanation:
          'Any directed cycle creates a circular dependency (`A -> B -> A`), making linear ordering impossible; only DAGs admit topological sorts.',
      },
      {
        id: 'algo-11',
        topic: 'Union-Find (DSU)',
        prompt:
          'With both path compression and union by rank/size, what is the amortized time complexity per Disjoint Set Union operation?',
        options: ['O(log N)', 'O(alpha(N)) — effectively constant time', 'O(N)', 'O(sqrt(N))'],
        correctIndex: 1,
        explanation:
          'The inverse Ackermann function alpha(N) grows so slowly that it stays <= 4 for all practical input sizes.',
      },
      {
        id: 'algo-12',
        topic: 'Sliding Window',
        prompt:
          'When finding the longest substring without repeating characters, why does a sliding window run in O(N) rather than O(N^2)?',
        options: [
          'Because strings are immutable.',
          'Both left and right pointers move monotonically forward at most N steps each.',
          'It sorts the substring on every step.',
          'Hash sets have O(N) lookup.',
        ],
        correctIndex: 1,
        explanation:
          'Each character enters and exits the window at most once, bounding total pointer movements to 2N.',
      },
      {
        id: 'algo-13',
        topic: 'Binary Search Trees',
        prompt:
          'Which traversal of a Binary Search Tree visits keys in sorted non-decreasing order?',
        options: ['Pre-order', 'In-order', 'Post-order', 'Level-order'],
        correctIndex: 1,
        explanation:
          'In-order traversal visits Left subtree -> Root -> Right subtree, matching the BST invariant `left <= root <= right`.',
      },
      {
        id: 'algo-14',
        topic: 'Tries (Prefix Trees)',
        prompt:
          'What is the lookup time complexity for a word of length L inside a Trie containing W total words?',
        options: ['O(W)', 'O(L)', 'O(W log L)', 'O(L^2)'],
        correctIndex: 1,
        explanation:
          'Trie search traverses one child pointer per character of the query word, independent of how many total words W are stored.',
      },
      {
        id: 'algo-15',
        topic: 'Amortized Analysis',
        prompt:
          'Why is appending to a dynamic array (e.g., JS Array / Python list) O(1) amortized despite occasional O(N) capacity doublings?',
        options: [
          'Operating systems prevent resizing.',
          'Geometric capacity growth (doubling) ensures copy work is spread over O(N) cheap pushes, averaging < 3 writes per append.',
          'Dynamic arrays store pointers in linked lists.',
          'CPU caches skip resizing work.',
        ],
        correctIndex: 1,
        explanation:
          'Doubling capacity at sizes 1, 2, 4, ..., N sums copies to `1 + 2 + ... + N < 2N`, giving O(2N / N) = O(1) amortized cost per insertion.',
      },
      {
        id: 'algo-16',
        topic: 'Monotonic Stack',
        prompt:
          'Which problem pattern is classically solved in O(N) using a Monotonic Stack?',
        options: [
          'Matrix determinant calculation.',
          'Next Greater Element and Largest Rectangle in Histogram.',
          'All-pairs shortest path in dense graphs.',
          'Prime factorization.',
        ],
        correctIndex: 1,
        explanation:
          'A monotonic stack maintains elements in sorted order by popping resolved candidates once, enabling O(N) nearest-greater/smaller queries.',
      },
      {
        id: 'algo-17',
        topic: 'Recursion & Call Stack',
        prompt:
          'In a recursive DFS on a skewed chain tree of N nodes, what is the auxiliary call-stack space complexity?',
        options: ['O(1)', 'O(log N)', 'O(N)', 'O(N^2)'],
        correctIndex: 2,
        explanation:
          'A skewed tree has height N, stacking N activation frames simultaneously before hitting the base case.',
      },
      {
        id: 'algo-18',
        topic: 'Greedy vs DP',
        prompt:
          'Why does a greedy coin-change strategy fail for arbitrary coin denominations like `[1, 3, 4]` with target `6`?',
        options: [
          'Greedy uses too much memory.',
          'Picking the largest coin (`4`) leaves `2` (`4+1+1` = 3 coins), whereas `3+3` achieves optimal 2 coins.',
          'Target 6 cannot be made from `[1, 3, 4]`.',
          'Greedy only works on negative numbers.',
        ],
        correctIndex: 1,
        explanation:
          'Non-canonical coin systems lack the greedy-choice property; DP evaluates all subproblem choices to find `3 + 3 = 2` coins.',
      },
      {
        id: 'algo-19',
        topic: 'Cycle Detection',
        prompt:
          'How much auxiliary memory does Floyd’s Tortoise and Hare algorithm require to detect a cycle in a singly linked list?',
        options: ['O(N)', 'O(log N)', 'O(1)', 'O(N^2)'],
        correctIndex: 2,
        explanation:
          'Using just two pointers (`slow` moving 1 step, `fast` moving 2 steps) uses O(1) extra space.',
      },
      {
        id: 'algo-20',
        topic: 'Stable Sorting',
        prompt:
          'What does it mean for a sorting algorithm (like Merge Sort or TimSort) to be "stable"?',
        options: [
          'It never allocates heap memory.',
          'Elements with equal sort keys preserve their original relative order from the input.',
          'It runs in identical clock time regardless of CPU load.',
          'It can sort cyclic graphs.',
        ],
        correctIndex: 1,
        explanation:
          'Stability preserves secondary ordering when sorting multi-field records (e.g., sorting by name then stably by department).',
      },
      {
        id: 'algo-21',
        topic: 'Two Pointers',
        prompt:
          'Why can finding two numbers summing to a target in an ALREADY SORTED array be done in O(N) time and O(1) space?',
        options: [
          'Sorting builds a binary heap automatically.',
          'Starting pointers at both ends lets us shrink the search window monotonically based on whether `sum < target` or `sum > target`.',
          'Sorted arrays always have prime differences.',
          'Binary search is O(1).',
        ],
        correctIndex: 1,
        explanation:
          'If `left + right < target`, only advancing `left` can increase the sum; if `> target`, only decrementing `right` can decrease it.',
      },
      {
        id: 'algo-22',
        topic: 'Kadane’s Algorithm',
        prompt:
          'In Kadane’s maximum subarray sum algorithm, when should `currentSum` reset to the current element `num`?',
        options: [
          'Whenever `num` is negative.',
          'Whenever extending the previous subarray hurts (`currentSum + num < num`, i.e. `currentSum < 0`).',
          'Every K elements.',
          'Only at array index 0.',
        ],
        correctIndex: 1,
        explanation:
          'A negative running prefix sum decreases any subsequent subarray total, so starting fresh at `num` is strictly better.',
      },
      {
        id: 'algo-23',
        topic: 'Backtracking',
        prompt:
          'Why must a backtracking algorithm undo state mutations (e.g., `path.pop()` or `visited.delete(node)`) after returning from a recursive branch?',
        options: [
          'To clear compiler warnings.',
          'So sibling exploration branches start with a clean state unaffected by previous choices.',
          'To turn recursion into iteration.',
          'Otherwise JavaScript freezes arrays.',
        ],
        correctIndex: 1,
        explanation:
          'Restoring shared state ensures each search branch explores only its valid partial decision tree.',
      },
      {
        id: 'algo-24',
        topic: 'Counting / Radix Sort',
        prompt:
          'How can Counting Sort achieve O(N + K) linear time without violating the Omega(N log N) comparison-sort lower bound?',
        options: [
          'It uses quantum branching.',
          'It is non-comparison-based and indexes directly by integer key value over bounded range K.',
          'It ignores duplicate keys.',
          'It sorts pairs lazily on read.',
        ],
        correctIndex: 1,
        explanation:
          'The Omega(N log N) lower bound applies only to comparison-based sorting; frequency counting avoids element comparisons.',
      },
      {
        id: 'algo-25',
        topic: 'Bitmasking & Subsets',
        prompt:
          'How many total subsets (power set size) exist for a set containing N distinct elements?',
        options: ['N^2', '2^N', 'N!', 'N * log N'],
        correctIndex: 1,
        explanation:
          'Each of the N elements has 2 independent choices (included or excluded), yielding `2^N` subsets.',
      },
    ],
    part2Challenge: {
      id: 'algo-part2-water',
      partLabel: 'Part 2: Debug & Solve Buggy Code',
      title: 'Fix the Broken Trapping Rainwater Solver',
      problemStatement:
        'Given an array `height` of non-negative integers representing an elevation map where the width of each bar is 1, return how much total water is trapped after raining.',
      bugSummary:
        'The starter code has 3 bugs: (1) `right` starts out-of-bounds at `height.length`, (2) the loop condition and pointer comparison `>` trap negative/wrong amounts, and (3) `rightMax` is misinitialized and adds `rightMax - height[left]` instead of `rightMax - height[right]`.',
      language: 'javascript',
      functionName: 'trapRainWater',
      starterCode: `function trapRainWater(height) {
  if (!height || height.length === 0) return 0;

  let left = 0;
  let right = height.length; // BUG 1: Off by one! Should be height.length - 1
  let leftMax = 0;
  let rightMax = height[0]; // BUG 2: Should start at 0
  let trapped = 0;

  while (left < right) {
    // BUG 3: Wrong comparison & wrong side water calculation
    if (height[left] > height[right]) {
      if (height[left] >= leftMax) {
        leftMax = height[left];
      } else {
        trapped += leftMax - height[left];
      }
      left++;
    } else {
      if (height[right] >= rightMax) {
        rightMax = height[right];
      } else {
        trapped += rightMax - height[left]; // BUG: Uses height[left] instead of height[right]
      }
      right--;
    }
  }

  return trapped;
}`,
      testCases: [
        {
          input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]',
          args: [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]],
          expected: 6,
          expectedLabel: '6',
          description: 'Multi-basin elevation profile traps 6 units.',
        },
        {
          input: 'height = [4,2,0,3,2,5]',
          args: [[4, 2, 0, 3, 2, 5]],
          expected: 9,
          expectedLabel: '9',
          description: 'Deep canyon traps 9 units between outer walls.',
        },
        {
          input: 'height = [1,2,3,4,5]',
          args: [[1, 2, 3, 4, 5]],
          expected: 0,
          expectedLabel: '0',
          description: 'Strictly ascending terrain traps 0 units.',
        },
        {
          input: 'height = [3,0,2,0,4]',
          args: [[3, 0, 2, 0, 4]],
          expected: 7,
          expectedLabel: '7',
          description: 'Double basin traps 3 + 1 + 3 = 7 units.',
        },
      ],
    },
    part3Challenge: {
      id: 'algo-part3-bsearch',
      partLabel: 'Part 3: Correct Wrong Code',
      title: 'Fix Binary Search for First Occurrence',
      problemStatement:
        'Given a sorted array of integers `nums` (which may contain duplicates) and an integer `target`, return the FIRST (lowest) index where `target` appears, or `-1` if it does not exist, in O(log N) time.',
      bugSummary:
        'The starter code has 3 bugs: (1) uses `left < right` causing single-element arrays to skip the loop, (2) forgets `Math.floor` when computing `mid`, and (3) returns `mid` immediately instead of continuing left to find the FIRST occurrence.',
      language: 'javascript',
      functionName: 'findFirstOccurrence',
      starterCode: `function findFirstOccurrence(nums, target) {
  let left = 0;
  let right = nums.length - 1;

  // BUG 1: Misses when left === right (e.g. single-element arrays)
  while (left < right) {
    // BUG 2: Floating-point division instead of integer midpoint!
    const mid = (left + right) / 2;

    if (nums[mid] === target) {
      // BUG 3: Returns first hit immediately without checking earlier duplicates!
      return mid;
    } else if (nums[mid] < target) {
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }

  return -1;
}`,
      testCases: [
        {
          input: 'nums = [1,2,2,2,3,4], target = 2',
          args: [[1, 2, 2, 2, 3, 4], 2],
          expected: 1,
          expectedLabel: '1',
          description: 'Returns lowest index (1) when target appears multiple times.',
        },
        {
          input: 'nums = [5,5,5,5,5], target = 5',
          args: [[5, 5, 5, 5, 5], 5],
          expected: 0,
          expectedLabel: '0',
          description: 'All elements equal returns index 0.',
        },
        {
          input: 'nums = [7], target = 7',
          args: [[7], 7],
          expected: 0,
          expectedLabel: '0',
          description: 'Single-element matching array returns 0.',
        },
        {
          input: 'nums = [1,3,5,7,9], target = 6',
          args: [[1, 3, 5, 7, 9], 6],
          expected: -1,
          expectedLabel: '-1',
          description: 'Missing target returns -1.',
        },
      ],
    },
  },

  // =========================================================================
  // 3. PYTHON SOFTWARE SYSTEMS ARCHITECT CERTIFICATION
  // =========================================================================
  {
    id: 'python-systems-architect',
    title: 'Python Software Systems Architect Certification',
    category: 'Backend & Systems',
    description:
      'Demonstrate mastery of Python internals, GIL concurrency, generators, decorators, memory management, asyncio, and hands-on Python bug remediation.',
    timeLimitMinutes: 45,
    passingScorePct: 75,
    badgeIcon: 'Compass',
    badgeColor: 'amber',
    competencies: [
      'Python Data Model, Dunder Protocols & Typing',
      'Generators, Iterators & Lazy Streaming',
      'Concurrency: asyncio vs Multiprocessing vs Threading',
      'Memory Management & Mutable Default Pitfalls',
      'Debugging Recursive & Algorithmic Python Code',
    ],
    questions: [
      {
        id: 'py-1',
        topic: 'Concurrency & GIL',
        prompt:
          'How does the CPython Global Interpreter Lock (GIL) affect multithreaded CPU-bound code versus I/O-bound code?',
        options: [
          'It speeds up CPU-bound threads across all CPU cores.',
          'It limits CPU-bound Python bytecode to one thread at a time, while I/O-bound operations release the GIL during waits.',
          'It disables async/await coroutines.',
          'It blocks multiprocessing from spawning child processes.',
        ],
        correctIndex: 1,
        explanation:
          'Because CPython releases the GIL around blocking socket/disk I/O, threads overlap I/O waits, whereas CPU-bound parallelism requires multiprocessing.',
      },
      {
        id: 'py-2',
        topic: 'Generators',
        prompt:
          'What is the key memory advantage of a generator using `yield` over returning a fully populated `list`?',
        options: [
          'Generators execute inside a separate OS process.',
          'Generators yield items lazily one at a time in O(1) memory instead of materializing all elements in RAM.',
          'Generators support O(1) random indexing.',
          'Generators automatically suppress exceptions.',
        ],
        correctIndex: 1,
        explanation:
          'Generators suspend and resume frame state lazily, making them ideal for huge files and infinite streams.',
      },
      {
        id: 'py-3',
        topic: 'Decorators',
        prompt:
          'Why should `@functools.wraps(func)` always be applied inside custom decorator wrappers?',
        options: [
          'To convert synchronous functions to async.',
          'To copy `__name__`, `__doc__`, and type metadata from the wrapped function onto the wrapper.',
          'To cache return values automatically.',
          'To enforce private visibility.',
        ],
        correctIndex: 1,
        explanation:
          'Without `@functools.wraps`, introspection and doc tools see the wrapper’s identity instead of the original function.',
      },
      {
        id: 'py-4',
        topic: 'Garbage Collection',
        prompt:
          'How does CPython reclaim reference cycles (e.g., `a.ref = b; b.ref = a`) whose reference counts never hit zero?',
        options: [
          'CPython leaks them until interpreter exit.',
          'Through the generational cyclic garbage collector running alongside reference counting.',
          'The OS kernel reclaims them on every function return.',
          'Python forbids circular references at compile time.',
        ],
        correctIndex: 1,
        explanation:
          'Reference counting frees acyclic objects immediately, while CPython’s cyclic GC periodically scans container objects for unreachable cycles.',
      },
      {
        id: 'py-5',
        topic: 'Context Managers',
        prompt:
          'Which two special methods must a class implement to work with Python’s `with` statement?',
        options: ['__start__ and __stop__', '__enter__ and __exit__', '__open__ and __close__', '__init__ and __del__'],
        correctIndex: 1,
        explanation:
          '`__enter__` acquires the resource and `__exit__` guarantees deterministic cleanup even if an exception occurs inside the `with` block.',
      },
      {
        id: 'py-6',
        topic: 'Asyncio',
        prompt:
          'What happens if a synchronous blocking call (`time.sleep(5)`) runs inside an `async def` coroutine?',
        options: [
          'asyncio converts it automatically to non-blocking.',
          'It stalls the single-threaded event loop, freezing all concurrent tasks for 5 seconds.',
          'It raises SyntaxError at import time.',
          'It spawns a daemon thread automatically.',
        ],
        correctIndex: 1,
        explanation:
          'Blocking synchronous calls prevent the event loop from switching coroutines; use `await asyncio.sleep(5)` or `asyncio.to_thread`.',
      },
      {
        id: 'py-7',
        topic: 'Mutable Default Arguments',
        prompt:
          'Why is `def add_item(x, items=[]):` considered an anti-pattern in Python?',
        options: [
          'Lists cannot be empty in Python.',
          'Default argument expressions are evaluated ONCE at function definition time, causing all calls without `items` to share and mutate the same list.',
          'Python raises TypeError on second call.',
          'Empty list defaults slow down CPU execution.',
        ],
        correctIndex: 1,
        explanation:
          'Use `items=None` and initialize `if items is None: items = []` inside the function body so each call receives a fresh list.',
      },
      {
        id: 'py-8',
        topic: 'Equality vs Identity',
        prompt:
          'What is the difference between `a == b` and `a is b` in Python?',
        options: [
          'They are identical.',
          '`==` checks value equality (`__eq__`), while `is` checks whether both variables point to the exact same object in memory (`id(a) == id(b)`).',
          '`is` performs deep structural equality.',
          '`==` works only on numbers.',
        ],
        correctIndex: 1,
        explanation:
          'Always use `is None` / `is not None` for singleton identity checks, and `==` for comparing values.',
      },
      {
        id: 'py-9',
        topic: 'Comprehensions vs Generators',
        prompt:
          'What does `(x * x for x in range(1000000))` create compared to `[x * x for x in range(1000000)]`?',
        options: [
          'A tuple of 1 million integers.',
          'A lazy generator expression consuming O(1) memory rather than eagerly allocating a 1M-item list.',
          'A set with duplicates removed.',
          'A NumPy vectorized array.',
        ],
        correctIndex: 1,
        explanation:
          'Parentheses around a comprehension yield a generator iterator that computes elements on demand.',
      },
      {
        id: 'py-10',
        topic: 'Closures & Late Binding',
        prompt:
          'What happens in `[lambda: i for i in range(3)]` when all 3 lambdas are invoked later?',
        options: [
          'They return `0, 1, 2`.',
          'They all return `2` because closures look up `i` when called, after the loop ends (late binding).',
          'They raise NameError.',
          'They return `None`.',
        ],
        correctIndex: 1,
        explanation:
          'Binding `i` via a default parameter (`lambda i=i: i`) captures each iteration’s value eagerly.',
      },
      {
        id: 'py-11',
        topic: 'Shallow vs Deep Copy',
        prompt:
          'If `b = a.copy()` on a nested dict `a = {"user": {"roles": ["dev"]}}`, what happens when `b["user"]["roles"].append("admin")` executes?',
        options: [
          'Only `b` changes.',
          '`a` ALSO reflects `"admin"` because `.copy()` makes a shallow copy sharing nested mutable container references.',
          'Python raises FrozenDictError.',
          'The nested dictionary is converted to a tuple.',
        ],
        correctIndex: 1,
        explanation:
          'Shallow copies duplicate only the top-level container; nested mutables require `copy.deepcopy()`.',
      },
      {
        id: 'py-12',
        topic: 'Dunder Protocols',
        prompt:
          'Which magic method makes an object usable with Python’s `for x in obj:` iteration protocol or `iter(obj)`?',
        options: ['__call__', '__iter__', '__len__', '__contains__'],
        correctIndex: 1,
        explanation:
          '`__iter__` returns an iterator implementing `__next__`, driving `for` loops and comprehensions.',
      },
      {
        id: 'py-13',
        topic: 'Slots Optimization',
        prompt:
          'What is the primary benefit of defining `__slots__ = ("x", "y")` on a class instantiated millions of times?',
        options: [
          'Enables multiple inheritance.',
          'Eliminates the per-instance `__dict__` hash table, drastically reducing memory overhead and speeding up attribute access.',
          'Automatically makes instances JSON-serializable.',
          'Converts methods into Cython pointers.',
        ],
        correctIndex: 1,
        explanation:
          '`__slots__` allocates a fixed-size C-like array per instance instead of a dynamic dictionary.',
      },
      {
        id: 'py-14',
        topic: 'Exception Handling',
        prompt:
          'When re-raising a caught exception after logging inside an `except` block, which syntax preserves the original traceback?',
        options: ['raise Exception(e)', 'bare `raise`', 'return e', 'throw e'],
        correctIndex: 1,
        explanation:
          'A bare `raise` re-throws the active exception while keeping its complete original call stack intact.',
      },
      {
        id: 'py-15',
        topic: 'Dictionary Ordering',
        prompt:
          'Since Python 3.7+, what key-ordering guarantee does the built-in `dict` type provide?',
        options: [
          'Keys are sorted alphabetically.',
          'Dictionaries strictly preserve insertion order.',
          'Order changes randomly on every lookup.',
          'Keys are ordered by hash value.',
        ],
        correctIndex: 1,
        explanation:
          'Insertion order preservation became part of the official Python language specification in Python 3.7.',
      },
      {
        id: 'py-16',
        topic: 'Hashing & Immutability',
        prompt:
          'Why can a `tuple` of integers `(1, 2)` be used as a dictionary key, whereas a `list` `[1, 2]` raises `TypeError: unhashable type`?',
        options: [
          'Tuples are always shorter than lists.',
          'Lists are mutable and lack `__hash__` because mutating a key would corrupt hash bucket invariants.',
          'Dictionaries only accept 2-element keys.',
          'Lists use string keys internally.',
        ],
        correctIndex: 1,
        explanation:
          'Dictionary keys must have an immutable hash value during their lifetime in the table.',
      },
      {
        id: 'py-17',
        topic: 'Virtual Environments & Packaging',
        prompt:
          'Why is isolating project dependencies with `venv` or `uv` critical in production Python engineering?',
        options: [
          'Python refuses to run without a virtualenv.',
          'It prevents conflicting library version requirements across multiple projects sharing the same host OS.',
          'It compiles Python into machine code.',
          'It disables pip downloads.',
        ],
        correctIndex: 1,
        explanation:
          'Isolated environments ensure deterministic dependency resolution and avoid polluting the system Python site-packages.',
      },
      {
        id: 'py-18',
        topic: 'Args & Kwargs',
        prompt:
          'Inside a function signature `def log(level, *args, **kwargs):`, what types do `args` and `kwargs` receive?',
        options: [
          '`args` is a list and `kwargs` is a set.',
          '`args` is a tuple of extra positional arguments, and `kwargs` is a dict of extra keyword arguments.',
          'Both are strings.',
          '`args` is a dict and `kwargs` is a tuple.',
        ],
        correctIndex: 1,
        explanation:
          '`*args` collects variadic positional values into a tuple; `**kwargs` collects named keyword parameters into a dict.',
      },
      {
        id: 'py-19',
        topic: 'Set Complexity',
        prompt:
          'What is the average time complexity of membership testing `x in my_set` versus `x in my_list` for N elements?',
        options: [
          'O(N) for set, O(1) for list',
          'O(1) average for set (hash lookup), O(N) for list (linear scan)',
          'O(log N) for both',
          'O(N^2) for set',
        ],
        correctIndex: 1,
        explanation:
          'Sets use hash tables for O(1) average membership checks, whereas lists scan sequentially in O(N).',
      },
      {
        id: 'py-20',
        topic: 'Dataclasses',
        prompt:
          'What does `@dataclass(frozen=True)` automatically provide on a Python class?',
        options: [
          'Thread-safe database pooling.',
          'Generated `__init__`, `__repr__`, `__eq__`, immutability (read-only fields), and `__hash__` support.',
          'Automatic SQL migrations.',
          'Async coroutine wrapping.',
        ],
        correctIndex: 1,
        explanation:
          'Frozen dataclasses generate boilerplate methods and prevent post-init attribute reassignment, making instances hashable if fields are immutable.',
      },
      {
        id: 'py-21',
        topic: 'Unpacking & Slicing',
        prompt:
          'What does `a, *middle, b = [10, 20, 30, 40, 50]` bind to `middle`?',
        options: ['20', '[20, 30, 40]', '(20, 30, 40)', 'Raises ValueError'],
        correctIndex: 1,
        explanation:
          'Extended iterable unpacking (`*middle`) always collects the remaining middle items into a list.',
      },
      {
        id: 'py-22',
        topic: 'functools.lru_cache',
        prompt:
          'Which constraint applies to arguments passed into a function decorated with `@functools.lru_cache`?',
        options: [
          'All arguments must be strings.',
          'All arguments must be hashable (so cache keys can be stored in the internal dict).',
          'The function must accept zero arguments.',
          'Return values must be integers.',
        ],
        correctIndex: 1,
        explanation:
          '`lru_cache` builds a lookup tuple from positional/keyword arguments, which raises TypeError if unhashable objects (like lists or dicts) are passed.',
      },
      {
        id: 'py-23',
        topic: 'GIL & Multiprocessing',
        prompt:
          'When processing millions of CPU-intensive image transformations in Python, which standard library module bypasses the GIL across CPU cores?',
        options: ['threading', 'concurrent.futures.ProcessPoolExecutor / multiprocessing', 'asyncio', 'queue'],
        correctIndex: 1,
        explanation:
          'Each worker process in `multiprocessing` / `ProcessPoolExecutor` runs its own Python interpreter instance with an independent GIL.',
      },
      {
        id: 'py-24',
        topic: 'MRO & Inheritance',
        prompt:
          'Which algorithm does Python 3 use to resolve method lookup order in multiple inheritance hierarchies (`Class.__mro__`)?',
        options: ['Depth-First Left-to-Right', 'C3 Linearization', 'Breadth-First Hash Order', 'Alphabetical Mixin Order'],
        correctIndex: 1,
        explanation:
          'C3 linearization maintains local precedence and monotonicity, preventing diamond-inheritance ambiguities.',
      },
      {
        id: 'py-25',
        topic: 'Global vs Nonlocal',
        prompt:
          'Inside a nested inner function, which keyword lets you rebind a variable defined in the enclosing outer function (not module scope)?',
        options: ['global', 'nonlocal', 'outer', 'static'],
        correctIndex: 1,
        explanation:
          '`nonlocal` targets the nearest enclosing non-global function scope, whereas `global` targets module-level scope.',
      },
    ],
    part2Challenge: {
      id: 'py-part2-flatten',
      partLabel: 'Part 2: Debug & Solve Buggy Code',
      title: 'Fix the Broken Nested Dictionary Flattener',
      problemStatement:
        'Fix `flatten_dictionary(d, parent_key="", sep=".")` so it recursively flattens arbitrarily nested dictionaries by joining keys with `sep`. Empty nested dictionaries (`{}`) should be omitted rather than crashing, and top-level keys must NOT start with a leading separator.',
      bugSummary:
        'The starter code has 3 bugs: (1) Always prepends `sep` even when `parent_key` is empty (producing ".a" instead of "a"), (2) reassigns `items = ...` instead of extending on recursion, wiping out earlier keys, and (3) assumes `items` is a dict instead of a list of tuples before returning `dict(items)`.',
      language: 'python',
      functionName: 'flatten_dictionary',
      starterCode: `def flatten_dictionary(d, parent_key="", sep="."):
    items = []
    for k, v in d.items():
        # BUG 1: Always prepends sep even when parent_key is ""!
        new_key = f"{parent_key}{sep}{k}"
        if isinstance(v, dict):
            # BUG 2: Overwrites items instead of extending items!
            items = list(flatten_dictionary(v, new_key, sep=sep).items())
        else:
            items.append((new_key, v))
    return dict(items)`,
      testCases: [
        {
          input: '{"user": {"profile": {"name": "Alex"}}, "active": True}',
          args: [{ user: { profile: { name: 'Alex' } }, active: true }],
          expected: { 'user.profile.name': 'Alex', active: true },
          expectedLabel: '{"user.profile.name": "Alex", "active": True}',
          description: 'Deep nesting flattens cleanly with no leading dot.',
        },
        {
          input: '{"a": 1, "b": {"c": 2, "d": {"e": 3}}, "f": 4}',
          args: [{ a: 1, b: { c: 2, d: { e: 3 } }, f: 4 }],
          expected: { a: 1, 'b.c': 2, 'b.d.e': 3, f: 4 },
          expectedLabel: '{"a": 1, "b.c": 2, "b.d.e": 3, "f": 4}',
          description: 'Sibling keys before and after nested dicts are all preserved.',
        },
        {
          input: '{"cfg": {"host": "localhost", "port": 5432}}, sep="_"',
          args: [{ cfg: { host: 'localhost', port: 5432 } }, '', '_'],
          expected: { cfg_host: 'localhost', cfg_port: 5432 },
          expectedLabel: '{"cfg_host": "localhost", "cfg_port": 5432}',
          description: 'Custom separator "_" is respected at every level.',
        },
        {
          input: '{"empty": {}, "ok": 1}',
          args: [{ empty: {}, ok: 1 }],
          expected: { ok: 1 },
          expectedLabel: '{"ok": 1}',
          description: 'Handles empty nested dicts safely while keeping sibling keys.',
        },
      ],
    },
    part3Challenge: {
      id: 'py-part3-anagrams',
      partLabel: 'Part 3: Correct Wrong Code',
      title: 'Fix the Anagram Grouper & Sorter',
      problemStatement:
        'Fix `group_anagrams_sorted(words)` so it groups strings that are case-insensitive anagrams (preserving original casing in the output), sorts words alphabetically inside each group (case-insensitive tie-break by original), and sorts the outer list of groups alphabetically by each group’s first element.',
      bugSummary:
        'The starter code has 3 bugs: (1) groups words by `len(w)` instead of sorted lowercase characters, (2) forgets to sort words inside each group, and (3) returns dictionary values in insertion order without sorting groups.',
      language: 'python',
      functionName: 'group_anagrams_sorted',
      starterCode: `def group_anagrams_sorted(words):
    groups = {}
    for w in words:
        # BUG 1: Groups by word length instead of anagram signature!
        key = len(w)
        if key not in groups:
            groups[key] = []
        groups[key].append(w)

    # BUG 2: Inner lists are not sorted, and outer list is not sorted!
    return list(groups.values())`,
      testCases: [
        {
          input: '["eat", "tea", "tan", "ate", "nat", "bat"]',
          args: [['eat', 'tea', 'tan', 'ate', 'nat', 'bat']],
          expected: [['ate', 'eat', 'tea'], ['bat'], ['nat', 'tan']],
          expectedLabel: '[["ate", "eat", "tea"], ["bat"], ["nat", "tan"]]',
          description: 'Correctly groups anagrams, sorts inner groups, and sorts outer groups.',
        },
        {
          input: '["Listen", "Silent", "enlist", "hello"]',
          args: [['Listen', 'Silent', 'enlist', 'hello']],
          expected: [['enlist', 'Listen', 'Silent'], ['hello']],
          expectedLabel: '[["enlist", "Listen", "Silent"], ["hello"]]',
          description: 'Groups case-insensitively while sorting alphabetically.',
        },
        {
          input: '[]',
          args: [[]],
          expected: [],
          expectedLabel: '[]',
          description: 'Empty input returns an empty list.',
        },
        {
          input: '["z", "a", "Z"]',
          args: [['z', 'a', 'Z']],
          expected: [['a'], ['Z', 'z']],
          expectedLabel: '[["a"], ["Z", "z"]]',
          description: 'Handles single-character case-insensitive anagrams.',
        },
      ],
    },
  },

  // =========================================================================
  // 4. DATABASE DESIGN & CLOUD DATA SPECIALIST CERTIFICATION
  // =========================================================================
  {
    id: 'database-cloud-storage',
    title: 'Database Design & Cloud Data Specialist Certification',
    category: 'Data & Databases',
    description:
      'Validate your command of SQL indexing, ACID isolation levels, normalization, NoSQL modeling, query plans, and hands-on data-query engine debugging.',
    timeLimitMinutes: 45,
    passingScorePct: 75,
    badgeIcon: 'FlaskConical',
    badgeColor: 'violet',
    competencies: [
      'Relational ACID Guarantees & Isolation Levels',
      'B-Tree, Composite & Covering Index Design',
      'Normalization (1NF–3NF) & Referential Integrity',
      'NoSQL Document Modeling & Partitioning',
      'Debugging Data Aggregation & Query Pagination Bugs',
    ],
    questions: [
      {
        id: 'db-1',
        topic: 'Transaction Isolation',
        prompt:
          'Which anomaly does the ANSI SQL "Serializable" isolation level prevent that "Repeatable Read" does not?',
        options: [
          'Dirty Reads of uncommitted data.',
          'Non-Repeatable Reads on an existing row.',
          'Phantom Reads (new rows appearing in a range predicate between reads).',
          'Primary key constraint checks.',
        ],
        correctIndex: 2,
        explanation:
          'Serializable prevents phantom rows matching a range WHERE clause from appearing mid-transaction.',
      },
      {
        id: 'db-2',
        topic: 'Composite Indexing',
        prompt:
          'Given a composite B-Tree index on `(user_id, status, created_at)`, which query CANNOT efficiently use this index for lookup?',
        options: [
          'WHERE user_id = 42 AND status = "active"',
          'WHERE user_id = 42',
          'WHERE status = "active" AND created_at > "2026-01-01"',
          'WHERE user_id = 42 AND status = "active" ORDER BY created_at DESC',
        ],
        correctIndex: 2,
        explanation:
          'B-Tree composite indexes obey the leftmost-prefix rule; omitting the leading `user_id` column prevents fast tree range lookups.',
      },
      {
        id: 'db-3',
        topic: 'Normalization (3NF)',
        prompt:
          'What condition elevates a Second Normal Form (2NF) table to Third Normal Form (3NF)?',
        options: [
          'Splitting all strings into VARCHAR(10).',
          'Removing transitive dependencies where one non-key column depends on another non-key column.',
          'Adding a composite primary key to every table.',
          'Converting foreign keys into JSON arrays.',
        ],
        correctIndex: 1,
        explanation:
          '3NF requires every non-key attribute to depend directly on the key, the whole key, and nothing but the key.',
      },
      {
        id: 'db-4',
        topic: 'NoSQL Modeling',
        prompt:
          'In Firestore or MongoDB, when should child items live in a subcollection/separate collection instead of an embedded document array?',
        options: [
          'When there are at most 3 items.',
          'When child records are unbounded or rapidly updated, risking document size limits (1MB) and write contention.',
          'Only when storing boolean flags.',
          'Never; embedded arrays always scale infinitely.',
        ],
        correctIndex: 1,
        explanation:
          'Unbounded arrays bloat single documents past size limits and amplify write lock contention.',
      },
      {
        id: 'db-5',
        topic: 'Query Plans (EXPLAIN)',
        prompt:
          'What does an Index Scan accompanied by high "Heap Fetches" tell you in PostgreSQL EXPLAIN ANALYZE?',
        options: [
          'The index is corrupted.',
          'The index located matching row pointers, but the query selected columns absent from the index, requiring extra heap table page reads.',
          'The table is empty.',
          'PostgreSQL switched to a sequential scan.',
        ],
        correctIndex: 1,
        explanation:
          'Adding the needed SELECT columns via `INCLUDE (...)` turns it into a Covering Index supporting fast Index-Only Scans.',
      },
      {
        id: 'db-6',
        topic: 'ACID Guarantees',
        prompt:
          'How does a database enforce the "D" (Durability) property if power fails immediately after a COMMIT returns success?',
        options: [
          'Client browsers cache the SQL query.',
          'Committed changes are flushed to non-volatile Write-Ahead Logs (WAL) on disk before acknowledging commit.',
          'All queries run inside RAM without disk storage.',
          'A cron job exports CSV backups hourly.',
        ],
        correctIndex: 1,
        explanation:
          'Write-Ahead Logging persists state transitions sequentially to durable storage so crash recovery replays committed transactions.',
      },
      {
        id: 'db-7',
        topic: 'SQL Joins',
        prompt:
          'What is the difference between `INNER JOIN` and `LEFT JOIN` between `users` (left) and `orders` (right)?',
        options: [
          'They return identical rows.',
          'LEFT JOIN preserves all `users` rows (filling NULL for order columns when no match exists), while INNER JOIN returns only matching pairs.',
          'LEFT JOIN deletes unmatched rows from `orders`.',
          'INNER JOIN allows NULL join keys.',
        ],
        correctIndex: 1,
        explanation:
          'LEFT OUTER JOIN guarantees every row from the left table appears at least once even without a matching right-hand row.',
      },
      {
        id: 'db-8',
        topic: 'WHERE vs HAVING',
        prompt:
          'When writing a SQL query with `GROUP BY`, when must a filter condition go in `HAVING` instead of `WHERE`?',
        options: [
          'When filtering individual rows before grouping.',
          'When filtering groups based on an aggregate expression like `HAVING COUNT(*) > 5`.',
          'Whenever filtering string columns.',
          'HAVING is only valid in DELETE statements.',
        ],
        correctIndex: 1,
        explanation:
          '`WHERE` filters raw rows before aggregation, whereas `HAVING` filters grouped rows after aggregates (`COUNT`, `SUM`, `AVG`) are computed.',
      },
      {
        id: 'db-9',
        topic: 'SQL Injection Prevention',
        prompt:
          'What is the definitive defense against SQL Injection in backend database queries?',
        options: [
          'Stripping spaces using `replace(" ", "")`.',
          'Using parameterized queries / prepared statements that separate SQL structure from bound parameter data.',
          'Base64-encoding the entire SQL string.',
          'Validating length in React only.',
        ],
        correctIndex: 1,
        explanation:
          'Prepared statements bind user inputs strictly as literal values so SQL parsers never interpret them as executable SQL syntax.',
      },
      {
        id: 'db-10',
        topic: 'Index Trade-offs',
        prompt:
          'Why should a write-heavy table avoid creating unnecessary indexes on every single column?',
        options: [
          'Indexes slow down SELECT queries.',
          'Every INSERT, UPDATE, and DELETE must update all affected indexes, adding write amplification and storage overhead.',
          'SQL limits tables to 2 indexes maximum.',
          'Indexes disable foreign key checks.',
        ],
        correctIndex: 1,
        explanation:
          'Each extra index speeds specific reads at the expense of slower writes and larger disk/RAM buffer pressure.',
      },
      {
        id: 'db-11',
        topic: 'N+1 Query Problem',
        prompt:
          'What causes the classic "N+1 query problem" in ORMs and REST APIs?',
        options: [
          'Using too many columns in SELECT.',
          'Executing 1 query to fetch N parent records, then firing N separate queries inside a loop to fetch each parent’s children.',
          'Creating primary keys starting at 1 instead of 0.',
          'Returning JSON arrays larger than 10 items.',
        ],
        correctIndex: 1,
        explanation:
          'Resolving it via SQL `JOIN` or batched `WHERE parent_id IN (...)` reduces N+1 round-trips down to 1 or 2 queries.',
      },
      {
        id: 'db-12',
        topic: 'MVCC',
        prompt:
          'How does Multi-Version Concurrency Control (MVCC) in PostgreSQL allow concurrent readers and writers without blocking each other?',
        options: [
          'It locks the entire table on every SELECT.',
          'Writers create new row tuple versions stamped with transaction IDs, letting readers see consistent historical snapshots without read locks.',
          'It rejects all concurrent transactions.',
          'It replicates writes to client devices first.',
        ],
        correctIndex: 1,
        explanation:
          'MVCC isolates snapshot views per transaction so readers never block writers and writers never block readers.',
      },
      {
        id: 'db-13',
        topic: 'Foreign Keys & Cascading',
        prompt:
          'What does `ON DELETE CASCADE` on a foreign key constraint do when a parent row is deleted?',
        options: [
          'Prevents the parent row from ever being deleted.',
          'Automatically deletes all dependent child rows referencing that parent row.',
          'Sets child rows to NULL.',
          'Archives the database to cold storage.',
        ],
        correctIndex: 1,
        explanation:
          '`ON DELETE CASCADE` maintains referential integrity by automatically removing orphaned dependent child records.',
      },
      {
        id: 'db-14',
        topic: 'Pagination Performance',
        prompt:
          'Why does keyset (cursor-based) pagination outperform `OFFSET 100000 LIMIT 20` on massive tables?',
        options: [
          'OFFSET returns unsorted data.',
          'Large OFFSET scans and discards 100,000 rows, whereas cursor pagination (`WHERE id > last_id LIMIT 20`) jumps directly via the index in O(log N).',
          'LIMIT cannot be combined with ORDER BY.',
          'Cursor pagination skips database network calls.',
        ],
        correctIndex: 1,
        explanation:
          'Seek/keyset pagination uses indexed range predicates instead of linearly counting past skipped rows.',
      },
      {
        id: 'db-15',
        topic: 'Connection Pooling',
        prompt:
          'Why do scalable backend servers use a database connection pool (e.g., PgBouncer or `pg.Pool`)?',
        options: [
          'To avoid SQL syntax checking.',
          'Opening and authenticating fresh TCP/TLS database connections per HTTP request is slow and exhausts DB process/memory limits.',
          'Connection pools automatically shard tables.',
          'To store user passwords in RAM.',
        ],
        correctIndex: 1,
        explanation:
          'Pools reuse pre-established connections across concurrent requests and enforce safe concurrency ceilings.',
      },
      {
        id: 'db-16',
        topic: 'Hash vs B-Tree Index',
        prompt:
          'Which query operator is supported by a B-Tree index but NOT by a pure Hash index?',
        options: [
          'Exact equality (`=`)',
          'Range comparisons (`<`, `>`, `BETWEEN`) and sorted `ORDER BY`',
          'Primary key uniqueness',
          'Integer lookups',
        ],
        correctIndex: 1,
        explanation:
          'Hash indexes map keys non-monotonically and only accelerate exact equality (`=`), whereas B-Trees maintain sorted order for range scans.',
      },
      {
        id: 'db-17',
        topic: 'CAP Theorem',
        prompt:
          'According to the CAP theorem, during a network partition (P) in a distributed data store, what fundamental trade-off must a system choose?',
        options: [
          'SQL vs NoSQL syntax.',
          'Consistency (C: returning latest writes or erroring) versus Availability (A: every non-failing node responds, possibly stale).',
          'Compression vs Encryption.',
          'CPU speed vs Disk IOPS.',
        ],
        correctIndex: 1,
        explanation:
          'Because network partitions are unavoidable in distributed systems, architects trade off CP (linearizable consistency) vs AP (always available).',
      },
      {
        id: 'db-18',
        topic: 'NULL Semantics in SQL',
        prompt:
          'What does `SELECT NULL = NULL` evaluate to in standard three-valued SQL logic?',
        options: ['TRUE', 'FALSE', 'UNKNOWN (NULL)', '0'],
        correctIndex: 2,
        explanation:
          'In SQL, NULL represents an unknown value, so `NULL = NULL` yields UNKNOWN; queries must use `IS NULL` or `IS NOT NULL`.',
      },
      {
        id: 'db-19',
        topic: 'Sharding Key Selection',
        prompt:
          'What happens if a horizontal database shard key has very low cardinality or monotonically increasing timestamps (e.g., `created_at` date)?',
        options: [
          'Queries become faster across all shards.',
          'All new writes funnel into a single "hot shard", defeating horizontal write scaling.',
          'Storage costs drop to zero.',
          'Transactions automatically become serializable.',
        ],
        correctIndex: 1,
        explanation:
          'Uniform high-cardinality shard keys distribute reads and writes evenly across partitions without hotspots.',
      },
      {
        id: 'db-20',
        topic: 'Firestore Security & Queries',
        prompt:
          'Why must Firestore queries (such as `where("ownerId", "==", uid)`) match constraints enforced in `firestore.rules`?',
        options: [
          'Firestore indexes only string fields.',
          'Firestore rules are NOT filters: if a query could theoretically return an unauthorized document, the entire query is rejected with PERMISSION_DENIED.',
          'Firestore ignores rules on `getDocs`.',
          'Queries automatically rewrite rules.',
        ],
        correctIndex: 1,
        explanation:
          'Firestore evaluates rules statically against the query predicate; client queries must explicitly constrain results to authorized documents.',
      },
      {
        id: 'db-21',
        topic: 'Window Functions',
        prompt:
          'How do SQL Window Functions (`SUM(...) OVER (PARTITION BY dept ORDER BY salary)`) differ from `GROUP BY` aggregates?',
        options: [
          'Window functions cannot compute sums or ranks.',
          'Window functions compute aggregates across related rows while preserving every individual input row in the output.',
          'Window functions always collapse rows into one row per group.',
          'Window functions work only on temporary tables.',
        ],
        correctIndex: 1,
        explanation:
          'Unlike `GROUP BY`, `OVER (...)` performs running totals, moving averages, and rankings without collapsing row granularity.',
      },
      {
        id: 'db-22',
        topic: 'Deadlocks',
        prompt:
          'What causes a database transaction deadlock between Transaction A and Transaction B?',
        options: [
          'Running two SELECT queries simultaneously.',
          'Circular lock waiting: A holds Row 1 and waits for Row 2, while B holds Row 2 and waits for Row 1.',
          'Using indexes on primary keys.',
          'Closing a database connection cleanly.',
        ],
        correctIndex: 1,
        explanation:
          'Acquiring locks in a consistent canonical order across transactions eliminates circular wait deadlocks.',
      },
      {
        id: 'db-23',
        topic: 'Read Replicas',
        prompt:
          'What edge case must applications handle when routing read queries to asynchronous read replicas immediately after a write to the primary?',
        options: [
          'Replica schema corruption.',
          'Replication lag: a user might not immediately see their just-written record ("read-your-own-writes" inconsistency).',
          'Primary keys changing type.',
          'SQL syntax reversing.',
        ],
        correctIndex: 1,
        explanation:
          'Reading critical post-write data from the primary (or tracking LSN/version tokens) avoids stale replica reads.',
      },
      {
        id: 'db-24',
        topic: 'Idempotency Keys',
        prompt:
          'Why are idempotency keys stored uniquely in payment or ledger databases?',
        options: [
          'To encrypt credit card numbers.',
          'So retried network requests with the same idempotency key return the original result instead of charging or writing twice.',
          'To speed up INNER JOINs.',
          'To bypass ACID atomicity.',
        ],
        correctIndex: 1,
        explanation:
          'A unique constraint on `(user_id, idempotency_key)` guarantees at-most-once side effects across client retries.',
      },
      {
        id: 'db-25',
        topic: 'Data Integrity',
        prompt:
          'Why should monetary balances in SQL databases use fixed-point `NUMERIC` / `DECIMAL` (or integer cents) instead of binary floating-point `FLOAT`?',
        options: [
          'FLOAT cannot represent numbers above 1,000.',
          'Binary floats suffer base-2 rounding inaccuracies (e.g., `0.1 + 0.2 !== 0.3`), causing penny drift in financial ledgers.',
          'DECIMAL uses less disk space than FLOAT.',
          'FLOAT columns cannot be indexed.',
        ],
        correctIndex: 1,
        explanation:
          'Exact decimal representation or integer minor units (cents) guarantees zero floating-point rounding drift.',
      },
    ],
    part2Challenge: {
      id: 'db-part2-aggregate',
      partLabel: 'Part 2: Debug & Solve Buggy Code',
      title: 'Fix the Broken SQL-Style Group-By Aggregator',
      problemStatement:
        'Fix `groupByAndAggregate(records, groupKey, aggKey, op)` so it groups objects by `groupKey` and aggregates `aggKey` using `"sum"`, `"avg"`, `"count"`, or `"max"`. Records with missing/null/undefined `aggKey` must be ignored for `"sum"`, `"avg"`, and `"max"` (though `"count"` counts valid records in the group; if a group has 0 numeric values for sum/avg/max, yield 0 for sum/avg and null for max). Numeric strings should be coerced safely with `Number()`.',
      bugSummary:
        'The starter code has 4 bugs: (1) `"avg"` forgets to divide by the count of valid numeric values, (2) `"sum"` concatenates strings instead of coercing to numbers, (3) `"max"` operation is completely missing, and (4) missing/null `aggKey` entries corrupt sums with `NaN`.',
      language: 'javascript',
      functionName: 'groupByAndAggregate',
      starterCode: `function groupByAndAggregate(records, groupKey, aggKey, op) {
  const groups = new Map();

  for (const r of records) {
    const k = r[groupKey];
    if (k === undefined || k === null) continue;
    if (!groups.has(k)) groups.set(k, []);
    // BUG 1: Pushes null/undefined values unconditionally
    groups.get(k).push(r[aggKey]);
  }

  const result = {};
  for (const [k, vals] of groups.entries()) {
    if (op === "count") {
      result[k] = vals.length;
    } else if (op === "sum") {
      // BUG 2: Does not coerce strings to Number; crashes/concats!
      result[k] = vals.reduce((acc, v) => acc + v, 0);
    } else if (op === "avg") {
      // BUG 3: Returns sum instead of dividing by valid values count!
      result[k] = vals.reduce((acc, v) => acc + Number(v), 0);
    }
    // BUG 4: Missing "max" aggregation support!
  }

  return result;
}`,
      testCases: [
        {
          input: 'records=[Eng:100, Eng:120, Sales:80], op="avg"',
          args: [
            [
              { dept: 'Engineering', salary: 100 },
              { dept: 'Engineering', salary: 120 },
              { dept: 'Sales', salary: 80 },
            ],
            'dept',
            'salary',
            'avg',
          ],
          expected: { Engineering: 110, Sales: 80 },
          expectedLabel: '{"Engineering": 110, "Sales": 80}',
          description: 'Computes accurate arithmetic mean per group.',
        },
        {
          input: 'records with string numbers & null salary, op="sum"',
          args: [
            [
              { dept: 'Eng', salary: '50' },
              { dept: 'Eng', salary: null },
              { dept: 'Eng', salary: 75 },
              { dept: 'Ops', salary: 40 },
            ],
            'dept',
            'salary',
            'sum',
          ],
          expected: { Eng: 125, Ops: 40 },
          expectedLabel: '{"Eng": 125, "Ops": 40}',
          description: 'Coerces numeric strings and skips null/missing values cleanly.',
        },
        {
          input: 'records with negative & positive values, op="max"',
          args: [
            [
              { region: 'US', score: -10 },
              { region: 'US', score: -3 },
              { region: 'EU', score: 42 },
            ],
            'region',
            'score',
            'max',
          ],
          expected: { US: -3, EU: 42 },
          expectedLabel: '{"US": -3, "EU": 42}',
          description: 'Supports "max" accurately even for all-negative groups.',
        },
        {
          input: 'records with null aggKey, op="count"',
          args: [
            [
              { dept: 'Eng', salary: 100 },
              { dept: 'Eng', salary: null },
              { dept: 'Sales', salary: 80 },
            ],
            'dept',
            'salary',
            'count',
          ],
          expected: { Eng: 2, Sales: 1 },
          expectedLabel: '{"Eng": 2, "Sales": 1}',
          description: 'Counts all group records accurately.',
        },
      ],
    },
    part3Challenge: {
      id: 'db-part3-paginate',
      partLabel: 'Part 3: Correct Wrong Code',
      title: 'Fix the Database Cursor Filter & Paginator',
      problemStatement:
        'Fix `paginateAndFilterRows(rows, filterField, filterValue, sortBy, page, pageSize)` to: (1) avoid mutating `rows`, (2) filter rows where `row[filterField] === filterValue` if `filterField` is non-empty, (3) sort ascending numerically if values are numbers or lexicographically if strings using `sortBy`, and (4) compute 1-based `page` slicing with `totalCount`, `totalPages = Math.ceil(totalCount / pageSize)`, and `currentPage`.',
      bugSummary:
        'The starter code has 4 bugs: (1) mutates `rows` in-place via `.sort()`, (2) sorts numbers alphabetically instead of numerically, (3) uses 0-based `page * pageSize` offset instead of 1-based `(page - 1) * pageSize`, and (4) calculates `totalPages` with `Math.floor` instead of `Math.ceil`.',
      language: 'javascript',
      functionName: 'paginateAndFilterRows',
      starterCode: `function paginateAndFilterRows(rows, filterField, filterValue, sortBy, page, pageSize) {
  let working = rows; // BUG 1: Mutates original rows when sorting!

  if (filterField) {
    working = working.filter((r) => r[filterField] === filterValue);
  }

  if (sortBy) {
    // BUG 2: Lexicographical string sort breaks numbers like 10 vs 2!
    working.sort((a, b) => String(a[sortBy]).localeCompare(String(b[sortBy])));
  }

  const totalCount = working.length;
  // BUG 3: Uses Math.floor instead of Math.ceil!
  const totalPages = Math.floor(totalCount / pageSize);
  // BUG 4: Uses 0-based page offset instead of 1-based (page - 1)!
  const start = page * pageSize;
  const items = working.slice(start, start + pageSize);

  return {
    items,
    totalCount,
    totalPages,
    currentPage: page,
  };
}`,
      testCases: [
        {
          input: 'filter active, sort numeric score, page=1, pageSize=2',
          args: [
            [
              { id: 1, status: 'active', score: 10 },
              { id: 2, status: 'inactive', score: 5 },
              { id: 3, status: 'active', score: 2 },
              { id: 4, status: 'active', score: 30 },
            ],
            'status',
            'active',
            'score',
            1,
            2,
          ],
          expected: {
            items: [
              { id: 3, status: 'active', score: 2 },
              { id: 1, status: 'active', score: 10 },
            ],
            totalCount: 3,
            totalPages: 2,
            currentPage: 1,
          },
          expectedLabel: 'page 1 -> [score:2, score:10], totalCount:3, totalPages:2',
          description: 'Sorts numbers properly (2 before 10), slices 1-based page 1, rounds totalPages up.',
        },
        {
          input: 'page=2, pageSize=2 (remaining 1 item)',
          args: [
            [
              { id: 1, status: 'active', score: 10 },
              { id: 3, status: 'active', score: 2 },
              { id: 4, status: 'active', score: 30 },
            ],
            '',
            '',
            'score',
            2,
            2,
          ],
          expected: {
            items: [{ id: 4, status: 'active', score: 30 }],
            totalCount: 3,
            totalPages: 2,
            currentPage: 2,
          },
          expectedLabel: 'page 2 -> [{id:4, score:30}], totalPages:2',
          description: 'Skips filter when filterField is empty and slices page 2.',
        },
        {
          input: 'string sort on name, page=1, pageSize=5',
          args: [
            [
              { id: 1, name: 'Charlie' },
              { id: 2, name: 'Alice' },
              { id: 3, name: 'Bob' },
            ],
            null,
            null,
            'name',
            1,
            5,
          ],
          expected: {
            items: [
              { id: 2, name: 'Alice' },
              { id: 3, name: 'Bob' },
              { id: 1, name: 'Charlie' },
            ],
            totalCount: 3,
            totalPages: 1,
            currentPage: 1,
          },
          expectedLabel: '[Alice, Bob, Charlie], totalPages:1',
          description: 'Sorts string columns cleanly when sort values are strings.',
        },
        {
          input: 'empty result set, page=1, pageSize=3',
          args: [[{ id: 1, role: 'user' }], 'role', 'admin', 'id', 1, 3],
          expected: {
            items: [],
            totalCount: 0,
            totalPages: 0,
            currentPage: 1,
          },
          expectedLabel: 'items:[], totalCount:0, totalPages:0',
          description: 'Empty filter match yields 0 totalCount and 0 totalPages.',
        },
      ],
    },
  },
];
