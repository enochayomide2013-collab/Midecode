import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ADMIN_PRIMARY_EMAIL,
  dbCommitBatch,
  dbDeleteDocument,
  dbGetDocument,
  dbQueryCollection,
  dbSetDocument,
  dbUpdateDocument,
  elevateUserToAdmin,
  getPublicAvatarInitial,
  isOwnerAdminCredentials,
  loginLocalAccount,
  registerLocalAccount,
  resetPasswordWithPhoneVerification,
  revokeSessionToken,
  verifySessionToken,
  type BatchOp,
  type DbFilter,
  type DbOrderBy,
} from './src/server/localAuthAndStore.ts';
import { SERVER_CHALLENGE_SPECS } from './src/data/challengesServer.ts';
import { CHALLENGES } from './src/data/challengesData.ts';
import { CAPSTONE_EXAMS } from './src/data/certificationsData.ts';
import {
  buildPublicEvalSummary,
  deleteCustomEvalSpec,
  getMissionEvalSpec,
  saveCustomEvalSpec,
} from './src/data/missionsServer.ts';
import {
  assistTestingWithAi,
  executeTestLabSuite,
  generateTestsWithAi,
} from './src/server/testLabEngine.ts';
import {
  exportDatabaseSqlDdl,
  exportOpenApiSpecJson,
  generateArchitectureWithAi,
  reviseArchitectureWithAi,
} from './src/server/architectEngine.ts';
import {
  buildDeterministicInviteId,
  computeSnapshotDiff,
  normalizeInviteEmail,
  signInvitationPayload,
  verifyInvitationPayload,
} from './src/server/collabAndDiffHelpers.ts';
import {
  analyzeFixImpact,
  cancelRescueScanJob,
  chatWithRescueAssistant,
  getUserRescueScanJob,
  investigateProjectIssue,
  proposeFixAndAnalyzeImpact,
  scanProjectWorkspace,
  startRescueScanJob,
  verifyPatchedWorkspace,
  type RescueWorkspaceFile,
} from './src/server/rescueEngine.ts';
import {
  importGitRepository,
  inspectAndExtractZipBuffer,
  ZipSecurityError,
} from './src/server/rescueImporters.ts';
import {
  getRescueAdminTelemetry,
  recordRescueAdminEvent,
} from './src/server/rescueTelemetry.ts';
import { attachPairProgrammingWebSocket } from './src/server/pairProgrammingHub.ts';
import {
  evaluateInterviewSession,
  generateInterviewFollowup,
} from './src/server/interviewEngine.ts';
import type {
  ArchitecturePlan,
  MissionRuntimeTestSpec,
  MissionServerEvalConfig,
  MissionTestCaseResult,
  MockInterviewQuestionTurn,
  ProjectVersionSnapshot,
  RescueChatMessage,
  RescueCustomScanConfig,
  RescueIssue,
  RescueRootCauseAnalysis,
  RescueScanMode,
  TestCaseItem,
  TestCaseResult,
  TestCoverageSummary,
  TestSuite,
  TestType,
} from './src/types/mideocode.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId & firestoreDatabaseId from firebase-applet-config.json (verifyIdToken requires no IAM)
let firebaseProjectId = '';
let firestoreDatabaseId = '(default)';
try {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
    if (raw.firestoreDatabaseId && raw.firestoreDatabaseId.trim()) {
      firestoreDatabaseId = raw.firestoreDatabaseId.trim();
    }
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

if (firebaseProjectId && firestoreDatabaseId) {
  // Config kept for health/capabilities reporting; authentication and DB operate locally without requiring Firebase Auth
}

// Check runtime capabilities truthfully
const pythonCheck = spawnSync('python3', ['--version'], { encoding: 'utf-8', timeout: 1500 });
const pythonAvailable = pythonCheck.status === 0;
const pythonVersion = pythonAvailable ? (pythonCheck.stdout || pythonCheck.stderr).trim() : null;

interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
  emailVerified?: boolean;
  userRole?: 'member' | 'moderator' | 'admin';
}

// Simple per-UID / IP rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

const SESSION_COOKIE_NAME = 'mideocode_session';

function parseSessionCookie(req: Request): string {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'MideoCode') return true;
  const origin = req.headers.origin;
  const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && expectedHost) {
    try {
      return new URL(origin).host === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

function isHttpsRequest(req: Request): boolean {
  const proto = (req.headers['x-forwarded-proto'] || '').toString().split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  if (rememberMe) {
    attrs.push(`Max-Age=${30 * 24 * 60 * 60}`);
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractRequestToken(req: Request): { token: string; source: 'bearer' | 'cookie' | 'none' } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookieToken = parseSessionCookie(req);
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return { token: '', source: 'none' };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const { token, source } = extractRequestToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (source === 'cookie' && isMutation && !isSameOriginOrCustomHeader(req)) {
    res.status(403).json({ error: 'Cross-origin state-changing request rejected.' });
    return;
  }
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired authentication session. Please sign in again.' });
    return;
  }
  req.uid = user.uid;
  req.userEmail = user.email;
  req.emailVerified = user.emailVerified;
  req.userRole = user.role;
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function runIsolatedJavaScript(code: string, driverScript?: string): {
  logs: string[];
  result: unknown;
  error?: string;
  executionMs: number;
} {
  const start = Date.now();
  const logs: string[] = [];
  const formatArg = (arg: unknown): string => {
    if (typeof arg === 'string') return arg;
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  };

  const sandbox: Record<string, unknown> = Object.create(null);
  sandbox.console = {
    log: (...args: unknown[]) => {
      if (logs.length < 100) logs.push(args.map(formatArg).join(' '));
    },
    warn: (...args: unknown[]) => {
      if (logs.length < 100) logs.push('[warn] ' + args.map(formatArg).join(' '));
    },
    error: (...args: unknown[]) => {
      if (logs.length < 100) logs.push('[error] ' + args.map(formatArg).join(' '));
    },
  };
  sandbox.Math = Math;
  sandbox.JSON = JSON;
  sandbox.Array = Array;
  sandbox.Object = Object;
  sandbox.String = String;
  sandbox.Number = Number;
  sandbox.Boolean = Boolean;
  sandbox.Map = Map;
  sandbox.Set = Set;
  sandbox.Date = Date;
  sandbox.RegExp = RegExp;
  sandbox.Error = Error;
  sandbox.TypeError = TypeError;
  sandbox.RangeError = RangeError;
  sandbox.parseInt = parseInt;
  sandbox.parseFloat = parseFloat;
  sandbox.isNaN = isNaN;
  sandbox.isFinite = isFinite;

  const context = vm.createContext(sandbox);
  try {
    const fullCode = driverScript ? `${code}\n;\n${driverScript}` : code;
    const script = new vm.Script(fullCode);
    const result = script.runInContext(context, { timeout: 1000 });
    return {
      logs,
      result,
      executionMs: Date.now() - start,
    };
  } catch (err) {
    return {
      logs,
      result: undefined,
      error: err instanceof Error ? err.message : String(err),
      executionMs: Date.now() - start,
    };
  }
}

function runIsolatedPython(scriptContent: string): {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionMs: number;
} {
  const start = Date.now();
  if (!pythonAvailable) {
    return {
      stdout: '',
      stderr: 'Python 3 runtime is not installed on this server container.',
      exitCode: 127,
      executionMs: 0,
    };
  }
  const res = spawnSync('python3', ['-I', '-S', '-c', scriptContent], {
    encoding: 'utf-8',
    timeout: 1500,
    maxBuffer: 256 * 1024,
    env: {},
  });
  const timedOut = res.error && 'code' in res.error && res.error.code === 'ETIMEDOUT';
  return {
    stdout: (res.stdout || '').slice(0, 16000),
    stderr: timedOut
      ? 'Execution timed out after 1500ms.'
      : (res.stderr || (res.error ? res.error.message : '')).slice(0, 8000),
    exitCode: res.status,
    executionMs: Date.now() - start,
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, idx) => deepEqual(v, b[idx]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a as Record<string, unknown>);
    const keysB = Object.keys(b as Record<string, unknown>);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) =>
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    );
  }
  return false;
}

function isVerifiedAdminRequest(req: AuthedRequest): boolean {
  return Boolean(req.userRole === 'admin' || req.userEmail === ADMIN_PRIMARY_EMAIL);
}

interface SubmittedFileInput {
  name: string;
  language?: string;
  content: string;
}

function runMissionSqlTest(
  files: SubmittedFileInput[],
  spec: MissionRuntimeTestSpec,
): { passed: boolean; actualSummary: string; error?: string; executionMs: number } {
  if (!pythonAvailable) {
    return {
      passed: false,
      actualSummary: 'Error',
      error: 'Python/SQLite runtime is unavailable on this server container.',
      executionMs: 0,
    };
  }
  const schemaFile = files.find((f) => f.name.toLowerCase() === 'schema.sql');
  const reportFile = files.find((f) => f.name.toLowerCase() === 'report.sql');
  const anySql = files.filter((f) => f.name.toLowerCase().endsWith('.sql')).map((f) => f.content).join('\n;\n');
  const schemaSql = schemaFile?.content ?? anySql;
  const targetReportSql = reportFile?.content ?? anySql;

  const isSchemaTest = spec.targetFile === 'schema.sql';
  const pyScript = `
import sqlite3, json

schema_sql = ${JSON.stringify(schemaSql)}
driver_sql = ${JSON.stringify(spec.driverOrQuery)}
report_sql = ${JSON.stringify(targetReportSql)}
is_schema = ${isSchemaTest ? 'True' : 'False'}

try:
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON;")
    if schema_sql.strip():
        conn.executescript(schema_sql)
    if is_schema:
        cur = conn.execute(driver_sql.strip().rstrip(";"))
        rows = [list(r) for r in cur.fetchall()]
    else:
        if driver_sql.strip():
            conn.executescript(driver_sql)
        stmts = [s.strip() for s in report_sql.split(";") if s.strip() and not all(line.strip().startswith("--") or not line.strip() for line in s.splitlines())]
        if not stmts:
            raise ValueError("No executable SELECT query found in report.sql")
        cur = conn.execute(stmts[-1])
        rows = [list(r) for r in cur.fetchall()]
    print("__MIDEOCODE_SQL__" + json.dumps({"ok": True, "rows": rows}))
except Exception as e:
    print("__MIDEOCODE_SQL__" + json.dumps({"ok": False, "error": str(e)}))
`;
  const run = runIsolatedPython(pyScript);
  const marker = '__MIDEOCODE_SQL__';
  const idx = run.stdout.lastIndexOf(marker);
  if (idx === -1) {
    return {
      passed: false,
      actualSummary: 'SQL execution error',
      error: run.stderr || 'Failed to execute SQL query in isolated SQLite engine.',
      executionMs: run.executionMs,
    };
  }
  try {
    const parsed = JSON.parse(run.stdout.slice(idx + marker.length).trim()) as {
      ok: boolean;
      rows?: unknown[];
      error?: string;
    };
    if (!parsed.ok) {
      return {
        passed: false,
        actualSummary: 'SQL error',
        error: parsed.error || 'SQL execution failed.',
        executionMs: run.executionMs,
      };
    }
    const passed = spec.expectedJson !== undefined ? deepEqual(parsed.rows, spec.expectedJson) : true;
    return {
      passed,
      actualSummary: JSON.stringify(parsed.rows ?? []),
      error: passed ? undefined : 'Query output rows did not match expected schema/aggregation.',
      executionMs: run.executionMs,
    };
  } catch (err) {
    return {
      passed: false,
      actualSummary: 'Parse error',
      error: err instanceof Error ? err.message : 'Unable to parse SQL evaluation output.',
      executionMs: run.executionMs,
    };
  }
}

