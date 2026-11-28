import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Bug,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  Play,
  RotateCcw,
  Sparkles,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useMideo } from '../context/MideoContext';
import { fetchWithAuthAndRetry, tryReadJson } from '../services/authService';
import { issueUserCertification, recordDeveloperActivity } from '../services/dataService';
import type { CapstoneExam, CapstoneExamChallenge, UserCertification } from '../types/mideocode';

interface CapstoneExamRunnerProps {
  exam: CapstoneExam;
  onClose: () => void;
  onPassed: (cert: UserCertification) => void;
}

interface TestCaseEvalResult {
  index: number;
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  error?: string;
}

interface GradedExamReport {
  passed: boolean;
  grade: 'Pass' | 'Distinction' | 'High Honors';
  compositeScorePct: number;
  part1: {
    correctCount: number;
    totalCount: number;
    scorePct: number;
  };
  part2: {
    passed: boolean;
    passedCount: number;
    totalCount: number;
    results: TestCaseEvalResult[];
  };
  part2ScorePct: number;
  part3: {
    passed: boolean;
    passedCount: number;
    totalCount: number;
    results: TestCaseEvalResult[];
  };
  part3ScorePct: number;
  cert?: UserCertification;
}

export function CapstoneExamRunner({ exam, onClose, onPassed }: CapstoneExamRunnerProps) {
  const { firebaseUser, profile, grantXp, refreshUserData, notify } = useMideo();

  // 3-Part navigation state
  const [activeSection, setActiveSection] = useState<'part1' | 'part2' | 'part3'>('part1');
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);

  // Timer state
  const [secondsRemaining, setSecondsRemaining] = useState(exam.timeLimitMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(true);

  // User Responses across all 3 parts
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [part2Code, setPart2Code] = useState(exam.part2Challenge.starterCode);
  const [part3Code, setPart3Code] = useState(exam.part3Challenge.starterCode);

  // Live test runner states for Part 2 & Part 3
  const [runningPartTests, setRunningPartTests] = useState<2 | 3 | null>(null);
  const [part2TestResults, setPart2TestResults] = useState<TestCaseEvalResult[]>([]);
  const [part3TestResults, setPart3TestResults] = useState<TestCaseEvalResult[]>([]);

  // Final submission & report state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [examResult, setExamResult] = useState<GradedExamReport | null>(null);

  const submittedOnceRef = useRef(false);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const answeredQuestionsCount = Object.keys(selectedAnswers).length;
  const totalQuestions = exam.questions.length;

  // Authoritative Server Test Execution for Part 2 or Part 3
  const runServerChallengeEvaluation = useCallback(
    async (part: 2 | 3, code: string) => {
      const challenge = part === 2 ? exam.part2Challenge : exam.part3Challenge;
      const res = await fetchWithAuthAndRetry('/api/certifications/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId: exam.id, part, code }),
      });
      const data = await tryReadJson<{
        passed: boolean;
        passedCount: number;
        totalCount: number;
        results: TestCaseEvalResult[];
        error?: string;
      }>(res);

      if (!res.ok || !data) {
        throw new Error(data?.error || `Failed to evaluate ${challenge.partLabel}`);
      }
      return data;
    },
    [exam.id, exam.part2Challenge, exam.part3Challenge],
  );

  const handleRunChallengeTests = async (part: 2 | 3) => {
    const code = part === 2 ? part2Code : part3Code;
    setRunningPartTests(part);
    try {
      const evalData = await runServerChallengeEvaluation(part, code);
      if (part === 2) {
        setPart2TestResults(evalData.results);
      } else {
        setPart3TestResults(evalData.results);
      }
      if (evalData.passed) {
        notify('success', `Part ${part}: All ${evalData.totalCount} test cases passed!`);
      } else {
        notify(
          'info',
          `Part ${part}: ${evalData.passedCount}/${evalData.totalCount} test cases passed. Review failures below.`,
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to execute test cases.');
    } finally {
      setRunningPartTests(null);
    }
  };

  const handleFinalSubmit = useCallback(
    async (timeExpired = false) => {
      if (submittedOnceRef.current || examResult !== null) return;
      submittedOnceRef.current = true;
      setIsSubmitting(true);
      setTimerRunning(false);

      try {
        const res = await fetchWithAuthAndRetry('/api/certifications/grade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: exam.id,
            answers: selectedAnswers,
            part2Code,
            part3Code,
          }),
        });

        const graded = await tryReadJson<GradedExamReport & { error?: string }>(res);
        if (!res.ok || !graded) {
          throw new Error(graded?.error || 'Server grading failed.');
        }

        // Sync latest evaluated test results
        setPart2TestResults(graded.part2.results);
        setPart3TestResults(graded.part3.results);

        let issuedCert: UserCertification | undefined;

        if (graded.passed && firebaseUser && profile) {
          issuedCert = await issueUserCertification(
            firebaseUser.uid,
            profile.displayName || firebaseUser.email || 'Engineer',
            exam.id,
            exam.title,
            exam.category,
            graded.compositeScorePct,
            graded.grade,
            exam.competencies,
          );

          await grantXp(
            'challenge',
            `cert_${exam.id}`,
            `Earned Certification: ${exam.title}`,
          ).catch(() => {});

          recordDeveloperActivity(firebaseUser.uid, {
            category: 'challenge',
            action: `Earned Certification: ${exam.title} (${graded.grade} - ${graded.compositeScorePct}%)`,
            language: exam.part2Challenge.language,
            scorePct: graded.compositeScorePct,
          }).catch(() => {});

          await refreshUserData();
          notify(
            'success',
            `Congratulations! You scored ${graded.compositeScorePct}% (${graded.grade}) and earned your official certification!`,
          );
        } else if (timeExpired) {
          notify('error', 'Exam timer expired. Your 3-part assessment was automatically graded.');
        } else {
          notify(
            'info',
            `Graded at ${graded.compositeScorePct}%. Required passing threshold is ${exam.passingScorePct}%.`,
          );
        }

        setExamResult({
          ...graded,
          cert: issuedCert,
        });
      } catch (err) {
        submittedOnceRef.current = false;
        notify('error', err instanceof Error ? err.message : 'Failed to score exam.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      exam.id,
      exam.title,
      exam.category,
      exam.competencies,
      exam.passingScorePct,
      exam.part2Challenge.language,
      examResult,
      firebaseUser,
      grantXp,
      notify,
      part2Code,
      part3Code,
      profile,
      refreshUserData,
      selectedAnswers,
    ],
  );

  // Live countdown timer
  useEffect(() => {
    if (!timerRunning || examResult !== null) return;

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTimerRunning(false);
          handleFinalSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timerRunning, examResult, handleFinalSubmit]);

  const currentQ = exam.questions[currentQuestionIdx];

  const getLanguageExtensions = useMemo(() => {
    return (lang: 'javascript' | 'python') => (lang === 'python' ? [python()] : [javascript()]);
  }, []);

  const renderChallengeWorkspace = (
    partNum: 2 | 3,
    challenge: CapstoneExamChallenge,
    code: string,
    setCode: (val: string) => void,
    results: TestCaseEvalResult[],
  ) => {
    const passedTestsCount = results.filter((r) => r.passed).length;

    return (
      <div className="space-y-5">
        {/* Problem & Bug Description Header */}
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080D1A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                {partNum === 2 ? <Bug className="w-3.5 h-3.5" /> : <Wrench className="w-3.5 h-3.5" />}
                {challenge.partLabel}
              </span>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {challenge.title}
              </h3>
            </div>
            <span className="text-xs uppercase font-mono px-2.5 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
              {challenge.language} · 25% of Exam Score
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {challenge.problemStatement}
          </p>

          <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Broken Code Notice: </strong>
              {challenge.bugSummary}
            </div>
          </div>
        </div>

        {/* Interactive Code Editor Toolbar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Code2 className="w-4 h-4 text-blue-500" />
              Debug &amp; Correct Function: <code className="font-mono text-indigo-400">{challenge.functionName}</code>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCode(challenge.starterCode);
                  if (partNum === 2) setPart2TestResults([]);
                  else setPart3TestResults([]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Buggy Starter Code
              </button>
              <button
                type="button"
                onClick={() => handleRunChallengeTests(partNum)}
                disabled={runningPartTests !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer shadow-sm"
              >
                <Play className="w-3.5 h-3.5" />
                {runningPartTests === partNum ? 'Running Tests...' : `Run Part ${partNum} Tests`}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden shadow-inner">
            <CodeMirror
              value={code}
              height="310px"
              theme={oneDark}
              extensions={getLanguageExtensions(challenge.language)}
              onChange={(value) => setCode(value)}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                foldGutter: true,
                bracketMatching: true,
                autocompletion: true,
              }}
            />
          </div>
        </div>

        {/* Live Verification Test Cases & Outputs */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080D1A] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Automated Verification Suite ({challenge.testCases.length} Test Cases)
            </span>
            {results.length > 0 && (
              <span
                className={`text-xs font-mono font-bold ${
                  passedTestsCount === challenge.testCases.length
                    ? 'text-emerald-500'
                    : 'text-amber-500'
                }`}
              >
                {passedTestsCount}/{challenge.testCases.length} Passed (
                {Math.round((passedTestsCount / challenge.testCases.length) * 100)}%)
              </span>
            )}
          </div>

          <div className="space-y-2">
            {challenge.testCases.map((tc, idx) => {
              const evalRow = results[idx];
              return (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    !evalRow
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40'
                      : evalRow.passed
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      Test #{idx + 1}: {tc.description}
                    </span>
                    {evalRow ? (
                      <span
                        className={`font-semibold flex items-center gap-1 shrink-0 ${
                          evalRow.passed ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {evalRow.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        {evalRow.passed ? 'PASSED' : 'FAILED'}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-400">Not run yet</span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                    Input: {tc.input}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                    Expected: {tc.expectedLabel}
                    {evalRow ? ` | Your Output: ${evalRow.actual}` : ''}
                  </p>
                  {evalRow?.error && (
                    <p className="text-[11px] text-rose-500 font-mono break-all">
                      Error: {evalRow.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setActiveSection(partNum === 2 ? 'part1' : 'part2')}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            ← Back to {partNum === 2 ? 'Part 1 (25 Questions)' : 'Part 2 (Debug Buggy Code)'}
          </button>

          {partNum === 2 ? (
            <button
              type="button"
              onClick={() => setActiveSection('part3')}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Proceed to Part 3: Correct Wrong Code →
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleFinalSubmit(false)}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSubmitting ? 'Grading All 3 Parts...' : 'Submit Final Exam for Certification'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl max-h-[94vh] flex flex-col rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <header className="px-6 py-4 bg-slate-50 dark:bg-[#0A0F1D] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  {exam.category}
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  Passing Score: {exam.passingScorePct}% · 3-Part Graded Capstone
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5">
                {exam.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {examResult === null && (
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-xs font-bold ${
                  secondsRemaining < 180
                    ? 'border-rose-500 bg-rose-500/10 text-rose-500 animate-pulse'
                    : secondsRemaining < 600
                      ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatTimer(secondsRemaining)}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit exam"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* 3-Part Section Navigation Tabs */}
        {examResult === null && (
          <div className="px-6 py-2.5 bg-slate-100/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('part1')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeSection === 'part1'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Part 1: Theory ({answeredQuestionsCount}/{totalQuestions}) · 50%
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('part2')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeSection === 'part2'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Bug className="w-3.5 h-3.5" />
                Part 2: Fix Buggy Code · 25%
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('part3')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeSection === 'part3'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Part 3: Correct Wrong Code · 25%
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleFinalSubmit(false)}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isSubmitting ? 'Grading All 3 Parts...' : 'Submit Final Exam'}
            </button>
          </div>
        )}

        {/* Exam Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {examResult ? (
            /* Final Graded Report Screen */
            <div className="space-y-6 py-2">
              <div
                className={`p-6 sm:p-8 rounded-2xl border text-center space-y-4 ${
                  examResult.passed
                    ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/20'
                    : 'border-rose-500/40 bg-rose-500/5 dark:bg-rose-950/20'
                }`}
              >
                <div
                  className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center text-3xl font-black ${
                    examResult.passed
                      ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {examResult.passed ? <Award className="w-9 h-9" /> : <XCircle className="w-9 h-9" />}
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                    {examResult.passed ? 'Capstone Examination Passed!' : 'Exam Threshold Not Reached'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-lg mx-auto">
                    {examResult.passed
                      ? `Outstanding performance! You scored ${examResult.compositeScorePct}% overall and earned the ${examResult.grade} credential.`
                      : `You scored ${examResult.compositeScorePct}% overall. A minimum weighted score of ${exam.passingScorePct}% is required across all 3 parts.`}
                  </p>
                </div>

                {/* Accurate 4-Tile Weighted Score Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto pt-2">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800 text-center">
                    <p className="text-[11px] text-slate-500">Part 1: Theory (50%)</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 font-mono">
                      {examResult.part1.scorePct}%
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {examResult.part1.correctCount}/{examResult.part1.totalCount} correct
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800 text-center">
                    <p className="text-[11px] text-slate-500">Part 2: Bug Fix (25%)</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 font-mono">
                      {examResult.part2ScorePct}%
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {examResult.part2.passedCount}/{examResult.part2.totalCount} tests
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800 text-center">
                    <p className="text-[11px] text-slate-500">Part 3: Correction (25%)</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 font-mono">
                      {examResult.part3ScorePct}%
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {examResult.part3.passedCount}/{examResult.part3.totalCount} tests
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800 text-center">
                    <p className="text-[11px] text-slate-500">Final Weighted Score</p>
                    <p
                      className={`text-xl font-bold mt-1 font-mono ${
                        examResult.passed ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {examResult.compositeScorePct}%
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {examResult.passed ? examResult.grade : `Need ${exam.passingScorePct}%`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                  {examResult.passed && examResult.cert && (
                    <button
                      type="button"
                      onClick={() => onPassed(examResult.cert!)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shadow-md cursor-pointer"
                    >
                      <Award className="w-4 h-4" />
                      View Official Digital Certificate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      submittedOnceRef.current = false;
                      setSelectedAnswers({});
                      setPart2Code(exam.part2Challenge.starterCode);
                      setPart3Code(exam.part3Challenge.starterCode);
                      setPart2TestResults([]);
                      setPart3TestResults([]);
                      setSecondsRemaining(exam.timeLimitMinutes * 60);
                      setTimerRunning(true);
                      setExamResult(null);
                      setActiveSection('part1');
                      setCurrentQuestionIdx(0);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake Examination
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-white cursor-pointer"
                  >
                    Close &amp; Return to Academy
                  </button>
                </div>
              </div>

              {/* Part 2 & Part 3 Detailed Test Review */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Part 2 Results', res: examResult.part2 },
                  { label: 'Part 3 Results', res: examResult.part3 },
                ].map((block, bIdx) => (
                  <div
                    key={bIdx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080D1A] space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-900 dark:text-white">{block.label}</span>
                      <span className={block.res.passed ? 'text-emerald-500' : 'text-amber-500'}>
                        {block.res.passedCount}/{block.res.totalCount} Passed
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {block.res.results.map((tc) => (
                        <div
                          key={tc.index}
                          className={`p-2 rounded-lg border text-[11px] font-mono ${
                            tc.passed
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-500'
                              : 'border-rose-500/30 bg-rose-500/5 text-rose-400'
                          }`}
                        >
                          Test #{tc.index}: {tc.passed ? 'PASSED' : `FAILED (got ${tc.actual})`}
                          {tc.error ? ` — ${tc.error}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Part 1 All 25 Questions Review */}
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-500" />
                  Part 1 Review ({examResult.part1.correctCount}/{examResult.part1.totalCount} Correct)
                </h4>
                <div className="space-y-3">
                  {exam.questions.map((q, idx) => {
                    const chosen = selectedAnswers[q.id];
                    const isCorrect = chosen === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-xl border space-y-2 text-xs ${
                          isCorrect
                            ? 'border-emerald-500/30 bg-emerald-500/5'
                            : 'border-rose-500/30 bg-rose-500/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Question {idx + 1}: {q.topic}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 ${
                              isCorrect ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {isCorrect ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            {isCorrect ? 'Correct' : chosen === undefined ? 'Unanswered' : 'Incorrect'}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{q.prompt}</p>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                          {chosen !== undefined && !isCorrect && (
                            <p className="text-rose-400">
                              <strong>Your Answer: </strong>
                              {q.options[chosen]}
                            </p>
                          )}
                          <p className="text-emerald-500">
                            <strong>Correct Answer: </strong>
                            {q.options[q.correctIndex]}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            <strong>Explanation: </strong>
                            {q.explanation}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : activeSection === 'part1' ? (
            /* Part 1: 25 Multiple-Choice Questions */
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  {exam.questions.map((q, idx) => {
                    const isAnswered = selectedAnswers[q.id] !== undefined;
                    const isCurrent = idx === currentQuestionIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentQuestionIdx(idx)}
                        className={`w-7 h-7 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-blue-600 text-white ring-2 ring-blue-500/50'
                            : isAnswered
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-100 dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800 hover:border-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs font-mono text-slate-500 shrink-0">
                  Question {currentQuestionIdx + 1} of {totalQuestions}
                </span>
              </div>

              <div className="p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080D1A] space-y-4">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    Topic: {currentQ.topic}
                  </span>
                  {selectedAnswers[currentQ.id] !== undefined && (
                    <span className="text-xs text-emerald-500 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Answered
                    </span>
                  )}
                </div>

                <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-relaxed">
                  {currentQ.prompt}
                </p>

                <div className="space-y-2.5 pt-2">
                  {currentQ.options.map((opt, optIdx) => {
                    const isSelected = selectedAnswers[currentQ.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [currentQ.id]: optIdx }))
                        }
                        className={`w-full p-4 rounded-xl border text-left text-xs sm:text-sm transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-300 font-medium shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border mt-0.5 shrink-0 flex items-center justify-center ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-400'
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <span className="leading-relaxed">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentQuestionIdx((p) => Math.max(0, p - 1))}
                  disabled={currentQuestionIdx === 0}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  ← Previous Question
                </button>

                {currentQuestionIdx < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQuestionIdx((p) => Math.min(totalQuestions - 1, p + 1))}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Next Question →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSection('part2')}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Proceed to Part 2: Fix Buggy Code →
                  </button>
                )}
              </div>
            </div>
          ) : activeSection === 'part2' ? (
            renderChallengeWorkspace(
              2,
              exam.part2Challenge,
              part2Code,
              setPart2Code,
              part2TestResults,
            )
          ) : (
            renderChallengeWorkspace(
              3,
              exam.part3Challenge,
              part3Code,
              setPart3Code,
              part3TestResults,
            )
          )}
        </div>
      </div>
    </div>
  );
}
