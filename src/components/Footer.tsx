import React, { useState } from 'react';
import { Mail, Phone, MessageSquare, Sparkles, Heart, ShieldCheck, ExternalLink, X } from 'lucide-react';

export function Footer() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <footer className="mt-12 py-6 px-6 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0D1322]/80 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800 dark:text-slate-200">MideoCode</span>
          <span>·</span>
          <span>Next-Generation AI Developer Workspace &amp; Academy</span>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-500" />
            About the Creator
          </button>
          <span>·</span>
          <span>Crafted with <Heart className="w-3 h-3 inline text-rose-500 fill-current" /> by Enoch Ayomide</span>
        </div>
      </footer>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-6 shadow-2xl relative">
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-violet-600 to-rose-600 flex items-center justify-center text-white font-bold text-2xl shadow-lg">
                EA
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Enoch Ayomide</h2>
                <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold mt-0.5">
                  Creator, Founder &amp; Lead Software Architect of MideoCode
                </p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-500" />
                  Inspiration &amp; Vision Behind MideoCode
                </h3>
                <p>
                  MideoCode was born out of a deep passion to democratize world-class software engineering education and provide developers with an all-in-one, lightning-fast collaborative ecosystem. The vision is to bridge the gap between learning and production-grade building—empowering individuals to master coding through immersive missions, live 1v1 Versus battles, AI-powered mentorship, and real-world project rescue.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <h4 className="font-semibold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                  Creator Contact &amp; Collaboration
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href="mailto:Enochayomide2013@gmail.com"
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 flex items-center gap-3 transition-colors"
                  >
                    <Mail className="w-4 h-4 text-blue-500 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Email</div>
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                        Enochayomide2013@gmail.com
                      </div>
                    </div>
                  </a>

                  <a
                    href="tel:+2348032813855"
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 flex items-center gap-3 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Phone</div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">+234 8032813855</div>
                    </div>
                  </a>

                  <a
                    href="https://wa.me/2348160108460"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 flex items-center gap-3 transition-colors sm:col-span-2"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="flex-1 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">WhatsApp</div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">+234 8160108460</div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                        Chat on WhatsApp <ExternalLink className="w-3 h-3" />
                      </span>
                    </div>
                  </a>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Verified Creator Profile
              </span>
              <button
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