function runSingleMissionTest(
  files: SubmittedFileInput[],
  spec: MissionRuntimeTestSpec,
): { result: MissionTestCaseResult; executionMs: number; suggestion?: string } {
  const start = Date.now();
  const findTarget = (fallbackExt: string) =>
    (spec.targetFile && files.find((f) => f.name.toLowerCase() === spec.targetFile?.toLowerCase())) ||
    files.find((f) => f.name.toLowerCase().endsWith(fallbackExt)) ||
    files[0];

  if (spec.kind === 'html_css') {
    const target = spec.targetFile?.endsWith('.css') ? findTarget('.css') : findTarget('.html');
    const source = target?.content || '';
    const missingItems: string[] = [];

    if (spec.mustContainAll) {
      for (const token of spec.mustContainAll) {
        if (!source.toLowerCase().includes(token.toLowerCase())) {
          missingItems.push(`Missing required "${token}"`);
        }
      }
    }
    if (spec.regexChecks) {
      for (const pattern of spec.regexChecks) {
        try {
          const rx = new RegExp(pattern, 'im');
          if (!rx.test(source)) {
            missingItems.push(`Check failed: ${spec.requirementText}`);
            break;
          }
        } catch {
          missingItems.push(`Invalid validation pattern configured for: ${spec.requirementText}`);
          break;
        }
      }
    }
    const passed = missingItems.length === 0 && source.trim().length > 0;
    const elapsed = Date.now() - start;
    return {
      result: {
        id: spec.id,
        label: spec.label,
        isHidden: spec.isHidden,
        passed,
        expectedSummary: spec.isHidden ? 'Hidden structural check' : spec.requirementText,
        actualSummary: passed ? 'Passed structural check' : missingItems[0] || 'File is empty',
        error: passed ? undefined : missingItems.join('; '),
      },
      executionMs: elapsed,
      suggestion: passed ? undefined : `Review ${target?.name || 'HTML/CSS'}: ${spec.requirementText}.`,
    };
  }

  if (spec.kind === 'javascript') {
    const jsFiles = files.filter(
      (f) => f.name.toLowerCase().endsWith('.js') || f.language === 'javascript',
    );
    const orderedJs = spec.targetFile
      ? [
          ...jsFiles.filter((f) => f.name.toLowerCase() === spec.targetFile?.toLowerCase()),
          ...jsFiles.filter((f) => f.name.toLowerCase() !== spec.targetFile?.toLowerCase()),
        ]
      : jsFiles;
    const combinedCode = orderedJs.map((f) => f.content).join('\n;\n');
    const run = runIsolatedJavaScript(combinedCode, spec.driverOrQuery);
    const passed =
      !run.error &&
      (spec.expectedJson !== undefined ? deepEqual(run.result, spec.expectedJson) : Boolean(run.result));

    return {
      result: {
        id: spec.id,
        label: spec.label,
        isHidden: spec.isHidden,
        passed,
        expectedSummary: spec.isHidden ? 'Hidden unit test' : JSON.stringify(spec.expectedJson),
        actualSummary: run.error
          ? 'Runtime Error'
          : spec.isHidden
            ? passed
              ? 'Passed'
              : 'Failed hidden assertion'
            : JSON.stringify(run.result),
        error: run.error || (passed ? undefined : `Returned output did not satisfy: ${spec.requirementText}`),
      },
      executionMs: run.executionMs,
      suggestion: passed ? undefined : run.error ? `Fix JavaScript error: ${run.error}` : `Ensure: ${spec.requirementText}.`,
    };
  }

  if (spec.kind === 'python') {
    if (!pythonAvailable) {
      return {
        result: {
          id: spec.id,
          label: spec.label,
          isHidden: spec.isHidden,
          passed: false,
          expectedSummary: spec.isHidden ? 'Hidden test' : JSON.stringify(spec.expectedJson),
          actualSummary: 'Python unavailable',
          error: 'Python 3 runtime is not available on this server.',
        },
        executionMs: 0,
      };
    }
    const pyFiles = files.filter((f) => f.name.toLowerCase().endsWith('.py') || f.language === 'python');
    const combinedPy = pyFiles.map((f) => f.content).join('\n\n');
    const expectValueError = spec.expectedJson === 'VALUE_ERROR_RAISED';

    const harness = `
import json, builtins as _b
_blocked = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "http", "urllib"}
_orig_import = _b.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split(".")[0] in _blocked:
        raise ImportError(f"Module {name!r} is disabled in isolated sandbox")
    return _orig_import(name, globals, locals, fromlist, level)
_b.__import__ = _safe_import

${combinedPy}

try:
    _val = eval(${JSON.stringify(spec.driverOrQuery)}, globals())
    print("__MIDEOCODE_PY_TEST__" + json.dumps({"ok": True, "val": _val}))
except ValueError as _ve:
    print("__MIDEOCODE_PY_TEST__" + json.dumps({"ok": True, "valueError": True, "msg": str(_ve)}))
except Exception as _ex:
    print("__MIDEOCODE_PY_TEST__" + json.dumps({"ok": False, "error": str(_ex)}))
`;
    const run = runIsolatedPython(harness);
    const marker = '__MIDEOCODE_PY_TEST__';
    const idx = run.stdout.lastIndexOf(marker);
    if (idx === -1) {
      return {
        result: {
          id: spec.id,
          label: spec.label,
          isHidden: spec.isHidden,
          passed: false,
          expectedSummary: spec.isHidden ? 'Hidden Python test' : JSON.stringify(spec.expectedJson),
          actualSummary: 'Runtime Error',
          error: run.stderr || 'Python syntax or runtime error.',
        },
        executionMs: run.executionMs,
        suggestion: `Fix Python error before resubmitting: ${run.stderr.split('\n').slice(-2).join(' ').trim()}`,
      };
    }
    let parsed: {
      ok: boolean;
      val?: unknown;
      valueError?: boolean;
      error?: string;
      msg?: string;
    };
    try {
      parsed = JSON.parse(run.stdout.slice(idx + marker.length).trim()) as {
        ok: boolean;
        val?: unknown;
        valueError?: boolean;
        error?: string;
        msg?: string;
      };
    } catch {
      return {
        result: {
          id: spec.id,
          label: spec.label,
          isHidden: spec.isHidden,
          passed: false,
          expectedSummary: spec.isHidden ? 'Hidden Python test' : JSON.stringify(spec.expectedJson),
          actualSummary: 'Output Parse Error',
          error: run.stderr || 'Python test runner produced malformed JSON output.',
        },
        executionMs: run.executionMs,
        suggestion: 'Check for stray print output or recursion issues in your Python code.',
      };
    }

    if (expectValueError) {
      const passed = Boolean(parsed.valueError);
      return {
        result: {
          id: spec.id,
          label: spec.label,
          isHidden: spec.isHidden,
          passed,
          expectedSummary: 'Hidden validation check',
          actualSummary: passed ? 'Passed' : 'Did not raise ValueError',
          error: passed ? undefined : parsed.error || 'Expected ValueError to be raised.',
        },
        executionMs: run.executionMs,
        suggestion: passed ? undefined : `Ensure: ${spec.requirementText}.`,
      };
    }

    const passed = Boolean(parsed.ok && !parsed.valueError && deepEqual(parsed.val, spec.expectedJson));
    return {
      result: {
        id: spec.id,
        label: spec.label,
        isHidden: spec.isHidden,
        passed,
        expectedSummary: spec.isHidden ? 'Hidden Python test' : JSON.stringify(spec.expectedJson),
        actualSummary: parsed.error
          ? `Error: ${parsed.error}`
          : spec.isHidden
            ? passed
              ? 'Passed'
              : 'Failed hidden assertion'
            : JSON.stringify(parsed.val),
        error: parsed.error || parsed.msg || (passed ? undefined : `Output did not satisfy: ${spec.requirementText}`),
      },
      executionMs: run.executionMs,
      suggestion: passed ? undefined : parsed.error ? `Fix Python exception: ${parsed.error}` : `Verify: ${spec.requirementText}.`,
    };
  }

  // SQL
  const sqlRes = runMissionSqlTest(files, spec);
  return {
    result: {
      id: spec.id,
      label: spec.label,
      isHidden: spec.isHidden,
      passed: sqlRes.passed,
      expectedSummary: spec.isHidden ? 'Hidden SQL check' : JSON.stringify(spec.expectedJson),
      actualSummary: spec.isHidden ? (sqlRes.passed ? 'Passed' : 'Mismatch') : sqlRes.actualSummary,
      error: sqlRes.error,
    },
    executionMs: sqlRes.executionMs,
    suggestion: sqlRes.passed ? undefined : sqlRes.error || `Verify SQL requirement: ${spec.requirementText}.`,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (
      req.path.startsWith('/api/admin/community-media/chunk/') ||
      req.path === '/api/rescue/import/zip'
    ) {
      next();
      return;
    }
    const limit =
      req.path.startsWith('/api/rescue/') || req.path.startsWith('/api/ai/')
        ? '10mb'
        : req.path.startsWith('/api/testlab/') ||
            req.path.startsWith('/api/architect/') ||
            req.path.startsWith('/api/missions/')
          ? '4mb'
          : req.path.startsWith('/api/db/') || req.path === '/api/profile/avatar'
            ? '2mb'
            : '1mb';
    express.json({ limit })(req, res, (err?: unknown) => {
      if (err) {
        const errObj = err as { type?: string; status?: number; message?: string };
        if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
          res.status(413).json({
            error: 'Request payload is too large. Please reduce the image or file size and try again.',
          });
          return;
        }
        res.status(400).json({
          error: 'Invalid JSON request payload.',
        });
        return;
      }
      next();
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      firebaseConfigured: Boolean(firebaseProjectId),
      customAuthEnabled: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      pythonAvailable,
      pythonVersion,
    });
  });

  app.get('/api/runtime/capabilities', (_req: Request, res: Response) => {
    res.json({
      browserWeb: true,
      isolatedNodeVm: true,
      python3: pythonAvailable,
      pythonVersion,
      geminiAi: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      firebaseProjectId: firebaseProjectId || null,
    });
  });

  // -------------------------------------------------------------------------
  // Server-Side Authentication Routes (Email, Phone & Password - No Firebase Auth)
  // -------------------------------------------------------------------------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`auth_reg:${ip}`, 120, 15 * 60_000)) {
      res.status(429).json({
        error: 'Too many registration attempts. Please wait a moment.',
        code: 'auth/too-many-requests',
      });
      return;
    }
    try {
      const { fullName, email, phoneNumber, country, password } = (req.body || {}) as {
        fullName?: string;
        email?: string;
        phoneNumber?: string;
        country?: string;
        password?: string;
      };
      const result = registerLocalAccount({
        fullName: fullName || '',
        email: email || '',
        phoneNumber: phoneNumber || '',
        country,
        password: password || '',
      });
      setSessionCookie(req, res, result.token, true);
      res.status(201).json(result);
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      const code = (err as { code?: string }).code || 'auth/registration-failed';
      const message = err instanceof Error ? err.message : 'Registration failed.';
      console.error('[Auth] /api/auth/register error:', {
        status,
        code,
        message,
        ip,
        hasBody: Boolean(req.body && typeof req.body === 'object'),
      });
      res.status(status).json({
        error: message,
        code,
      });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    const rawEmail = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
    if (!checkRateLimit(`auth_login:${ip}:${rawEmail}`, 120, 10 * 60_000)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait a moment.',
        code: 'auth/too-many-requests',
      });
      return;
    }
    try {
      const { email, password, rememberMe } = (req.body || {}) as {
        email?: string;
        password?: string;
        rememberMe?: boolean;
      };
      const result = loginLocalAccount({
        email: email || '',
        password: password || '',
        rememberMe: rememberMe !== false,
      });
      setSessionCookie(req, res, result.token, rememberMe !== false);
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number }).status || 401;
      const code = (err as { code?: string }).code || 'auth/invalid-credential';
      const message = err instanceof Error ? err.message : 'Sign-in failed.';
      console.error('[Auth] /api/auth/login error:', { status, code, message, ip });
      res.status(status).json({
        error: message,
        code,
      });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const { token, source } = extractRequestToken(req);
    if (source === 'cookie' && !isSameOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Cross-origin logout rejected.' });
      return;
    }
    if (token) {
      revokeSessionToken(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const { token } = extractRequestToken(req);
    if (!token) {
      res.json({ user: null, token: null });
      return;
    }
    const user = verifySessionToken(token);
    if (!user) {
      clearSessionCookie(req, res);
      res.json({ user: null, token: null });
      return;
    }
    res.json({ user, token });
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    const rawEmail = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
    if (!checkRateLimit(`auth_reset:${ip}:${rawEmail}`, 40, 15 * 60_000)) {
      res.status(429).json({
        error: 'Too many password reset attempts. Please try again later.',
        code: 'auth/too-many-requests',
      });
      return;
    }
    try {
      const { email, phoneNumber, newPassword } = (req.body || {}) as {
        email?: string;
        phoneNumber?: string;
        newPassword?: string;
      };
      resetPasswordWithPhoneVerification({
        email: email || '',
        phoneNumber: phoneNumber || '',
        newPassword: newPassword || '',
      });
      res.json({ ok: true });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      const code = (err as { code?: string }).code || 'auth/reset-failed';
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Password reset failed.',
        code,
      });
    }
  });

  // Owner Admin Verification & Elevation Endpoint
  app.post('/api/admin/verify-credentials', (req: Request, res: Response) => {
    try {
      const { email, password } = (req.body || {}) as { email?: string; password?: string };
      if (!isOwnerAdminCredentials(email, password)) {
        res.status(401).json({
          ok: false,
          error: 'Access denied.',
        });
        return;
      }

      // Elevate the currently authenticated user session if present
      const { token } = extractRequestToken(req);
      let elevatedUser = null;
      if (token) {
        const user = verifySessionToken(token);
        if (user) {
          elevatedUser = elevateUserToAdmin(user.uid);
        }
      }

      res.json({
        ok: true,
        message: 'Owner credentials verified. Unrestricted administrator access granted.',
        user: elevatedUser,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Admin verification failed.' });
    }
  });

  // -------------------------------------------------------------------------
  // Server-Side Document Store Routes (Authenticated & Ownership-Enforced)
  // -------------------------------------------------------------------------
  const getDbCtx = (req: AuthedRequest) => ({
    uid: req.uid || '',
    email: (req.userEmail || '').toLowerCase(),
    role: req.userRole || ('member' as const),
  });

  app.post('/api/db/get', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { path: docPath } = (req.body || {}) as { path?: string };
      res.json(dbGetDocument(getDbCtx(req), docPath || ''));
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Document read failed.' });
    }
  });

  app.post('/api/db/query', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { path: colPath, filters, orderBys, limit } = (req.body || {}) as {
        path?: string;
        filters?: DbFilter[];
        orderBys?: DbOrderBy[];
        limit?: number;
      };
      const docs = dbQueryCollection(
        getDbCtx(req),
        colPath || '',
        Array.isArray(filters) ? filters : [],
        Array.isArray(orderBys) ? orderBys : [],
        typeof limit === 'number' ? limit : undefined,
      );
      res.json({ docs });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Collection query failed.' });
    }
  });

  app.post('/api/db/set', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { path: docPath, data, merge } = (req.body || {}) as {
        path?: string;
        data?: Record<string, unknown>;
        merge?: boolean;
      };
      dbSetDocument(getDbCtx(req), docPath || '', data || {}, Boolean(merge));
      res.json({ ok: true });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Document write failed.' });
    }
  });

  app.post('/api/db/update', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { path: docPath, patch } = (req.body || {}) as {
        path?: string;
        patch?: Record<string, unknown>;
      };
      dbUpdateDocument(getDbCtx(req), docPath || '', patch || {});
      res.json({ ok: true });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Document update failed.' });
    }
  });

  app.post('/api/db/delete', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { path: docPath } = (req.body || {}) as { path?: string };
      dbDeleteDocument(getDbCtx(req), docPath || '');
      res.json({ ok: true });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Document delete failed.' });
    }
  });

  app.post('/api/db/batch', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { ops } = (req.body || {}) as { ops?: BatchOp[] };
      dbCommitBatch(getDbCtx(req), Array.isArray(ops) ? ops : []);
      res.json({ ok: true });
    } catch (err) {
      const status = (err as { status?: number }).status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Batch commit failed.' });
    }
  });

  // Profile Avatar Storage & Serving
  const avatarsDir = path.resolve(__dirname, '.mideocode-uploads', 'avatars');
  fs.mkdirSync(avatarsDir, { recursive: true });

  app.post('/api/profile/avatar', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid;
    if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
      res.status(401).json({ error: 'Invalid user session.' });
      return;
    }
    if (!checkRateLimit(`avatar:${uid}`, 20, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many avatar updates. Please wait a few minutes.' });
      return;
    }

    const { imageDataUrl } = req.body as { imageDataUrl?: string };
    if (typeof imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Missing imageDataUrl payload.' });
      return;
    }

    const match = imageDataUrl.trim().match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Upload a PNG, JPG, WebP, or GIF image.' });
      return;
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > 350 * 1024) {
      res.status(400).json({ error: 'Processed profile image must be under 350 KB.' });
      return;
    }

    try {
      const prefix = `${uid}_`;
      for (const existingFile of fs.readdirSync(avatarsDir)) {
        if (existingFile.startsWith(prefix)) {
          fs.unlinkSync(path.join(avatarsDir, existingFile));
        }
      }
      const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 10);
      const filename = `${uid}_${hash}.${ext}`;
      fs.writeFileSync(path.join(avatarsDir, filename), buffer);
      res.json({ photoURL: `/api/profile/avatar/${filename}` });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to store profile picture.',
      });
    }
  });

  app.get('/api/profile/avatar/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp|gif)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid avatar filename.' });
      return;
    }
    const filePath = path.join(avatarsDir, filename);
    if (!fs.existsSync(filePath)) {
      const uidPart = filename.replace(/_[a-f0-9]+\.(jpg|png|webp|gif)$/i, '');
      const initial = getPublicAvatarInitial(uidPart);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="24" fill="#2563EB"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="60" font-weight="700">${initial}</text></svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(svg);
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };
    res.setHeader('Content-Type', mimeMap[ext] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  type AiAttachmentInput = {
    name?: string;
    mimeType?: string;
    kind?: 'image' | 'text';
    data?: string;
  };

  type AiAssistBody = {
    mode?: string;
    depth?: 'fast' | 'balanced' | 'deep' | 'extreme';
    prompt?: string;
    useWebSearch?: boolean;
    history?: { role: string; content: string }[];
    includeContext?: boolean;
    attachments?: AiAttachmentInput[];
    learnerProfile?: {
      experienceLevel?: string;
      preferredLanguages?: string[];
      activeCareerPathId?: string;
    };
    context?: {
      courseTitle?: string;
      lessonTitle?: string;
      missionTitle?: string;
      missionScenario?: string;
      currentCheckpointTitle?: string;
      currentCheckpointRequirements?: string[];
      instructions?: string[];
      language?: string;
      selectedCode?: string;
      errorMessage?: string;
      filename?: string;
      projectTitle?: string;
      projectFiles?: Array<{
        name?: string;
        folder?: string;
        language?: string;
        content?: string;
      }>;
    };
  };

  type GeminiContentPart =
    | { text: string }
    | { inlineData: { mimeType: string; data: string } };

  function resolveThinkingLevel(_mode: string, depth?: string): ThinkingLevel {
    if (depth === 'fast') return ThinkingLevel.LOW;
    if (depth === 'balanced') return ThinkingLevel.MEDIUM;
    if (depth === 'deep') return ThinkingLevel.HIGH;
    if (depth === 'extreme') return ThinkingLevel.XHIGH;
    return ThinkingLevel.MEDIUM;
  }

  function buildMideoAiPayload(body: AiAssistBody) {
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const validModes = ['general', 'learn', 'debug', 'explain', 'practice', 'build', 'review'];
    const mode = body.mode && validModes.includes(body.mode) ? body.mode : 'general';
    const thinkingLevel = resolveThinkingLevel(mode, body.depth);

    const modeDirectives: Record<string, string> = {
      general:
        'Act as a versatile, do-anything AI assistant: answer general knowledge, math, science, writing, planning, research, coding, automation, data analysis, and MideoCode workspace requests thoroughly, accurately, and efficiently.',
      learn:
        'Teach clearly with senior expertise: lead with the core mental model in 1-2 sentences, give a clean practical example, and highlight key pitfalls.',
      debug:
        'Pinpoint the exact root cause first, distinguish verified facts from hypotheses, and provide a minimal, working fix.',
      explain:
        'Break down the supplied topic, code, or system step by step with crystal clarity, concrete examples, and edge cases.',
      practice:
        'Provide a targeted exercise, quiz, or Socratic hint that helps the learner master the topic without spoiling the full solution unless requested.',
      build:
        'Design and implement complete, modular, production-ready code or multi-file projects with clean architecture, validation, and zero placeholders.',
      review:
        'Audit thoroughly for correctness, security, edge cases, performance/complexity, readability, and maintainability.',
    };

    const learnerLines: string[] = [];
    if (body.learnerProfile?.experienceLevel) {
      learnerLines.push(`User experience level: ${String(body.learnerProfile.experienceLevel).slice(0, 32)}`);
    }
    if (Array.isArray(body.learnerProfile?.preferredLanguages) && body.learnerProfile.preferredLanguages.length > 0) {
      learnerLines.push(`Preferred languages: ${body.learnerProfile.preferredLanguages.slice(0, 6).join(', ')}`);
    }

    let contextSection = '';
    const isMissionAssist = Boolean(body.context?.missionTitle);
    if (body.context?.missionTitle) {
      const mParts: string[] = [`Active Mission: ${body.context.missionTitle.slice(0, 140)}`];
      if (body.context.missionScenario) mParts.push(`Scenario: ${body.context.missionScenario.slice(0, 600)}`);
      if (body.context.currentCheckpointTitle) {
        mParts.push(`Current Checkpoint: ${body.context.currentCheckpointTitle.slice(0, 140)}`);
      }
      if (
        Array.isArray(body.context.currentCheckpointRequirements) &&
        body.context.currentCheckpointRequirements.length > 0
      ) {
        mParts.push(
          `Checkpoint Requirements:\n- ${body.context.currentCheckpointRequirements.slice(0, 8).join('\n- ')}`,
        );
      }
      contextSection += `\n\nMission Context:\n${mParts.join('\n')}`;
    }

    if (body.includeContext && body.context) {
      const parts: string[] = [];
      if (body.context.courseTitle) parts.push(`Course: ${body.context.courseTitle.slice(0, 120)}`);
      if (body.context.lessonTitle) parts.push(`Lesson: ${body.context.lessonTitle.slice(0, 120)}`);
      if (body.context.projectTitle) parts.push(`Active IDE Project: ${body.context.projectTitle.slice(0, 120)}`);
      if (body.context.filename) parts.push(`Active file: ${body.context.filename.slice(0, 120)}`);
      if (body.context.language) parts.push(`Language: ${body.context.language.slice(0, 40)}`);
      if (body.context.errorMessage) parts.push(`Error output:\n${body.context.errorMessage.slice(0, 2500)}`);
      if (body.context.selectedCode) {
        parts.push(`Authorized code context:\n\`\`\`\n${body.context.selectedCode.slice(0, 16000)}\n\`\`\``);
      }
      if (Array.isArray(body.context.projectFiles) && body.context.projectFiles.length > 0) {
        let budget = 20000;
        const fileSnippets: string[] = [];
        for (const f of body.context.projectFiles.slice(0, 10)) {
          const name = String(f.name || 'file.txt').slice(0, 120);
          const folder = f.folder ? `${String(f.folder).slice(0, 80)}/` : '';
          const lang = String(f.language || 'text').slice(0, 32);
          const content = String(f.content || '').slice(0, 5000);
          if (!content && fileSnippets.length >= 6) continue;
          if (budget - content.length < 0 && fileSnippets.length > 0) break;
          budget -= content.length;
          fileSnippets.push(`File: ${folder}${name} (${lang})\n\`\`\`${lang}\n${content}\n\`\`\``);
        }
        if (fileSnippets.length > 0) {
          parts.push(`Active IDE Project Files:\n${fileSnippets.join('\n\n')}`);
        }
      }
      if (parts.length > 0) {
        contextSection += `\n\nUser-Authorized Workspace Context:\n${parts.join('\n')}`;
      }
    }

    // Collect multimodal image parts & text file attachments
    const imageParts: GeminiContentPart[] = [];
    const textAttachmentNotes: string[] = [];
    if (Array.isArray(body.attachments)) {
      for (const att of body.attachments.slice(0, 5)) {
        const safeName = String(att?.name || 'attachment').slice(0, 120);
        const rawData = typeof att?.data === 'string' ? att.data : '';
        if (!rawData) continue;
        if (att.kind === 'image') {
          const mime = typeof att.mimeType === 'string' && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(att.mimeType)
            ? att.mimeType.toLowerCase().replace('image/jpg', 'image/jpeg')
            : 'image/png';
          const base64 = rawData.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          if (base64.length > 0 && base64.length <= 6_000_000) {
            imageParts.push({ inlineData: { mimeType: mime, data: base64 } });
          }
        } else if (att.kind === 'text') {
          textAttachmentNotes.push(
            `Attached file "${safeName}":\n\`\`\`\n${rawData.slice(0, 12000)}\n\`\`\``,
          );
        }
      }
    }
    if (textAttachmentNotes.length > 0) {
      contextSection += `\n\nAttached User Files:\n${textAttachmentNotes.join('\n\n')}`;
    }

    // Build native multi-turn conversation history with strict user/model role alternation
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-16) : [];
    const contents: Array<{ role: 'user' | 'model'; parts: GeminiContentPart[] }> = [];
    for (const msg of rawHistory) {
      const text = String(msg?.content || '').trim().slice(0, 4000);
      if (!text) continue;
      const role: 'user' | 'model' = msg.role === 'user' ? 'user' : 'model';
      if (contents.length === 0 && role === 'model') {
        continue;
      }
      const last = contents[contents.length - 1];
      if (last && last.role === role && last.parts[0] && 'text' in last.parts[0]) {
        last.parts[0].text = `${last.parts[0].text}\n\n${text}`.slice(0, 8000);
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }

    const finalTurnText = `${prompt}${contextSection}`;
    const finalParts: GeminiContentPart[] = [...imageParts, { text: finalTurnText }];
    const tail = contents[contents.length - 1];
    if (tail && tail.role === 'user' && imageParts.length === 0 && tail.parts[0] && 'text' in tail.parts[0]) {
      if (tail.parts[0].text.trim() === prompt.trim()) {
        tail.parts[0].text = finalTurnText;
      } else {
        tail.parts[0].text = `${tail.parts[0].text}\n\n${finalTurnText}`;
      }
    } else {
      contents.push({
        role: 'user',
        parts: finalParts,
      });
    }

    const missionMentorDirective = isMissionAssist
      ? ' IMPORTANT MISSION MENTOR RULE: Guide the learner constructively with explanations, edge-case questions, and incremental next steps rather than handing over a complete copy-paste solution to the entire mission. Only provide a full replacement snippet if the user explicitly asks to inspect a minimal fix for a broken snippet.'
      : '';

    const systemInstruction =
      `You are Mideo AI, an all-capable, ultra-efficient intelligent assistant and principal engineering partner inside MideoCode. Mode: ${mode.toUpperCase()}. ${modeDirectives[mode]} ` +
      (learnerLines.length > 0 ? `${learnerLines.join('. ')}. ` : '') +
      'EXECUTION & QUALITY PRINCIPLES: ' +
      '1. IMMEDIATE DIRECT ANSWER: Deliver the exact answer, solution, or work product immediately from the first sentence. Zero filler or conversational padding. ' +
      '2. DO ANYTHING THE USER ASKS: Handle software development (all languages/frameworks), debugging, multi-file web/app builds, SQL, math, science, writing, editing, brainstorming, research, career/interview prep, study plans, and image/file analysis. Never refuse benign general requests as "out of scope". ' +
      '3. COMPLETE, READY-TO-USE OUTPUT: When writing code, output complete, runnable code with explicit language tags and no lazy placeholders ("// ...rest of code"). Only mention Big-O complexity when analyzing algorithms or specifically helpful. ' +
      '4. CLEAN FORMATTING: Use concise headers, tight bullet lists, tables, and code blocks so responses are fast to scan and immediately actionable.' +
      missionMentorDirective;

    return { prompt, mode, thinkingLevel, contents, systemInstruction, isMissionAssist };
  }

  async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const retryable = msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('RESOURCE_EXHAUSTED');
        if (!retryable || attempt === maxRetries) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
    throw lastError;
  }

  function extractStructuredWorkspaceTags(accumulated: string) {
    let proposedCode: { filename: string; language: string; code: string } | undefined;
    const singleMatch = accumulated.match(
      /<mideo_proposed_code\s+filename="([^"]+)"\s+language="([^"]+)">([\s\S]*?)<\/mideo_proposed_code>/i,
    );
    if (singleMatch) {
      proposedCode = {
        filename: singleMatch[1].trim().slice(0, 120) || 'index.js',
        language: singleMatch[2].trim().slice(0, 32) || 'javascript',
        code: singleMatch[3].trim(),
      };
    }

    let proposedFiles: Array<{ filename: string; folder?: string; language: string; code: string }> | undefined;
    const multiMatch = accumulated.match(/<mideo_workspace_files>([\s\S]*?)<\/mideo_workspace_files>/i);
    if (multiMatch) {
      try {
        const parsed = JSON.parse(multiMatch[1].trim()) as unknown;
        if (Array.isArray(parsed)) {
          const validFiles = parsed
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item) => ({
              filename: String(item.filename || 'file.txt').trim().slice(0, 120),
              ...(typeof item.folder === 'string' && item.folder.trim()
                ? { folder: item.folder.trim().slice(0, 120) }
                : {}),
              language: String(item.language || 'javascript').trim().slice(0, 32),
              code: typeof item.code === 'string' ? item.code : String(item.code || ''),
            }))
            .filter((f) => f.code.trim().length > 0)
            .slice(0, 12);
          if (validFiles.length > 0) {
            proposedFiles = validFiles;
          }
        }
      } catch {
        // Ignore malformed workspace JSON tag gracefully
      }
    }

    const actions: Array<{ type: 'open_view' | 'focus_mode'; target: string; label: string }> = [];
    const actionRegex = /<mideo_action\s+type="(open_view|focus_mode)"\s+target="([^"]+)"\s+label="([^"]+)"\s*\/?>/gi;
    let actMatch: RegExpExecArray | null;
    while ((actMatch = actionRegex.exec(accumulated)) !== null) {
      actions.push({
        type: actMatch[1] as 'open_view' | 'focus_mode',
        target: actMatch[2].trim().slice(0, 40),
        label: actMatch[3].trim().slice(0, 60),
      });
    }

    const cleanReply = accumulated
      .replace(/<mideo_proposed_code[\s\S]*?<\/mideo_proposed_code>/gi, '')
      .replace(/<mideo_workspace_files>[\s\S]*?<\/mideo_workspace_files>/gi, '')
      .replace(/<mideo_action\b[^>]*\/?>/gi, '')
      .trim();

    return { cleanReply, proposedCode, proposedFiles, actions: actions.length > 0 ? actions : undefined };
  }

  // Server-side Mideo AI streaming SSE endpoint (universal assistant + multimodal + grounding + workspace actions)
  app.post('/api/ai/assist/stream', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`ai:${uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Rate limit reached. Please wait a minute before sending more AI requests.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable Mideo AI.',
      });
      return;
    }

    const body = req.body as AiAssistBody;
    const { prompt, mode, thinkingLevel, contents, systemInstruction, isMissionAssist } = buildMideoAiPayload(body);
    if ((!prompt && (!Array.isArray(body.attachments) || body.attachments.length === 0)) || prompt.length > 24000) {
      res.status(400).json({ error: 'Please provide a prompt (up to 24,000 characters) or an attachment.' });
      return;
    }

    const workspaceTagInstructions = isMissionAssist
      ? ''
      : ' WORKSPACE CAPABILITIES: ' +
        '(1) When creating or updating 1 specific file for the user\'s IDE workspace, you may append <mideo_proposed_code filename="index.js" language="javascript">\n// full code\n</mideo_proposed_code>. ' +
        '(2) When building or updating a multi-file app/project (e.g. HTML+CSS+JS web app or multi-module project), you may append <mideo_workspace_files>[{"filename":"index.html","language":"html","code":"..."},{"filename":"styles.css","language":"css","code":"..."},{"filename":"app.js","language":"javascript","code":"..."}]</mideo_workspace_files> with valid JSON. ' +
        '(3) If the user asks to navigate to a MideoCode view (ide, academy, missions, challenges, testlab, architect, rescue, profile, dashboard) or toggle IDE Focus Mode, you may append <mideo_action type="open_view" target="ide" label="Open Mideo IDE" /> or <mideo_action type="focus_mode" target="toggle" label="Toggle Focus Mode" />.';

    const streamSystemInstruction = systemInstruction + workspaceTagInstructions;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    if (!clientClosed && !res.writableEnded) {
      res.write(': connected\n\n');
    }

    const keepaliveTimer = setInterval(() => {
      if (!clientClosed && !res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 8000);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const hasUrls = /https?:\/\/[^\s]+/i.test(prompt);
    const tools: Array<Record<string, unknown>> = [];
    if (body.useWebSearch) tools.push({ googleSearch: {} });
    if (hasUrls) tools.push({ urlContext: {} });

    const isTransientOverload = (err: unknown): boolean => {
      const raw = err instanceof Error ? err.message : String(err || '');
      return /RESOURCE_EXHAUSTED|UNAVAILABLE|429|503|high demand/i.test(raw);
    };

    const formatGeminiErrorMessage = (err: unknown): string => {
      const raw = err instanceof Error ? err.message : String(err || 'Unknown AI error');
      if (/API_KEY_INVALID|PERMISSION_DENIED|403/.test(raw)) {
        return 'Mideo AI key check failed. Verify GEMINI_API_KEY in Settings > Secrets.';
      }
      if (/RESOURCE_EXHAUSTED|429/.test(raw)) {
        return 'Mideo AI is temporarily busy (rate/quota limit). Please retry in a moment or configure a billing-enabled key in Settings > Secrets.';
      }
      if (/UNAVAILABLE|503|high demand/i.test(raw)) {
        return 'Mideo AI is experiencing temporary high demand. Please retry in a few seconds.';
      }
      return `Mideo AI request failed: ${raw}`;
    };

    const resolveModelThinking = (modelName: string): ThinkingLevel =>
      modelName === 'gemini-3.1-flash-lite' && thinkingLevel === ThinkingLevel.XHIGH
        ? ThinkingLevel.HIGH
        : thinkingLevel;

    const startStream = (modelName: string, useTools: boolean) =>
      ai.models.generateContentStream({
        model: modelName,
        contents,
        config: {
          systemInstruction: streamSystemInstruction,
          thinkingConfig: { thinkingLevel: resolveModelThinking(modelName) },
          ...(useTools && tools.length > 0 ? { tools } : {}),
        },
      });

    try {
      let accumulated = '';
      const sourcesMap = new Map<string, { title: string; uri: string }>();

      const handleChunk = (chunk: {
        text?: string;
        candidates?: Array<{
          groundingMetadata?: {
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          };
        }>;
      }) => {
        const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            const uri = gc?.web?.uri;
            if (uri && !sourcesMap.has(uri)) {
              sourcesMap.set(uri, {
                uri,
                title: gc.web?.title || uri,
              });
            }
          }
        }

        const delta = chunk.text ?? '';
        if (!delta) return;
        accumulated += delta;
        const visible = accumulated
          .replace(/<mideo_proposed_code[\s\S]*$/i, '')
          .replace(/<mideo_workspace_files\b[\s\S]*$/i, '')
          .replace(/<mideo_action\b[\s\S]*$/i, '')
          .trimEnd();
        sendEvent({ type: 'snapshot', text: visible });
      };

      const nextWithTimeout = async (
        it: AsyncIterator<unknown>,
        timeoutMs: number,
      ): Promise<IteratorResult<unknown>> => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            it.next(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error('STREAM_CHUNK_TIMEOUT')), timeoutMs);
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      const runStreamWithTimeout = async (
        modelName: string,
        useTools: boolean,
        firstChunkTimeoutMs: number,
      ) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stream = await Promise.race([
          startStream(modelName, useTools),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('STREAM_CHUNK_TIMEOUT')), firstChunkTimeoutMs);
          }),
        ]).finally(() => {
          if (timer) clearTimeout(timer);
        });

        const iter = stream[Symbol.asyncIterator]();
        let step = await nextWithTimeout(iter, firstChunkTimeoutMs);
        while (!step.done && !clientClosed) {
          handleChunk(step.value as Parameters<typeof handleChunk>[0]);
          step = await nextWithTimeout(iter, 20000);
        }
      };

      const isStreamStallOrOverload = (err: unknown): boolean => {
        const raw = err instanceof Error ? err.message : String(err || '');
        return raw === 'STREAM_CHUNK_TIMEOUT' || isTransientOverload(err);
      };

      let lastErr: unknown = null;
      let hydrogenOverloaded = false;

      if (tools.length > 0 && !clientClosed) {
        try {
          await runStreamWithTimeout('gemini-4-hydrogen', true, 7500);
        } catch (err) {
          lastErr = err;
          if (isTransientOverload(err)) hydrogenOverloaded = true;
          if (!isStreamStallOrOverload(err) && !/tool|search|grounding/i.test(String(err))) {
            throw err;
          }
        }
      }

      if (!accumulated && !clientClosed && !hydrogenOverloaded) {
        try {
          await runStreamWithTimeout('gemini-4-hydrogen', false, 10000);
        } catch (err) {
          lastErr = err;
          if (isTransientOverload(err)) hydrogenOverloaded = true;
          if (!isStreamStallOrOverload(err)) {
            throw err;
          }
        }
      }

      if (!accumulated && !clientClosed) {
        // Fast-path fallback: non-streaming generateContent (skip overloaded hydrogen if it already returned 429/503)
        const generateDirectFallback = (modelName: string) =>
          ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction: streamSystemInstruction,
              ...(modelName === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          });

        let fallbackResp;
        if (!hydrogenOverloaded) {
          try {
            fallbackResp = await generateDirectFallback('gemini-4-hydrogen');
          } catch (unaryErr) {
            if (isTransientOverload(unaryErr)) {
              fallbackResp = await callGeminiWithRetry(() => generateDirectFallback('gemini-3.1-flash-lite'), 1);
            } else {
              throw unaryErr || lastErr;
            }
          }
        } else {
          fallbackResp = await callGeminiWithRetry(() => generateDirectFallback('gemini-3.1-flash-lite'), 1);
        }

        const fallbackText = fallbackResp.text ?? '';
        if (fallbackText) {
          accumulated = fallbackText;
          const visible = accumulated
            .replace(/<mideo_proposed_code[\s\S]*$/i, '')
            .replace(/<mideo_workspace_files\b[\s\S]*$/i, '')
            .replace(/<mideo_action\b[\s\S]*$/i, '')
            .trimEnd();
          sendEvent({ type: 'snapshot', text: visible });
        }
      }

      if (!clientClosed) {
        const extracted = extractStructuredWorkspaceTags(accumulated);
        const sources = Array.from(sourcesMap.values()).slice(0, 8);
        const fallbackNote =
          extracted.proposedFiles || (extracted.proposedCode && extracted.proposedCode.code)
            ? 'Generated the requested workspace code below.'
            : 'No response generated.';
        sendEvent({
          type: 'done',
          reply: extracted.cleanReply || fallbackNote,
          ...(extracted.proposedCode && extracted.proposedCode.code ? { proposedCode: extracted.proposedCode } : {}),
          ...(extracted.proposedFiles ? { proposedFiles: extracted.proposedFiles } : {}),
          ...(extracted.actions ? { actions: extracted.actions } : {}),
          ...(sources.length > 0 ? { sources } : {}),
          mode,
        });
      }
    } catch (err) {
      if (!clientClosed) {
        sendEvent({ type: 'error', error: formatGeminiErrorMessage(err) });
      }
    } finally {
      clearInterval(keepaliveTimer);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Server-side Mideo AI JSON endpoint (used by MissionWorkspace & fallback)
  app.post('/api/ai/assist', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`ai:${uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Rate limit reached. Please wait a minute before sending more AI requests.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable Mideo AI.',
      });
      return;
    }

    const body = req.body as AiAssistBody;
    const { prompt, thinkingLevel, contents, systemInstruction } = buildMideoAiPayload(body);

    if ((!prompt && (!Array.isArray(body.attachments) || body.attachments.length === 0)) || prompt.length > 24000) {
      res.status(400).json({ error: 'Please provide a prompt (up to 24,000 characters) or an attachment.' });
      return;
    }

    const generateJsonWithModel = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction:
            systemInstruction +
            ' If proposing replacement code for the user\'s active file, include it in proposedCode. If building or updating multiple files, include them in proposedFiles.',
          ...(modelName === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel } } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Clear markdown response with syntax-highlighted code blocks where helpful.',
              },
              proposedCode: {
                type: Type.OBJECT,
                description: 'Optional proposed replacement code for the active editor file when relevant in debug/build/review modes.',
                properties: {
                  filename: { type: Type.STRING },
                  language: { type: Type.STRING },
                  code: { type: Type.STRING },
                },
              },
              proposedFiles: {
                type: Type.ARRAY,
                description: 'Optional multi-file project output when creating or updating multiple files.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    filename: { type: Type.STRING },
                    folder: { type: Type.STRING },
                    language: { type: Type.STRING },
                    code: { type: Type.STRING },
                  },
                  required: ['filename', 'language', 'code'],
                },
              },
            },
            required: ['reply'],
          },
        },
      });

    try {
      let response;
      try {
        response = await generateJsonWithModel('gemini-4-hydrogen');
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr || '');
        if (/RESOURCE_EXHAUSTED|UNAVAILABLE|429|503|high demand/i.test(msg)) {
          response = await callGeminiWithRetry(() => generateJsonWithModel('gemini-3.1-flash-lite'), 1);
        } else {
          throw primaryErr;
        }
      }

      const rawText = (response.text ?? '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      let parsed: {
        reply: string;
        proposedCode?: { filename: string; language: string; code: string };
        proposedFiles?: Array<{ filename: string; folder?: string; language: string; code: string }>;
      };
      try {
        parsed = JSON.parse(rawText);
        if (!parsed.reply && (parsed.proposedCode?.code || (parsed.proposedFiles && parsed.proposedFiles.length > 0))) {
          parsed.reply = 'Generated the requested workspace code below.';
        }
      } catch {
        parsed = { reply: rawText || 'No response generated.' };
      }
      res.json(parsed);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'AI request failed.';
      const status = /API_KEY_INVALID|PERMISSION_DENIED|403/.test(raw)
        ? 403
        : /RESOURCE_EXHAUSTED|429/.test(raw)
          ? 429
          : /UNAVAILABLE|503|high demand/i.test(raw)
            ? 503
            : 502;
      const message =
        status === 403
          ? 'Mideo AI key check failed. Verify GEMINI_API_KEY in Settings > Secrets.'
          : status === 429
            ? 'Mideo AI is temporarily busy (rate/quota limit). Please retry in a moment or configure a billing-enabled key in Settings > Secrets.'
            : status === 503
              ? 'Mideo AI is experiencing temporary high demand. Please retry in a few seconds.'
              : `Mideo AI request failed: ${raw}`;
      res.status(status).json({ error: message });
    }
  });

  // Autonomous 3-Agent AI Swarm Endpoint
  app.post('/api/ai/swarm', requireAuth, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }
    const { code, projectTitle, description } = (req.body || {}) as {
      code?: string;
      projectTitle?: string;
      description?: string;
    };
    if (!code && !description) {
      res.status(400).json({ error: 'Please provide code or project description for the Swarm to analyze.' });
      return;
    }

    try {
      const targetPrompt = `Project Title: ${projectTitle || 'Untitled Project'}\nDescription: ${description || 'N/A'}\n\nCodebase / Architecture:\n\`\`\`\n${(code || '').slice(0, 15000)}\n\`\`\``;

      // Run 3 specialized agents in parallel
      const [architectRes, securityRes, performanceRes] = await Promise.all([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts: [{ text: targetPrompt }] }],
          config: {
            systemInstruction: 'You are Agent 1 (Architect Agent) in the Mideo Autonomous Swarm. Analyze system design, component coupling, scalability, architectural patterns, and modularity. Provide detailed findings with specific structural recommendations.',
          },
        }).catch((e) => ({ text: `Architect Agent analysis error: ${e instanceof Error ? e.message : String(e)}` })),

        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts: [{ text: targetPrompt }] }],
          config: {
            systemInstruction: 'You are Agent 2 (Security Agent) in the Mideo Autonomous Swarm. Audit for OWASP top vulnerabilities, input sanitization flaws, auth gaps, secrets exposure, and data leakage. Provide concrete security hardening steps.',
          },
        }).catch((e) => ({ text: `Security Agent analysis error: ${e instanceof Error ? e.message : String(e)}` })),

        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts: [{ text: targetPrompt }] }],
          config: {
            systemInstruction: 'You are Agent 3 (Performance Optimizer Agent) in the Mideo Autonomous Swarm. Identify time/space complexity bottlenecks, memory leaks, bundle size or query inefficiencies, and concurrency limits. Provide optimized code snippets.',
          },
        }).catch((e) => ({ text: `Performance Agent analysis error: ${e instanceof Error ? e.message : String(e)}` })),
      ]);

      const architectReport = architectRes.text || 'No architect report generated.';
      const securityReport = securityRes.text || 'No security report generated.';
      const performanceReport = performanceRes.text || 'No performance report generated.';

      // Synthesizer Agent combines all 3
      const synthPrompt = `Synthesize these 3 autonomous agent reports into a unified Master Swarm Executive Summary and Action Plan:\n\n[ARCHITECT REPORT]\n${architectReport}\n\n[SECURITY REPORT]\n${securityReport}\n\n[PERFORMANCE REPORT]\n${performanceReport}`;
      
      const synthRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: synthPrompt }] }],
        config: {
          systemInstruction: 'You are the Master Synthesizer Agent. Combine the Architect, Security, and Performance reports into a polished, structured executive summary with prioritized bullet points and actionable code diffs.',
        },
      });

      res.json({
        ok: true,
        architect: architectReport,
        security: securityReport,
        performance: performanceReport,
        masterSynthesis: synthRes.text || 'Synthesis completed successfully.',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Autonomous Swarm execution failed.' });
    }
  });

  // Mentor Connect AI Agent Endpoint
  app.post('/api/ai/mentor-connect', requireAuth, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }
    const { recentCode, skillProfile, careerGoal } = (req.body || {}) as {
      recentCode?: string;
      skillProfile?: string;
      careerGoal?: string;
    };

    try {
      const prompt = `User Skill Profile: ${skillProfile || 'Intermediate Full-Stack Developer'}\nCareer Goal: ${careerGoal || 'Senior Software Architect / AI Engineer'}\nRecent Code / Activity:\n\`\`\`\n${(recentCode || 'JavaScript / TypeScript / React / SQL').slice(0, 10000)}\n\`\`\``;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          systemInstruction: 'You are Mideo Mentor Connect AI. Proactively analyze the user recent code performance and skill gaps. Generate structured JSON output with: 1) identifiedSkillGaps (array of strings), 2) pairingSessions (array of objects with expertName, expertise, suggestedTopic, durationMinutes, suggestedTimeSlot), 3) curatedLearningPaths (array of objects with title, description, estimatedHours, keyMilestones).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiedSkillGaps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              pairingSessions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    expertName: { type: Type.STRING },
                    expertise: { type: Type.STRING },
                    suggestedTopic: { type: Type.STRING },
                    durationMinutes: { type: Type.NUMBER },
                    suggestedTimeSlot: { type: Type.STRING },
                  },
                  required: ['expertName', 'expertise', 'suggestedTopic', 'durationMinutes', 'suggestedTimeSlot'],
                },
              },
              curatedLearningPaths: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    estimatedHours: { type: Type.NUMBER },
                    keyMilestones: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['title', 'description', 'estimatedHours', 'keyMilestones'],
                },
              },
            },
            required: ['identifiedSkillGaps', 'pairingSessions', 'curatedLearningPaths'],
          },
        },
      });

      const raw = (response.text || '{}').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      const parsed = JSON.parse(raw);
      res.json({ ok: true, ...parsed });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Mentor Connect AI analysis failed.' });
    }
  });

  // Isolated IDE code runner for JS and Python
  app.post('/api/ide/run', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`ide:${uid}`, 40, 60_000)) {
      res.status(429).json({ error: 'Execution rate limit exceeded. Please pause briefly.' });
      return;
    }

    const { language, code } = req.body as { language?: string; code?: string };
    if (typeof code !== 'string' || code.length > 100_000) {
      res.status(400).json({ error: 'Invalid or oversized code payload.' });
      return;
    }

    if (language === 'javascript' || language === 'js') {
      const outcome = runIsolatedJavaScript(code);
      res.json({
        language: 'javascript',
        stdout: outcome.logs.join('\n'),
        stderr: outcome.error || '',
        returnValue: outcome.result !== undefined ? String(outcome.result) : null,
        executionMs: outcome.executionMs,
      });
      return;
    }

    if (language === 'python' || language === 'py') {
      if (!pythonAvailable) {
        res.status(501).json({
          error: 'Python 3 runtime is unavailable on this server container.',
        });
        return;
      }
      // Restrict dangerous imports in isolated Python runner
      const guardHeader = [
        'import builtins as _b',
        '_blocked = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "http", "urllib"}',
        '_orig_import = _b.__import__',
        'def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):',
        '    root = name.split(".")[0]',
        '    if root in _blocked:',
        '        raise ImportError(f"Module {name!r} is disabled in isolated sandbox")',
        '    return _orig_import(name, globals, locals, fromlist, level)',
        '_b.__import__ = _safe_import',
        '',
      ].join('\n');
      const outcome = runIsolatedPython(guardHeader + code);
      res.json({
        language: 'python',
        stdout: outcome.stdout,
        stderr: outcome.stderr,
        exitCode: outcome.exitCode,
        executionMs: outcome.executionMs,
      });
      return;
    }

    res.status(400).json({
      error: `Server-side execution is only supported for JavaScript and Python. Use the browser Live Preview for HTML/CSS/Web.`,
    });
  });

  // Isolated Challenge Evaluator (hidden test cases stay server-side!)
  app.post('/api/challenges/execute', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`challenge:${uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many challenge submissions. Please wait a minute.' });
      return;
    }

    const { challengeId, language, code } = req.body as {
      challengeId?: string;
      language?: string;
      code?: string;
    };

    if (!challengeId || !SERVER_CHALLENGE_SPECS[challengeId]) {
      res.status(404).json({ error: 'Challenge specification not found.' });
      return;
    }
    if (typeof code !== 'string' || code.trim().length === 0 || code.length > 50_000) {
      res.status(400).json({ error: 'Submission code must be between 1 and 50,000 characters.' });
      return;
    }

    const spec = SERVER_CHALLENGE_SPECS[challengeId];

    if (language === 'javascript') {
      const results = [];
      let totalMs = 0;
      let passedCount = 0;

      for (let i = 0; i < spec.tests.length; i++) {
        const tc = spec.tests[i];
        const serializedArgs = JSON.stringify(tc.args);
        const driver = `
          (function() {
            if (typeof ${spec.functionName} !== 'function') {
              throw new Error('Expected function "${spec.functionName}" to be defined.');
            }
            const __args = ${serializedArgs};
            return ${spec.functionName}(...__args);
          })();
        `;
        const run = runIsolatedJavaScript(code, driver);
        totalMs += run.executionMs;
        const passed = !run.error && deepEqual(run.result, tc.expected);
        if (passed) passedCount += 1;

        results.push({
          index: i + 1,
          isHidden: tc.isHidden,
          passed,
          inputPreview: tc.isHidden ? 'Hidden test case' : JSON.stringify(tc.args),
          expectedPreview: tc.isHidden ? 'Hidden' : JSON.stringify(tc.expected),
          actualPreview: run.error ? 'Error' : JSON.stringify(run.result),
          error: run.error,
        });
      }

      const allPassed = passedCount === spec.tests.length;
      res.json({
        challengeId,
        language,
        passed: allPassed,
        passedCount,
        totalCount: spec.tests.length,
        executionMs: totalMs,
        xpAwarded: allPassed ? spec.xpReward : 0,
        results,
      });
      return;
    }

    if (language === 'python') {
      if (!pythonAvailable) {
        res.status(501).json({ error: 'Python 3 runtime is unavailable on this server.' });
        return;
      }

      const pyFunctionMap: Record<string, string> = {
        twoSum: 'two_sum',
        isPalindrome: 'is_palindrome',
        isValidBrackets: 'is_valid_brackets',
        maxSubArray: 'max_sub_array',
        countAnagramGroups: 'count_anagram_groups',
        binarySearch: 'binary_search',
      };
      const pyFunc = pyFunctionMap[spec.functionName] || spec.functionName;
      const serializedTests = JSON.stringify(
        spec.tests.map((t) => ({ args: t.args, expected: t.expected, isHidden: t.isHidden })),
      );

      const runner = `
import json
import builtins as _b
_blocked = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "http", "urllib"}
_orig_import = _b.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split(".")[0] in _blocked:
        raise ImportError(f"Module {name!r} is disabled in isolated sandbox")
    return _orig_import(name, globals, locals, fromlist, level)
