import { useState } from 'react';
import { GraduationCap, Users, Sparkles, Calendar, Clock, CheckCircle, ArrowRight, BookOpen, Play } from 'lucide-react';
import { useMideo } from '../context/MideoContext';

interface MentorSession {
  expertName: string;
  expertise: string;
  suggestedTopic: string;
  durationMinutes: number;
  suggestedTimeSlot: string;
}

interface LearningPathItem {
  title: string;
  description: string;
  estimatedHours: number;
  keyMilestones: string[];
}

export function MentorConnectView() {
  const { notify, profile } = useMideo();
  const [skillProfile, setSkillProfile] = useState(profile?.experienceLevel ? `${profile.experienceLevel} full-stack developer interested in ${(profile.preferredLanguages || []).join(', ')}` : 'Intermediate JavaScript & React developer');
  const [careerGoal, setCareerGoal] = useState(profile?.learningGoals?.[0] || 'Senior Software Engineer / Distributed Systems');
  const [recentCode, setRecentCode] = useState('// Recent code activity\nasync function fetchUserData(userId) {\n  const res = await db.query("SELECT * FROM users WHERE id = ?", [userId]);\n  return res[0];\n}');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    identifiedSkillGaps: string[];
    pairingSessions: MentorSession[];
    curatedLearningPaths: LearningPathItem[];
  } | null>(null);
  const [bookedSessions, setBookedSessions] = useState<Record<string, boolean>>({});

  const analyzeMentorConnect = async () => {
    setLoading(true);
    setResult(null);
    try {
      const token = localStorage.getItem('mideocode_session_token') || sessionStorage.getItem('mideocode_session_token');
      const res = await fetch('/api/ai/mentor-connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          skillProfile,
          careerGoal,
          recentCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Mentor Connect analysis failed.');
      setResult(data);
      notify('success', 'Mentor Connect AI successfully analyzed your performance & skill gaps!');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to run Mentor Connect analysis.');
    } finally {
      setLoading(false);
    }
  };

  const bookSession = (idx: number, expertName: string) => {
    setBookedSessions((prev) => ({ ...prev, [idx]: true }));
    notify('success', `Successfully booked 1-on-1 virtual pairing session with ${expertName}! Calendar invite sent.`);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <GraduationCap className="w-4 h-4" /> Mentor Connect
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Proactive AI Mentor & Virtual Pairing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            AI agents analyze your recent code performance, identify skill gaps, and match you with expert 1-on-1 virtual pairing sessions and curated learning paths.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4 bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-500" /> Performance Profile
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Skill & Experience Profile</label>
            <input
              type="text"
              value={skillProfile}
              onChange={(e) => setSkillProfile(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Career Goal</label>
            <input
              type="text"
              value={careerGoal}
              onChange={(e) => setCareerGoal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Recent Code / Snippet</label>
            <textarea
              rows={8}
              value={recentCode}
              onChange={(e) => setRecentCode(e.target.value)}
              className="w-full font-mono text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            onClick={analyzeMentorConnect}
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-blue-600/20"
          >
            {loading ? <GraduationCap className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
            {loading ? 'AI Analyzing Skill Gaps...' : 'Run Mentor Connect Analysis'}
          </button>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {!result && !loading && (
            <div className="h-full min-h-[400px] bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center">
              <GraduationCap className="w-12 h-12 text-blue-500/40 mb-3 animate-pulse" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Discover Your Personalized Mentorship Match</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
                Trigger the Mentor Connect agent to analyze your code performance, pinpoint skill gaps, and book virtual pairing sessions with expert engineers.
              </p>
            </div>
          )}

          {loading && (
            <div className="h-full min-h-[400px] bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">AI Mentor Agent Analyzing Code & Skill Gaps...</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Evaluating code complexity, concurrency patterns, and matching top industry mentors.
              </p>
            </div>
          )}

          {result && !loading && (
            <div className="space-y-6">
              {/* Identified Skill Gaps */}
              <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" /> Identified Skill Gaps & Opportunities
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.identifiedSkillGaps.map((gap, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      <span>{gap}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 1-on-1 Pairing Sessions */}
              <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-500" /> Recommended 1-on-1 Virtual Pairing Sessions
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  {result.pairingSessions.map((session, idx) => {
                    const booked = Boolean(bookedSessions[idx]);
                    return (
                      <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{session.expertName}</span>
                            <span className="px-2 py-0.5 rounded-full bg-blue-600/10 text-blue-600 dark:text-blue-400 text-[10px] font-semibold">
                              {session.expertise}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">Topic: {session.suggestedTopic}</p>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500">
                            <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {session.durationMinutes} mins</span>
                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {session.suggestedTimeSlot}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => bookSession(idx, session.expertName)}
                          disabled={booked}
                          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                            booked ? 'bg-emerald-600 text-white cursor-default' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20'
                          }`}
                        >
                          {booked ? <CheckCircle className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                          {booked ? 'Session Booked' : 'Book Session'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Expert-Curated Learning Paths */}
              <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-purple-500" /> Expert-Curated Learning Paths
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  {result.curatedLearningPaths.map((path, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{path.title}</h4>
                        <span className="font-mono text-[11px] text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full shrink-0">
                          {path.estimatedHours} Hours
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{path.description}</p>
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Key Milestones:</span>
                        <ul className="space-y-1">
                          {path.keyMilestones.map((milestone, mIdx) => (
                            <li key={mIdx} className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>{milestone}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
