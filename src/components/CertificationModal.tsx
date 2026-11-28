import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  ExternalLink,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { UserCertification } from '../types/mideocode';

interface CertificationModalProps {
  certification: UserCertification | null;
  onClose: () => void;
}

export function CertificationModal({ certification, onClose }: CertificationModalProps) {
  const [copied, setCopied] = useState(false);

  if (!certification) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(certification.verificationCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const gradeColors: Record<string, string> = {
    'High Honors': 'text-amber-500 border-amber-500/40 bg-amber-500/10',
    'Distinction': 'text-blue-500 border-blue-500/40 bg-blue-500/10',
    'Pass': 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10',
  };

  const currentGradeStyle = gradeColors[certification.grade] || gradeColors.Pass;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:p-0 print:bg-white print:static"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#080D1A] border-2 border-amber-500/40 dark:border-amber-500/30 shadow-2xl p-6 sm:p-10 relative overflow-hidden print:border-none print:shadow-none print:max-w-none print:w-full print:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Certificate Watermark / Guilloche Background Flourishes */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-amber-500/5 via-blue-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-indigo-500/5 via-emerald-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />

        {/* Decorative inner certificate frame border */}
        <div className="absolute inset-3 sm:inset-4 rounded-xl border border-amber-500/20 dark:border-amber-400/20 pointer-events-none" />

        {/* Action Header (Hidden in Print) */}
        <div className="flex items-center justify-between pb-6 border-b border-slate-200 dark:border-slate-800 relative z-10 print:hidden">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Verified Cryptographic Credential
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Body */}
        <div className="relative z-10 text-center pt-6 sm:pt-8 pb-4 space-y-6">
          {/* Logo & Seal Header */}
          <div className="space-y-2">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-tr from-amber-500 to-amber-300 shadow-lg text-slate-950 font-black text-2xl mx-auto border-2 border-amber-200">
              <Award className="w-9 h-9 text-slate-950" />
            </div>
            <h2 className="text-xs uppercase tracking-[0.25em] font-extrabold text-amber-600 dark:text-amber-400">
              MideoCode Institute of Technical Excellence
            </h2>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-wide">
              Certificate of Technical Mastery
            </h3>
          </div>

          {/* Presentation Statement */}
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 italic">
            This official credential confirms that
          </p>

          {/* Recipient Name */}
          <div className="py-2 border-b-2 border-amber-500/40 max-w-md mx-auto">
            <h4 className="text-2xl sm:text-3xl font-serif font-black text-slate-900 dark:text-white tracking-wider">
              {certification.userName}
            </h4>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
            has successfully passed the comprehensive Capstone Examination, demonstrating rigorous theoretical systems architecture knowledge and practical algorithmic engineering competency in
          </p>

          {/* Exam Title */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1528] border border-slate-200 dark:border-slate-800 max-w-xl mx-auto space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {certification.category}
            </span>
            <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {certification.examTitle}
            </h5>
            <div className="flex items-center justify-center gap-3 pt-1">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${currentGradeStyle}`}>
                Grade: {certification.grade}
              </span>
              <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-400">
                Score: {certification.scorePct}%
              </span>
            </div>
          </div>

          {/* Verified Competencies */}
          {certification.competencies && certification.competencies.length > 0 && (
            <div className="max-w-xl mx-auto pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Demonstrated Engineering Competencies
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {certification.competencies.map((comp, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                    {comp}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Signatures & Verification Footer */}
          <div className="pt-6 sm:pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-6 items-end text-left">
            <div>
              <p className="text-[11px] text-slate-400 font-mono">Date Issued</p>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">
                {certification.issueDate}
              </p>
              <p className="text-[10px] text-slate-400 mt-1">MideoCode Registry</p>
            </div>

            <div className="text-center sm:text-center">
              <div className="inline-flex flex-col items-center">
                <div className="w-12 h-12 rounded-full border border-amber-500/50 flex items-center justify-center text-amber-500 bg-amber-500/10 mb-1">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-mono tracking-widest text-amber-600 dark:text-amber-400 uppercase font-semibold">
                  Authenticated
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-[11px] text-slate-400 font-mono">Verification Code</p>
              <div className="flex items-center sm:justify-end gap-1.5 mt-0.5">
                <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {certification.verificationCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="Copy verification code"
                  aria-label="Copy verification code"
                  className="p-1 rounded text-slate-400 hover:text-slate-200 cursor-pointer print:hidden"
                >
                  {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 font-mono">
                ID: {certification.id.slice(0, 18)}...
              </p>
            </div>
          </div>
        </div>

        {/* Print note */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/60 text-center text-[11px] text-slate-400 flex items-center justify-center gap-2 print:hidden">
          <span>This digital credential is authenticated on the MideoCode Cloud Registry.</span>
          <ExternalLink className="w-3 h-3 text-slate-400" />
        </div>
      </div>
    </div>
  );
}