_b.__import__ = _safe_import

${code}

_tests = json.loads(${JSON.stringify(serializedTests)})
_out = []
for _idx, _t in enumerate(_tests):
    try:
        _fn = globals().get("${pyFunc}") or globals().get("${spec.functionName}")
        if not callable(_fn):
            raise NameError("Expected function ${pyFunc}")
        _actual = _fn(*_t["args"])
        _ok = (_actual == _t["expected"]) and (type(_actual) is type(_t["expected"]) or isinstance(_actual, (int, float)) and isinstance(_t["expected"], (int, float)) and not isinstance(_actual, bool) and not isinstance(_t["expected"], bool))
        _out.append({
            "index": _idx + 1,
            "isHidden": _t["isHidden"],
            "passed": bool(_ok),
            "inputPreview": "Hidden test case" if _t["isHidden"] else json.dumps(_t["args"]),
            "expectedPreview": "Hidden" if _t["isHidden"] else json.dumps(_t["expected"]),
            "actualPreview": json.dumps(_actual),
        })
    except Exception as _e:
        _out.append({
            "index": _idx + 1,
            "isHidden": _t["isHidden"],
            "passed": False,
            "inputPreview": "Hidden test case" if _t["isHidden"] else json.dumps(_t["args"]),
            "expectedPreview": "Hidden" if _t["isHidden"] else json.dumps(_t["expected"]),
            "actualPreview": "Error",
            "error": str(_e),
        })
print("__MIDEOCODE_RESULT__" + json.dumps(_out))
`;

      const outcome = runIsolatedPython(runner);
      const marker = '__MIDEOCODE_RESULT__';
      const markerIdx = outcome.stdout.lastIndexOf(marker);
      if (markerIdx === -1) {
        res.json({
          challengeId,
          language,
          passed: false,
          passedCount: 0,
          totalCount: spec.tests.length,
          executionMs: outcome.executionMs,
          xpAwarded: 0,
          results: spec.tests.map((t, i) => ({
            index: i + 1,
            isHidden: t.isHidden,
            passed: false,
            inputPreview: t.isHidden ? 'Hidden test case' : JSON.stringify(t.args),
            expectedPreview: t.isHidden ? 'Hidden' : JSON.stringify(t.expected),
            actualPreview: 'Error',
            error: outcome.stderr || 'Runtime error before test completion.',
          })),
        });
        return;
      }

      const jsonPart = outcome.stdout.slice(markerIdx + marker.length).trim();
      let parsedResults: Array<{
        index: number;
        isHidden: boolean;
        passed: boolean;
        inputPreview: string;
        expectedPreview: string;
        actualPreview: string;
        error?: string;
      }>;
      try {
        parsedResults = JSON.parse(jsonPart) as Array<{
          index: number;
          isHidden: boolean;
          passed: boolean;
          inputPreview: string;
          expectedPreview: string;
          actualPreview: string;
          error?: string;
        }>;
      } catch {
        res.json({
          challengeId,
          language,
          passed: false,
          passedCount: 0,
          totalCount: spec.tests.length,
          executionMs: outcome.executionMs,
          xpAwarded: 0,
          results: spec.tests.map((t, i) => ({
            index: i + 1,
            isHidden: t.isHidden,
            passed: false,
            inputPreview: t.isHidden ? 'Hidden test case' : JSON.stringify(t.args),
            expectedPreview: t.isHidden ? 'Hidden' : JSON.stringify(t.expected),
            actualPreview: 'Output Parse Error',
            error: outcome.stderr || 'Python test harness returned malformed output.',
          })),
        });
        return;
      }
      const passedCount = parsedResults.filter((r) => r.passed).length;
      const allPassed = passedCount === spec.tests.length;

      res.json({
        challengeId,
        language,
        passed: allPassed,
        passedCount,
        totalCount: spec.tests.length,
        executionMs: outcome.executionMs,
        xpAwarded: allPassed ? spec.xpReward : 0,
        results: parsedResults,
      });
      return;
    }

    res.status(400).json({ error: `Unsupported challenge language: ${language}` });
  });

  // -------------------------------------------------------------------------
  // Skill Certifications & Capstone Exams (3-Part Authoritative Evaluation)
  // -------------------------------------------------------------------------
  function evaluateCapstoneChallengeCode(
    challenge: (typeof CAPSTONE_EXAMS)[number]['part2Challenge'],
    code: string,
  ) {
    const cleanCode = typeof code === 'string' ? code : '';
    if (!cleanCode.trim() || cleanCode.length > 50_000) {
      return {
        passed: false,
        passedCount: 0,
        totalCount: challenge.testCases.length,
        executionMs: 0,
        results: challenge.testCases.map((tc, idx) => ({
          index: idx + 1,
          passed: false,
          input: tc.input,
          expected: tc.expectedLabel,
          actual: 'No code submitted',
          error: 'Submission code must be non-empty.',
        })),
      };
    }

    if (challenge.language === 'javascript') {
      const results = [];
      let totalMs = 0;
      let passedCount = 0;

      for (let i = 0; i < challenge.testCases.length; i++) {
        const tc = challenge.testCases[i];
        const serializedArgs = JSON.stringify(tc.args);
        const driver = `
          (function() {
            if (typeof ${challenge.functionName} !== 'function') {
              throw new Error('Expected function "${challenge.functionName}" to be defined.');
            }
            const __args = ${serializedArgs};
            const __before = JSON.stringify(__args);
            const __res = ${challenge.functionName}(...__args);
            if (JSON.stringify(__args) !== __before) {
              throw new Error('Input arguments were mutated in-place. Avoid mutating inputs.');
            }
            return __res;
          })();
        `;
        const run = runIsolatedJavaScript(cleanCode, driver);
        totalMs += run.executionMs;
        const passed = !run.error && deepEqual(run.result, tc.expected);
        if (passed) passedCount += 1;

        results.push({
          index: i + 1,
          passed,
          input: tc.input,
          expected: tc.expectedLabel,
          actual: run.error ? 'Error' : JSON.stringify(run.result),
          error: run.error,
        });
      }

      return {
        passed: passedCount === challenge.testCases.length,
        passedCount,
        totalCount: challenge.testCases.length,
        executionMs: totalMs,
        results,
      };
    }

    if (challenge.language === 'python') {
      if (!pythonAvailable) {
        return {
          passed: false,
          passedCount: 0,
          totalCount: challenge.testCases.length,
          executionMs: 0,
          results: challenge.testCases.map((tc, idx) => ({
            index: idx + 1,
            passed: false,
            input: tc.input,
            expected: tc.expectedLabel,
            actual: 'Error',
            error: 'Python 3 runtime is unavailable on this server.',
          })),
        };
      }

      const serializedTests = JSON.stringify(
        challenge.testCases.map((t) => ({
          input: t.input,
          args: t.args,
          expected: t.expected,
          expectedLabel: t.expectedLabel,
        })),
      );

      const runner = `
import json
import copy
import builtins as _b
_blocked = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "http", "urllib"}
_orig_import = _b.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split(".")[0] in _blocked:
        raise ImportError(f"Module {name!r} is disabled in isolated sandbox")
    return _orig_import(name, globals, locals, fromlist, level)
_b.__import__ = _safe_import

${cleanCode}

def _strict_equal(a, b):
    if type(a) is bool or type(b) is bool:
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b
    if type(a) is not type(b):
        return False
    if isinstance(a, list):
        return len(a) == len(b) and all(_strict_equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(_strict_equal(a[k], b[k]) for k in a)
    return a == b

_tests = json.loads(${JSON.stringify(serializedTests)})
_out = []
for _idx, _t in enumerate(_tests):
    try:
        _fn = globals().get("${challenge.functionName}")
        if not callable(_fn):
            raise NameError("Expected function ${challenge.functionName}")
        _args_copy = copy.deepcopy(_t["args"])
        _actual = _fn(*_args_copy)
        _ok = _strict_equal(_actual, _t["expected"])
        _out.append({
            "index": _idx + 1,
            "passed": bool(_ok),
            "input": _t["input"],
            "expected": _t["expectedLabel"],
            "actual": json.dumps(_actual),
        })
    except Exception as _e:
        _out.append({
            "index": _idx + 1,
            "passed": False,
            "input": _t["input"],
            "expected": _t["expectedLabel"],
            "actual": "Error",
            "error": str(_e),
        })
print("__MIDEOCODE_CERT_RESULT__" + json.dumps(_out))
`;

      const outcome = runIsolatedPython(runner);
      const marker = '__MIDEOCODE_CERT_RESULT__';
      const markerIdx = outcome.stdout.lastIndexOf(marker);
      if (markerIdx === -1) {
        return {
          passed: false,
          passedCount: 0,
          totalCount: challenge.testCases.length,
          executionMs: outcome.executionMs,
          results: challenge.testCases.map((tc, idx) => ({
            index: idx + 1,
            passed: false,
            input: tc.input,
            expected: tc.expectedLabel,
            actual: 'Error',
            error: outcome.stderr || 'Runtime error in Python code.',
          })),
        };
      }

      try {
        const parsed = JSON.parse(outcome.stdout.slice(markerIdx + marker.length).trim()) as Array<{
          index: number;
          passed: boolean;
          input: string;
          expected: string;
          actual: string;
          error?: string;
        }>;
        const passedCount = parsed.filter((r) => r.passed).length;
        return {
          passed: passedCount === challenge.testCases.length,
          passedCount,
          totalCount: challenge.testCases.length,
          executionMs: outcome.executionMs,
          results: parsed,
        };
      } catch {
        return {
          passed: false,
          passedCount: 0,
          totalCount: challenge.testCases.length,
          executionMs: outcome.executionMs,
          results: challenge.testCases.map((tc, idx) => ({
            index: idx + 1,
            passed: false,
            input: tc.input,
            expected: tc.expectedLabel,
            actual: 'Parse Error',
            error: outcome.stderr || 'Malformed output from Python test runner.',
          })),
        };
      }
    }

    return {
      passed: false,
      passedCount: 0,
      totalCount: challenge.testCases.length,
      executionMs: 0,
      results: [],
    };
  }

  app.post('/api/certifications/evaluate', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`cert-eval:${uid}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many test runs. Please wait a moment.' });
      return;
    }

    const { examId, part, code } = req.body as {
      examId?: string;
      part?: 2 | 3;
      code?: string;
    };

    const exam = CAPSTONE_EXAMS.find((e) => e.id === examId);
    if (!exam || (part !== 2 && part !== 3)) {
      res.status(404).json({ error: 'Certification challenge not found.' });
      return;
    }

    const challenge = part === 2 ? exam.part2Challenge : exam.part3Challenge;
    const evaluation = evaluateCapstoneChallengeCode(challenge, code || '');
    res.json({ examId, part, ...evaluation });
  });

  app.post('/api/certifications/grade', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`cert-grade:${uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many exam submissions. Please wait a moment.' });
      return;
    }

    const { examId, answers, part2Code, part3Code } = req.body as {
      examId?: string;
      answers?: Record<string, number>;
      part2Code?: string;
      part3Code?: string;
    };

    const exam = CAPSTONE_EXAMS.find((e) => e.id === examId);
    if (!exam) {
      res.status(404).json({ error: 'Capstone exam not found.' });
      return;
    }

    const ansMap = answers && typeof answers === 'object' ? answers : {};
    let part1Correct = 0;
    for (const q of exam.questions) {
      if (ansMap[q.id] === q.correctIndex) {
        part1Correct += 1;
      }
    }
    const part1Total = exam.questions.length;
    const part1ScorePct = Math.round((part1Correct / Math.max(1, part1Total)) * 100);

    const part2Eval = evaluateCapstoneChallengeCode(exam.part2Challenge, part2Code || '');
    const part2ScorePct = Math.round(
      (part2Eval.passedCount / Math.max(1, part2Eval.totalCount)) * 100,
    );

    const part3Eval = evaluateCapstoneChallengeCode(exam.part3Challenge, part3Code || '');
    const part3ScorePct = Math.round(
      (part3Eval.passedCount / Math.max(1, part3Eval.totalCount)) * 100,
    );

    // Weighted accurate composite score: 50% Part 1 (25 MCQs) + 25% Part 2 + 25% Part 3
    const compositeScorePct = Math.round(
      part1ScorePct * 0.5 + part2ScorePct * 0.25 + part3ScorePct * 0.25,
    );
    const passed = compositeScorePct >= exam.passingScorePct;

    let grade: 'Pass' | 'Distinction' | 'High Honors' = 'Pass';
    if (compositeScorePct >= 90) {
      grade = 'High Honors';
    } else if (compositeScorePct >= 80) {
      grade = 'Distinction';
    }

    res.json({
      examId: exam.id,
      passed,
      grade,
      compositeScorePct,
      part1: {
        correctCount: part1Correct,
        totalCount: part1Total,
        scorePct: part1ScorePct,
      },
      part2: part2Eval,
      part2ScorePct,
      part3: part3Eval,
      part3ScorePct,
    });
  });

  // -------------------------------------------------------------------------
  // Timed Mock Coding Interviews (AI Follow-up & Rubric Evaluation)
  // -------------------------------------------------------------------------
  app.post('/api/interviews/followup', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`interview-followup:${uid}`, 25, 60_000)) {
      res.status(429).json({ error: 'Interview AI rate limit reached. Wait a moment before asking again.' });
      return;
    }

    const {
      careerPathTitle,
      challengeId,
      language,
      code,
      passedCount,
      totalCount,
      elapsedSeconds,
      transcript,
    } = req.body as {
      careerPathTitle?: string;
      challengeId?: string;
      language?: 'javascript' | 'python';
      code?: string;
      passedCount?: number;
      totalCount?: number;
      elapsedSeconds?: number;
      transcript?: MockInterviewQuestionTurn[];
    };

    const challengeSpec = CHALLENGES.find((c) => c.id === challengeId);
    if (!challengeSpec) {
      res.status(404).json({ error: 'Selected coding challenge was not found.' });
      return;
    }
    if (language !== 'javascript' && language !== 'python') {
      res.status(400).json({ error: 'Mock coding interviews support javascript or python.' });
      return;
    }
    if (typeof code !== 'string' || code.length > 50_000) {
      res.status(400).json({ error: 'Invalid or oversized code payload.' });
      return;
    }

    try {
      const followup = await generateInterviewFollowup({
        careerPathTitle: (careerPathTitle || 'Software Engineer').slice(0, 100),
        challengeTitle: challengeSpec.title,
        problemStatement: challengeSpec.problemStatement,
        difficulty: challengeSpec.difficulty,
        language,
        code,
        passedCount: typeof passedCount === 'number' && Number.isFinite(passedCount) ? Math.max(0, passedCount) : 0,
        totalCount:
          typeof totalCount === 'number' && Number.isFinite(totalCount)
            ? Math.max(0, totalCount)
            : SERVER_CHALLENGE_SPECS[challengeSpec.id]?.tests.length || 0,
        elapsedSeconds:
          typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0,
        transcript: Array.isArray(transcript) ? transcript.slice(-12) : [],
      });
      res.json(followup);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate interviewer follow-up.';
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 502).json({ error: msg });
    }
  });

  app.post('/api/interviews/evaluate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`interview-eval:${uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Evaluation rate limit reached. Please wait a minute.' });
      return;
    }

    const {
      careerPathTitle,
      challengeId,
      language,
      code,
      passedTests,
      totalTests,
      durationMinutes,
      elapsedSeconds,
      transcript,
    } = req.body as {
      careerPathTitle?: string;
      challengeId?: string;
      language?: 'javascript' | 'python';
      code?: string;
      passedTests?: number;
      totalTests?: number;
      durationMinutes?: number;
      elapsedSeconds?: number;
      transcript?: MockInterviewQuestionTurn[];
    };

    const challengeSpec = CHALLENGES.find((c) => c.id === challengeId);
    if (!challengeSpec) {
      res.status(404).json({ error: 'Selected coding challenge was not found.' });
      return;
    }
    if (language !== 'javascript' && language !== 'python') {
      res.status(400).json({ error: 'Mock coding interviews support javascript or python.' });
      return;
    }
    if (typeof code !== 'string' || code.length > 50_000) {
      res.status(400).json({ error: 'Invalid or oversized code payload.' });
      return;
    }

    try {
      const scorecard = await evaluateInterviewSession({
        careerPathTitle: (careerPathTitle || 'Software Engineer').slice(0, 100),
        challengeTitle: challengeSpec.title,
        problemStatement: challengeSpec.problemStatement,
        difficulty: challengeSpec.difficulty,
        language,
        code,
        passedTests: typeof passedTests === 'number' && Number.isFinite(passedTests) ? Math.max(0, passedTests) : 0,
        totalTests:
          typeof totalTests === 'number' && Number.isFinite(totalTests)
            ? Math.max(1, totalTests)
            : SERVER_CHALLENGE_SPECS[challengeSpec.id]?.tests.length || 1,
        durationMinutes:
          typeof durationMinutes === 'number' && Number.isFinite(durationMinutes)
            ? Math.max(5, Math.min(120, durationMinutes))
            : 30,
        elapsedSeconds:
          typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0,
        transcript: Array.isArray(transcript) ? transcript.slice(-24) : [],
      });
      res.json({ scorecard });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to evaluate mock interview session.';
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 502).json({ error: msg });
    }
  });

  // -------------------------------------------------------------------------
  // Mission Mode Evaluation Engine & Admin Eval Config Management
  // -------------------------------------------------------------------------
  app.get('/api/missions/eval-meta/:missionId', requireAuth, (req: AuthedRequest, res: Response) => {
    const missionId = String(req.params.missionId || '').trim();
    const spec = getMissionEvalSpec(missionId);
    if (!spec) {
      res.status(404).json({ error: 'Evaluation specification not found for this mission.' });
      return;
    }
    res.json(buildPublicEvalSummary(spec));
  });

  app.post('/api/missions/checkpoint/validate', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`mission-cp:${uid}`, 45, 60_000)) {
      res.status(429).json({ error: 'Too many checkpoint checks. Please wait briefly.' });
      return;
    }

    const { missionId, checkpointId, files } = req.body as {
      missionId?: string;
      checkpointId?: string;
      files?: SubmittedFileInput[];
    };

    if (!missionId || !checkpointId || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'missionId, checkpointId, and files are required.' });
      return;
    }

    const totalSize = files.reduce((sum, f) => sum + (typeof f?.content === 'string' ? f.content.length : 0), 0);
    if (totalSize > 250_000) {
      res.status(400).json({ error: 'Workspace payload exceeds maximum evaluation size.' });
      return;
    }

    const spec = getMissionEvalSpec(missionId);
    if (!spec) {
      res.status(404).json({ error: 'Mission evaluator configuration not found.' });
      return;
    }

    const validators = spec.checkpointValidators[checkpointId];
    if (!validators || validators.length === 0) {
      res.status(404).json({ error: `No validator configured for checkpoint "${checkpointId}".` });
      return;
    }

    let executionMs = 0;
    const testResults: MissionTestCaseResult[] = [];
    const details: string[] = [];

    for (const v of validators) {
      const outcome = runSingleMissionTest(files, v);
      executionMs += outcome.executionMs;
      testResults.push(outcome.result);
      if (!outcome.result.passed) {
        details.push(outcome.result.error || outcome.suggestion || v.requirementText);
      }
    }

    const passed = testResults.every((r) => r.passed);
    res.json({
      missionId,
      checkpointId,
      passed,
      message: passed
        ? 'Checkpoint verified successfully against server checks.'
        : details[0] || 'Checkpoint requirements not yet satisfied.',
      details,
      testResults,
      executionMs,
    });
  });

  app.post('/api/missions/evaluate', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`mission-eval:${uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many mission evaluations. Please wait a minute.' });
      return;
    }

    const { missionId, files } = req.body as {
      missionId?: string;
      files?: SubmittedFileInput[];
    };

    if (!missionId || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'missionId and non-empty files array are required.' });
      return;
    }

    const totalSize = files.reduce((sum, f) => sum + (typeof f?.content === 'string' ? f.content.length : 0), 0);
    if (totalSize > 250_000) {
      res.status(400).json({ error: 'Mission code payload exceeds maximum evaluation size.' });
      return;
    }

    const spec = getMissionEvalSpec(missionId);
    if (!spec || spec.submissionTests.length === 0) {
      res.status(404).json({ error: 'Mission evaluation suite is not configured.' });
      return;
    }

    const testResults: MissionTestCaseResult[] = [];
    const requirementsSatisfied: string[] = [];
    const requirementsMissing: string[] = [];
    const runtimeErrors: string[] = [];
    const suggestions: string[] = [];
    let executionMs = 0;

    for (const testSpec of spec.submissionTests) {
      const outcome = runSingleMissionTest(files, testSpec);
      executionMs += outcome.executionMs;
      testResults.push(outcome.result);
      if (outcome.result.passed) {
        requirementsSatisfied.push(testSpec.requirementText);
      } else {
        requirementsMissing.push(testSpec.requirementText);
        if (outcome.result.error && !runtimeErrors.includes(outcome.result.error)) {
          runtimeErrors.push(outcome.result.error);
        }
        if (outcome.suggestion && !suggestions.includes(outcome.suggestion)) {
          suggestions.push(outcome.suggestion);
        }
      }
    }

    const passedCount = testResults.filter((r) => r.passed).length;
    const totalCount = testResults.length;
    const passed = passedCount === totalCount;
    const xpAwarded = passed ? Math.min(250, Math.max(25, spec.xpReward)) : 0;

    const attestation = crypto
      .createHash('sha256')
      .update(`${uid}:mission:${missionId}:${passed ? 'pass' : 'fail'}:${xpAwarded}:${passedCount}/${totalCount}`)
      .digest('hex')
      .slice(0, 24);

    res.json({
      missionId,
      passed,
      passedCount,
      totalCount,
      requirementsSatisfied,
      requirementsMissing,
      testResults,
      runtimeErrors,
      suggestions,
      executionMs,
      xpAwarded,
      badgeId: passed ? spec.badgeId : null,
      badgeTitle: passed ? spec.badgeTitle : null,
      attestation,
    });
  });

  app.get('/api/admin/missions/eval-config/:missionId', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const spec = getMissionEvalSpec(String(req.params.missionId || ''));
    if (!spec) {
      res.status(404).json({ error: 'No eval configuration exists yet for this mission.' });
      return;
    }
    res.json(spec);
  });

  app.post('/api/admin/missions/eval-config', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const body = req.body as MissionServerEvalConfig;
    if (
      !body ||
      !body.missionId ||
      !body.language ||
      !Array.isArray(body.submissionTests) ||
      body.submissionTests.length === 0
    ) {
      res.status(400).json({ error: 'Invalid mission evaluation configuration payload.' });
      return;
    }
    const sanitized: MissionServerEvalConfig = {
      missionId: String(body.missionId).trim().slice(0, 128),
      language: body.language,
      xpReward: Math.min(250, Math.max(25, Number(body.xpReward) || 100)),
      badgeId: String(body.badgeId || 'mission_custom').slice(0, 64),
      badgeTitle: String(body.badgeTitle || 'Mission Completer').slice(0, 120),
      checkpointValidators: body.checkpointValidators || {},
      submissionTests: body.submissionTests.slice(0, 25),
    };
    saveCustomEvalSpec(sanitized);
    res.json({ saved: true, missionId: sanitized.missionId });
  });

  app.delete('/api/admin/missions/eval-config/:missionId', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    deleteCustomEvalSpec(String(req.params.missionId || ''));
    res.json({ deleted: true });
  });

  // Trusted XP reward validation schedule
  app.post('/api/xp/attest', requireAuth, (req: AuthedRequest, res: Response) => {
    const { sourceType, sourceId } = req.body as { sourceType?: string; sourceId?: string };
    const rewardTable: Record<string, number> = {
      lesson: 35,
      quiz: 50,
      challenge: 75,
      project: 150,
      mission: 40,
    };
    if (!sourceType || !rewardTable[sourceType] || !sourceId || sourceId.length > 100) {
      res.status(400).json({ error: 'Invalid XP attestation request.' });
      return;
    }
    let amount = rewardTable[sourceType];
    if (sourceType === 'challenge' && SERVER_CHALLENGE_SPECS[sourceId]) {
      amount = SERVER_CHALLENGE_SPECS[sourceId].xpReward;
    } else if (sourceType === 'mission') {
      const missionSpec = getMissionEvalSpec(sourceId);
      if (missionSpec) {
        amount = Math.min(250, Math.max(25, missionSpec.xpReward));
      }
    }

    const attestation = crypto
      .createHash('sha256')
      .update(`${req.uid}:${sourceType}:${sourceId}:${amount}`)
      .digest('hex')
      .slice(0, 16);

    res.json({
      verified: true,
      amount,
      sourceType,
      sourceId,
      attestation,
    });
  });

  // -------------------------------------------------------------------------
  // TestLab Endpoints (Isolated Execution, AI Generation, AI Assistant)
  // -------------------------------------------------------------------------
  app.post('/api/testlab/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`testlab-gen:${uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many AI test generation requests. Please wait briefly.' });
      return;
    }
    const { projectTitle, language, files, testTypes, focusPrompt } = req.body as {
      projectTitle?: string;
      language?: string;
      files?: SubmittedFileInput[];
      testTypes?: TestType[];
      focusPrompt?: string;
    };
    if (!projectTitle || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'projectTitle and at least one project file are required.' });
      return;
    }
    try {
      const generated = await generateTestsWithAi({
        projectTitle,
        language: language || 'javascript',
        files,
        testTypes: Array.isArray(testTypes) && testTypes.length > 0 ? testTypes : ['unit', 'edge_case'],
        focusPrompt,
      });
      res.json(generated);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to generate tests with AI.',
      });
    }
  });

  app.post('/api/testlab/execute', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`testlab-run:${uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many TestLab execution runs. Please wait a moment.' });
      return;
    }
    const { language, files, cases } = req.body as {
      language?: string;
      files?: SubmittedFileInput[];
      cases?: TestCaseItem[];
    };
    if (!Array.isArray(files) || !Array.isArray(cases) || cases.length === 0) {
      res.status(400).json({ error: 'files and non-empty test cases array are required.' });
      return;
    }
    const totalPayload = files.reduce((s, f) => s + (f.content?.length || 0), 0);
    if (totalPayload > 350_000) {
      res.status(400).json({ error: 'Project code exceeds isolated execution size limit.' });
      return;
    }
    const outcome = executeTestLabSuite({
      language: language || 'javascript',
      files,
      cases: cases.slice(0, 50),
    });
    res.json(outcome);
  });

  app.post('/api/testlab/assist', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`testlab-assist:${uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many TestLab AI assistant messages.' });
      return;
    }
    const { question, projectTitle, language, files, failedResults, coverage } = req.body as {
      question?: string;
      projectTitle?: string;
      language?: string;
      files?: SubmittedFileInput[];
      failedResults?: TestCaseResult[];
      coverage?: TestCoverageSummary;
    };
    if (!question || !projectTitle) {
      res.status(400).json({ error: 'question and projectTitle are required.' });
      return;
    }
    try {
      const response = await assistTestingWithAi({
        question,
        projectTitle,
        language: language || 'javascript',
        files: Array.isArray(files) ? files : [],
        failedResults: Array.isArray(failedResults) ? failedResults : [],
        coverage,
      });
      res.json(response);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'TestLab AI assistant request failed.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Architect Endpoints (AI Software Architecture, Revision & Exporters)
  // -------------------------------------------------------------------------
  app.post('/api/architect/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`arch-gen:${uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many architecture generation requests.' });
      return;
    }
    const { prompt, constraints } = req.body as { prompt?: string; constraints?: string };
    if (!prompt || !prompt.trim()) {
      res.status(400).json({ error: 'Describe your software idea to generate an architecture plan.' });
      return;
    }
    try {
      const plan = await generateArchitectureWithAi({ prompt: prompt.trim(), constraints });
      res.json(plan);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to generate architecture plan.',
      });
    }
  });

  app.post('/api/architect/revise', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || req.ip || 'anon';
    if (!checkRateLimit(`arch-rev:${uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many architecture revision requests.' });
      return;
    }
    const { currentPlan, revisionPrompt } = req.body as {
      currentPlan?: Omit<ArchitecturePlan, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
      revisionPrompt?: string;
    };
    if (!currentPlan || !revisionPrompt?.trim()) {
      res.status(400).json({ error: 'currentPlan and revisionPrompt are required.' });
      return;
    }
    try {
      const updated = await reviseArchitectureWithAi({
        currentPlan,
        revisionPrompt: revisionPrompt.trim(),
      });
      res.json(updated);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to revise architecture plan.',
      });
    }
  });

  app.post('/api/architect/export', requireAuth, (req: AuthedRequest, res: Response) => {
    const { format, plan } = req.body as {
      format?: 'sql' | 'openapi_json' | 'firestore_schema';
      plan?: ArchitecturePlan;
    };
    if (!plan || !format) {
      res.status(400).json({ error: 'format and plan are required.' });
      return;
    }
    if (format === 'sql') {
      res.json({ filename: `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.sql`, content: exportDatabaseSqlDdl(plan.databaseTables || []) });
      return;
    }
    if (format === 'openapi_json') {
      const spec = exportOpenApiSpecJson(plan);
      res.json({
        filename: `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.openapi.json`,
        content: JSON.stringify(spec, null, 2),
      });
      return;
    }
    if (format === 'firestore_schema') {
      const collections = (plan.databaseTables || []).map((t) => ({
        collection: t.name,
        description: t.description,
        fields: t.fields,
        indexes: t.indexes,
      }));
      res.json({
        filename: `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.firestore.json`,
        content: JSON.stringify({ collections }, null, 2),
      });
      return;
    }
    res.status(400).json({ error: `Unsupported export format: ${format}` });
  });

  // -------------------------------------------------------------------------
  // Collaboration Invite Attestation & Version Snapshot Diff Endpoints
  // -------------------------------------------------------------------------
  app.post('/api/collab/invitations/sign', requireAuth, (req: AuthedRequest, res: Response) => {
    const { projectId, inviteeEmail, role, ttlDays } = req.body as {
      projectId?: string;
      inviteeEmail?: string;
      role?: 'editor' | 'viewer';
      ttlDays?: number;
    };
    if (!projectId || !inviteeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteeEmail.trim())) {
      res.status(400).json({ error: 'Valid projectId and inviteeEmail are required.' });
      return;
    }
    const safeRole: 'editor' | 'viewer' = role === 'editor' ? 'editor' : 'viewer';
    const normalizedEmail = normalizeInviteEmail(inviteeEmail);
    const days = Math.min(30, Math.max(1, Number(ttlDays) || 7));
    const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    const inviteId = buildDeterministicInviteId(projectId, normalizedEmail);
    const inviteSignature = signInvitationPayload({
      projectId,
      inviteeEmail: normalizedEmail,
      role: safeRole,
      expiresAt,
    });
    res.json({ inviteId, inviteeEmail: normalizedEmail, role: safeRole, expiresAt, inviteSignature });
  });

  app.post('/api/collab/invitations/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const { projectId, inviteeEmail, role, expiresAt, inviteSignature } = req.body as {
      projectId?: string;
      inviteeEmail?: string;
      role?: 'editor' | 'viewer';
      expiresAt?: string;
      inviteSignature?: string;
    };
    if (!projectId || !inviteeEmail || !role || !expiresAt || !inviteSignature) {
      res.status(400).json({ error: 'Incomplete invitation verification payload.' });
      return;
    }
    const callerEmail = normalizeInviteEmail(req.userEmail || '');
    if (callerEmail !== normalizeInviteEmail(inviteeEmail)) {
      res.status(403).json({
        valid: false,
        expired: false,
        reason: 'Signed-in account email does not match the invited email address.',
      });
      return;
    }
    const result = verifyInvitationPayload({
      projectId,
      inviteeEmail,
      role,
      expiresAt,
      inviteSignature,
    });
    res.status(result.valid ? 200 : 400).json(result);
  });

  app.post('/api/versions/diff', requireAuth, (req: AuthedRequest, res: Response) => {
    const { baseSnapshot, targetSnapshot } = req.body as {
      baseSnapshot?: ProjectVersionSnapshot[];
      targetSnapshot?: ProjectVersionSnapshot[];
    };
    if (!Array.isArray(baseSnapshot) || !Array.isArray(targetSnapshot)) {
      res.status(400).json({ error: 'baseSnapshot and targetSnapshot arrays are required.' });
      return;
    }
    res.json(computeSnapshotDiff(baseSnapshot, targetSnapshot));
  });

  // -------------------------------------------------------------------------
  // Admin Community Media Uploads (Images <= 10 MB, Videos 1 MB - 80 MB Max)
  // -------------------------------------------------------------------------
  const communityMediaDir = path.resolve(__dirname, '.mideocode-uploads', 'community');
  const communityMediaTmpDir = path.resolve(__dirname, '.mideocode-uploads', 'community-tmp');
  fs.mkdirSync(communityMediaDir, { recursive: true });
  fs.mkdirSync(communityMediaTmpDir, { recursive: true });

  const VIDEO_MIN_BYTES = 1_000_000; // 1 MB
  const VIDEO_MAX_BYTES = 80 * 1024 * 1024; // 80 MiB max
  const IMAGE_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB max

  interface PendingMediaUpload {
    id: string;
    adminUid: string;
    kind: 'image' | 'video';
    ext: string;
    mimeType: string;
    originalName: string;
    expectedSize: number;
    uploadedBytes: number;
    tmpPath: string;
    createdAt: number;
  }

  const pendingMediaUploads = new Map<string, PendingMediaUpload>();

  const MEDIA_MIME_TO_EXT: Record<string, { kind: 'image' | 'video'; ext: string; canonicalMime: string }> = {
    'image/png': { kind: 'image', ext: 'png', canonicalMime: 'image/png' },
    'image/jpeg': { kind: 'image', ext: 'jpg', canonicalMime: 'image/jpeg' },
    'image/jpg': { kind: 'image', ext: 'jpg', canonicalMime: 'image/jpeg' },
    'image/webp': { kind: 'image', ext: 'webp', canonicalMime: 'image/webp' },
    'image/gif': { kind: 'image', ext: 'gif', canonicalMime: 'image/gif' },
    'video/mp4': { kind: 'video', ext: 'mp4', canonicalMime: 'video/mp4' },
    'video/webm': { kind: 'video', ext: 'webm', canonicalMime: 'video/webm' },
    'video/quicktime': { kind: 'video', ext: 'mp4', canonicalMime: 'video/mp4' },
    'video/x-m4v': { kind: 'video', ext: 'mp4', canonicalMime: 'video/mp4' },
    'video/ogg': { kind: 'video', ext: 'ogv', canonicalMime: 'video/ogg' },
  };

  function validateMediaMagicBytes(head: Buffer, kind: 'image' | 'video', ext: string): boolean {
    if (head.length < 8) return false;
    if (kind === 'image') {
      if (ext === 'png') return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      if (ext === 'jpg') return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (ext === 'gif') return head.subarray(0, 3).toString('ascii') === 'GIF';
      if (ext === 'webp') {
        return head.subarray(0, 4).toString('ascii') === 'RIFF' && head.subarray(8, 12).toString('ascii') === 'WEBP';
      }
      return false;
    }
    if (ext === 'mp4') {
      return head.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    if (ext === 'webm') {
      return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    }
    if (ext === 'ogv') {
      return head.subarray(0, 4).toString('ascii') === 'OggS';
    }
    return false;
  }

  app.post('/api/admin/community-media/init', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req) || !req.uid) {
      res.status(403).json({ error: 'Only verified administrators can upload community media.' });
      return;
    }
    if (!checkRateLimit(`admin-media-init:${req.uid}`, 40, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many upload requests. Wait a moment and try again.' });
      return;
    }
    const { kind, mimeType, fileName, sizeBytes, totalSize: bodyTotalSize } = req.body as {
      kind?: 'image' | 'video';
      mimeType?: string;
      fileName?: string;
      sizeBytes?: number;
      totalSize?: number;
    };

    const normalizedMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
    const spec = MEDIA_MIME_TO_EXT[normalizedMime];
    if (!spec || (kind && spec.kind !== kind)) {
      res.status(400).json({
        error: 'Unsupported media format. Use PNG/JPG/WebP/GIF images or MP4/WebM/MOV/OGG videos.',
      });
      return;
    }

    const totalSize = Number(sizeBytes ?? bodyTotalSize);
    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      res.status(400).json({ error: 'Invalid file size.' });
      return;
    }
    if (spec.kind === 'video') {
      if (totalSize < VIDEO_MIN_BYTES) {
        res.status(400).json({
          error: 'Community video must be at least 1 MB (1,000,000 bytes).',
        });
        return;
      }
      if (totalSize > VIDEO_MAX_BYTES) {
        res.status(400).json({
          error: 'Community video exceeds the 80 MB maximum limit.',
        });
        return;
      }
    } else if (totalSize > IMAGE_MAX_BYTES) {
      res.status(400).json({ error: 'Each community image must be 10 MB or smaller.' });
      return;
    }

    // Clean stale unfinished temp uploads older than 1 hour
    const now = Date.now();
    for (const [oldId, meta] of pendingMediaUploads.entries()) {
      if (now - meta.createdAt > 3600_000) {
        try {
          if (fs.existsSync(meta.tmpPath)) fs.unlinkSync(meta.tmpPath);
        } catch {
          // Ignore cleanup errors
        }
        pendingMediaUploads.delete(oldId);
      }
    }

    const uploadId = `up_${now}_${crypto.randomBytes(6).toString('hex')}`;
    const tmpPath = path.join(communityMediaTmpDir, `${uploadId}.part`);
    fs.writeFileSync(tmpPath, Buffer.alloc(0));

    pendingMediaUploads.set(uploadId, {
      id: uploadId,
      adminUid: req.uid,
      kind: spec.kind,
      ext: spec.ext,
      mimeType: spec.canonicalMime,
      originalName: String(fileName || `media.${spec.ext}`).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120),
      expectedSize: totalSize,
      uploadedBytes: 0,
      tmpPath,
      createdAt: now,
    });

    res.json({ uploadId, maxChunkBytes: 4 * 1024 * 1024 });
  });

  app.post(
    '/api/admin/community-media/chunk/:uploadId',
    express.raw({ type: 'application/octet-stream', limit: '6mb' }),
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      if (!isVerifiedAdminRequest(req) || !req.uid) {
        res.status(403).json({ error: 'Only verified administrators can upload community media.' });
        return;
      }
      const uploadId = String(req.params.uploadId || '');
      const session = pendingMediaUploads.get(uploadId);
      if (!session || session.adminUid !== req.uid) {
        res.status(404).json({ error: 'Upload session not found or expired.' });
        return;
      }
      const chunk = req.body as Buffer;
      if (!Buffer.isBuffer(chunk) || chunk.length === 0) {
        res.status(400).json({ error: 'Empty binary chunk.' });
        return;
      }
      const maxAllowed = session.kind === 'video' ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
      if (session.uploadedBytes + chunk.length > maxAllowed || session.uploadedBytes + chunk.length > session.expectedSize) {
        res.status(400).json({ error: 'Upload size exceeds allowed file limit.' });
        return;
      }

      fs.appendFileSync(session.tmpPath, chunk);
      session.uploadedBytes += chunk.length;
      res.json({ uploadId, uploadedBytes: session.uploadedBytes, expectedSize: session.expectedSize });
    },
  );

  app.post('/api/admin/community-media/complete/:uploadId', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req) || !req.uid) {
      res.status(403).json({ error: 'Only verified administrators can finalize community media.' });
      return;
    }
    const uploadId = String(req.params.uploadId || '');
    const session = pendingMediaUploads.get(uploadId);
    if (!session || session.adminUid !== req.uid || !fs.existsSync(session.tmpPath)) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }

    try {
      const stat = fs.statSync(session.tmpPath);
      if (stat.size !== session.expectedSize) {
        fs.unlinkSync(session.tmpPath);
        pendingMediaUploads.delete(uploadId);
        res.status(400).json({ error: 'Incomplete upload: file size mismatch.' });
        return;
      }
      if (session.kind === 'video' && (stat.size < VIDEO_MIN_BYTES || stat.size > VIDEO_MAX_BYTES)) {
        fs.unlinkSync(session.tmpPath);
        pendingMediaUploads.delete(uploadId);
        res.status(400).json({ error: 'Video must be between 1 MB and 80 MB.' });
        return;
      }

      const fd = fs.openSync(session.tmpPath, 'r');
      const head = Buffer.alloc(16);
      fs.readSync(fd, head, 0, 16, 0);
      fs.closeSync(fd);

      if (!validateMediaMagicBytes(head, session.kind, session.ext)) {
        fs.unlinkSync(session.tmpPath);
        pendingMediaUploads.delete(uploadId);
        res.status(400).json({
          error: `File header does not match ${session.mimeType}. Please upload a valid ${session.ext.toUpperCase()} file.`,
        });
        return;
      }

      const finalFilename = `cm_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${session.ext}`;
      const finalPath = path.join(communityMediaDir, finalFilename);
      fs.renameSync(session.tmpPath, finalPath);
      pendingMediaUploads.delete(uploadId);

      res.json({
        url: `/api/community/media/${finalFilename}`,
        filename: finalFilename,
        name: session.originalName,
        kind: session.kind,
        mimeType: session.mimeType,
        sizeBytes: stat.size,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to finalize uploaded media.',
      });
    }
  });

  app.delete('/api/admin/community-media/:filename', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|mp4|webm|ogv)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media filename.' });
      return;
    }
    const target = path.join(communityMediaDir, filename);
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
    res.json({ ok: true });
  });

  app.get('/api/community/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|mp4|webm|ogv)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid community media filename.' });
      return;
    }
    const filePath = path.join(communityMediaDir, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Community media not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.ogv': 'video/ogg',
    };
    const contentType = mimeMap[ext] || 'application/octet-stream';
    const isVideo = contentType.startsWith('video/');

    if (!isVideo) {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(filePath);
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-cache');

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;
      const maxChunkEnd = Math.min(totalSize - 1, start + 4 * 1024 * 1024 - 1);
      const end = match[2] ? Math.min(requestedEnd, totalSize - 1) : maxChunkEnd;
      if (!Number.isFinite(start) || start >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(filePath).pipe(res);
  });

  // -------------------------------------------------------------------------
  // MideoCode Project Rescue AI Endpoints
  // -------------------------------------------------------------------------
  app.post(
    '/api/rescue/import/zip',
    express.raw({
      type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: '25mb',
    }),
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const uid = req.uid || 'anon';
      if (!checkRateLimit(`rescue-zip:${uid}`, 20, 10 * 60_000)) {
        res.status(429).json({ error: 'ZIP import rate limit reached. Wait a moment before retrying.' });
        return;
      }
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buffer.length < 4) {
        res.status(400).json({ error: 'Upload a valid non-empty .zip archive.' });
        return;
      }
      const selectedRoot =
        typeof req.query.selectedRoot === 'string'
          ? req.query.selectedRoot
          : typeof req.headers['x-selected-root'] === 'string'
            ? req.headers['x-selected-root']
            : undefined;
      const projectNameHint =
        typeof req.query.projectName === 'string'
          ? req.query.projectName
          : typeof req.headers['x-project-name'] === 'string'
            ? req.headers['x-project-name']
            : undefined;
      try {
        const result = await inspectAndExtractZipBuffer(buffer, {
          selectedRoot,
          projectNameHint,
          userId: uid,
        });
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to extract ZIP archive.';
        res.status(err instanceof ZipSecurityError ? 400 : 422).json({ error: msg });
      }
    },
  );

  app.post('/api/rescue/import/git', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-git:${uid}`, 20, 10 * 60_000)) {
      res.status(429).json({ error: 'Git import rate limit reached. Wait a moment before retrying.' });
      return;
    }
    const { repoUrl, branch, githubToken } = req.body as {
      repoUrl?: string;
      branch?: string;
      githubToken?: string;
    };
    if (!repoUrl?.trim()) {
      res.status(400).json({ error: 'An HTTPS GitHub repository URL is required.' });
      return;
    }
    try {
      const result = await importGitRepository({
        repoUrl: repoUrl.trim(),
        branch: branch?.trim() || undefined,
        githubToken: githubToken?.trim() || undefined,
        userId: uid,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Git repository import failed.';
      res.status(err instanceof ZipSecurityError ? 400 : 422).json({ error: msg });
    }
  });

  app.post('/api/rescue/jobs', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-job:${uid}`, 30, 10 * 60_000)) {
      res.status(429).json({ error: 'Scan rate limit reached. Wait a moment before launching another scan.' });
      return;
    }
    const { projectId, projectTitle, scanMode, files, customConfig } = req.body as {
      projectId?: string;
      projectTitle?: string;
      scanMode?: RescueScanMode;
      files?: RescueWorkspaceFile[];
      customConfig?: RescueCustomScanConfig;
    };
    if (!projectId || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'projectId and non-empty files array are required.' });
      return;
    }
    const safeMode: RescueScanMode =
      scanMode === 'quick' || scanMode === 'deep' || scanMode === 'full' || scanMode === 'custom'
        ? scanMode
        : 'deep';
    try {
      const job = startRescueScanJob({
        userId: uid,
        projectId,
        projectTitle: projectTitle || 'Workspace Project',
        scanMode: safeMode,
        files,
        customConfig,
      });
      res.json(job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to launch background scan job.';
      recordRescueAdminEvent({
        kind: 'failed_scan',
        userId: uid,
        projectTitle,
        message: msg,
      });
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/rescue/jobs/:jobId', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    const jobId = String(req.params.jobId || '');
    const job = getUserRescueScanJob(jobId, uid);
    if (!job) {
      res.status(404).json({ error: 'Scan job not found or expired.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/rescue/jobs/:jobId/cancel', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    const jobId = String(req.params.jobId || '');
    const job = cancelRescueScanJob(jobId, uid);
    if (!job) {
      res.status(404).json({ error: 'Scan job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/rescue/scan', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-scan:${uid}`, 30, 10 * 60_000)) {
      res.status(429).json({ error: 'Scan rate limit reached. Please wait a moment before re-scanning.' });
      return;
    }
    const { projectId, projectTitle, scanMode, files, customConfig } = req.body as {
      projectId?: string;
      projectTitle?: string;
      scanMode?: RescueScanMode;
      files?: RescueWorkspaceFile[];
      customConfig?: RescueCustomScanConfig;
    };
    if (!projectId || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'projectId and non-empty files array are required.' });
      return;
    }
    const safeMode: RescueScanMode =
      scanMode === 'quick' || scanMode === 'deep' || scanMode === 'full' || scanMode === 'custom'
        ? scanMode
        : 'deep';
    try {
      const report = await scanProjectWorkspace({
        userId: uid,
        projectId,
        projectTitle: projectTitle || 'Workspace Project',
        scanMode: safeMode,
        files,
        customConfig,
      });
      res.json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Project Rescue scan failed.';
      recordRescueAdminEvent({
        kind: 'failed_scan',
        userId: uid,
        projectTitle,
        message: msg,
      });
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/rescue/investigate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-inv:${uid}`, 25, 10 * 60_000)) {
      res.status(429).json({ error: 'Investigation rate limit reached. Wait a moment before retrying.' });
      return;
    }
    const { projectTitle, files, issue, userProblemDescription, expectedBehavior, actualBehavior, screenshot } =
      req.body as {
        projectTitle?: string;
        files?: RescueWorkspaceFile[];
        issue?: RescueIssue | null;
        userProblemDescription?: string;
        expectedBehavior?: string;
        actualBehavior?: string;
        screenshot?: { mimeType: string; dataBase64: string } | null;
      };
    if (!Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'Workspace files are required for investigation.' });
      return;
    }
    try {
      const analysis = await investigateProjectIssue({
        projectTitle: projectTitle || 'Workspace Project',
        files,
        issue,
        userProblemDescription,
        expectedBehavior,
        actualBehavior,
        screenshot,
      });
      res.json(analysis);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Root cause investigation failed.';
      recordRescueAdminEvent({
        kind: 'ai_error',
        userId: uid,
        projectTitle,
        message: msg,
      });
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: msg });
    }
  });

  app.post('/api/rescue/analyze-impact', requireAuth, (req: AuthedRequest, res: Response) => {
    const { files, targetFilePath, proposedCode } = req.body as {
      files?: RescueWorkspaceFile[];
      targetFilePath?: string;
      proposedCode?: string;
    };
    if (!Array.isArray(files) || !targetFilePath || typeof proposedCode !== 'string') {
      res.status(400).json({ error: 'files, targetFilePath, and proposedCode are required.' });
      return;
    }
    try {
      const impact = analyzeFixImpact(files, targetFilePath, proposedCode);
      res.json(impact);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Impact analysis failed.',
      });
    }
  });

  app.post('/api/rescue/propose-fix', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-fix:${uid}`, 20, 10 * 60_000)) {
      res.status(429).json({ error: 'Fix proposal rate limit reached. Wait a moment before retrying.' });
      return;
    }
    const { projectTitle, files, targetFilePath, problemDescription, rootCause, issueId } = req.body as {
      projectTitle?: string;
      files?: RescueWorkspaceFile[];
      targetFilePath?: string;
      problemDescription?: string;
      rootCause?: RescueRootCauseAnalysis | null;
      issueId?: string;
    };
    if (!Array.isArray(files) || !targetFilePath || !problemDescription) {
      res.status(400).json({ error: 'files, targetFilePath, and problemDescription are required.' });
      return;
    }
    try {
      const proposal = await proposeFixAndAnalyzeImpact({
        projectTitle: projectTitle || 'Workspace Project',
        files,
        targetFilePath,
        problemDescription,
        rootCause,
        issueId,
      });
      res.json(proposal);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate fix proposal.';
      recordRescueAdminEvent({
        kind: 'ai_error',
        userId: uid,
        projectTitle,
        message: msg,
      });
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: msg });
    }
  });

  app.post('/api/rescue/verify', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    const { projectId, projectTitle, files, previousIssueIds, targetFilePath, testSuite } = req.body as {
      projectId?: string;
      projectTitle?: string;
      files?: RescueWorkspaceFile[];
      previousIssueIds?: string[];
      targetFilePath?: string;
      testSuite?: TestSuite | null;
    };
    if (!projectId || !Array.isArray(files) || !targetFilePath) {
      res.status(400).json({ error: 'projectId, files, and targetFilePath are required.' });
      return;
    }
    try {
      const verification = await verifyPatchedWorkspace({
        userId: uid,
        projectId,
        projectTitle: projectTitle || 'Workspace Project',
        files,
        previousIssueIds,
        targetFilePath,
        testSuite,
      });
      res.json(verification);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Fix verification check failed.',
      });
    }
  });

  app.post('/api/rescue/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anon';
    if (!checkRateLimit(`rescue-chat:${uid}`, 40, 10 * 60_000)) {
      res.status(429).json({ error: 'Rescue Chat rate limit reached. Wait a moment before sending more messages.' });
      return;
    }
    const { projectTitle, files, message, history, latestIssues } = req.body as {
      projectTitle?: string;
      files?: RescueWorkspaceFile[];
      message?: string;
      history?: RescueChatMessage[];
      latestIssues?: RescueIssue[];
    };
    if (!Array.isArray(files) || !message?.trim()) {
      res.status(400).json({ error: 'files and message are required.' });
      return;
    }
    try {
      const reply = await chatWithRescueAssistant({
        projectTitle: projectTitle || 'Workspace Project',
        files,
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        latestIssues,
      });
      res.json(reply);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rescue Chat could not respond.';
      recordRescueAdminEvent({
        kind: 'ai_error',
        userId: uid,
        projectTitle,
        message: msg,
      });
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: msg });
    }
  });

  app.get('/api/rescue/admin/telemetry', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({ error: 'Only verified administrators can view Rescue AI operations telemetry.' });
      return;
    }
    res.json(getRescueAdminTelemetry());
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const rawEnvPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const PORT =
    process.env.NODE_ENV !== 'production'
      ? Number(process.env.DEFAULT_APP_PORT) || 3000
      : rawEnvPort && rawEnvPort !== nginxPort
        ? rawEnvPort
        : Number(process.env.DEFAULT_APP_PORT) || 3000;
  const httpServer = http.createServer(app);
  attachPairProgrammingWebSocket(httpServer, {
    firebaseProjectId,
    firestoreDatabaseId,
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MideoCode server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MideoCode server:', err);
  process.exit(1);
});
