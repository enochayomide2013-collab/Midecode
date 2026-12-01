import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CountryCode } from 'libphonenumber-js';
import {
  Award,
  Camera,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Moon,
  Phone,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useMideo } from '../context/MideoContext';
import {
  SUPPORTED_COUNTRIES,
  formatPhoneAsYouType,
  getCountryByCode,
  getCountryInfoFromPhone,
  normalizePhoneToE164,
} from '../services/authService';
import {
  processAndUploadAvatar,
  updateUserAvatar,
  updateUserDisplayName,
  updateUserPhoneNumber,
  listUserCertifications,
} from '../services/dataService';
import type { UserCertification } from '../types/mideocode';
import { CertificationModal } from '../components/CertificationModal';

export function ProfileView() {
  const {
    firebaseUser,
    profile,
    settings,
    theme,
    toggleTheme,
    updateEditorSettings,
    refreshUserData,
    refreshAuthState,
    notify,
  } = useMideo();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [savingName, setSavingName] = useState(false);

  // Profile picture states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');

  // Contact phone number state
  const [countryCode, setCountryCode] = useState<CountryCode>('NG');
  const [phoneInput, setPhoneInput] = useState(profile?.phoneNumber || '');
  const [savingPhone, setSavingPhone] = useState(false);

  // Verified Certifications state
  const [certifications, setCertifications] = useState<UserCertification[]>([]);
  const [selectedCert, setSelectedCert] = useState<UserCertification | null>(null);
  const [, setLoadingCerts] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoadingCerts(true);
    listUserCertifications(firebaseUser.uid)
      .then((data) => setCertifications(data || []))
      .catch(() => {})
      .finally(() => setLoadingCerts(false));
  }, [firebaseUser]);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
  }, [profile?.displayName]);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [profile?.photoURL]);

  useEffect(() => {
    setPhoneInput(profile?.phoneNumber || '');
    const parsed = getCountryInfoFromPhone(profile?.phoneNumber);
    if (parsed?.code) {
      setCountryCode(parsed.code);
    }
  }, [profile?.phoneNumber]);

  const selectedCountry = useMemo(() => getCountryByCode(countryCode), [countryCode]);

  const livePhoneCheck = useMemo(() => {
    if (!phoneInput.trim()) return null;
    return normalizePhoneToE164(selectedCountry, phoneInput);
  }, [selectedCountry, phoneInput]);

  if (!firebaseUser || !profile) return null;

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim().slice(0, 80);
    if (!clean) return;
    setSavingName(true);
    try {
      await updateUserDisplayName(firebaseUser.uid, clean);
      await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
      notify('success', 'Display name updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update display name.');
    } finally {
      setSavingName(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploadedUrl = await processAndUploadAvatar(file);
      await updateUserAvatar(firebaseUser.uid, uploadedUrl);
      setAvatarLoadError(false);
      await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
      notify('success', 'Profile picture updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update profile picture.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleSaveAvatarUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = avatarUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/.+/i.test(clean)) {
      notify('error', 'Enter a valid http:// or https:// image URL.');
      return;
    }
    if (clean.length > 500) {
      notify('error', 'Image URL must be 500 characters or fewer.');
      return;
    }
    setUploadingAvatar(true);
    try {
      await updateUserAvatar(firebaseUser.uid, clean);
      setAvatarLoadError(false);
      await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
      setAvatarUrlInput('');
      setShowUrlInput(false);
      notify('success', 'Profile picture updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save profile picture URL.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      await updateUserAvatar(firebaseUser.uid, null);
      setAvatarLoadError(false);
      await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
      notify('info', 'Profile picture removed.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePhoneInputChange = (val: string) => {
    const { formatted, detectedCountry } = formatPhoneAsYouType(val, countryCode);
    setPhoneInput(formatted);
    if (detectedCountry && detectedCountry !== countryCode) {
      setCountryCode(detectedCountry);
    }
  };

  const handleSavePhoneNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phoneInput.trim();
    if (!trimmed) {
      setSavingPhone(true);
      try {
        await updateUserPhoneNumber(firebaseUser.uid, null);
        await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
        notify('info', 'Phone number removed from profile.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to update phone number.');
      } finally {
        setSavingPhone(false);
      }
      return;
    }
    const normalized = normalizePhoneToE164(selectedCountry, trimmed);
    if (!normalized.valid) {
      notify('error', normalized.error || 'Enter a valid international phone number.');
      return;
    }
    setSavingPhone(true);
    try {
      const countryObj = getCountryByCode(normalized.detectedCountry);
      await updateUserPhoneNumber(firebaseUser.uid, normalized.e164, `${countryObj.name} (${countryObj.code})`);
      await Promise.all([refreshUserData(), refreshAuthState().catch(() => {})]);
      notify('success', 'Phone number updated in your profile.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save phone number.');
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile &amp; Security Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your profile picture, developer identity, contact details, email security, and Mideo IDE preferences.
        </p>
      </div>

      {/* Identity Overview & Profile Picture Editor */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative shrink-0">
              {profile.photoURL && !avatarLoadError ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-blue-600 text-white flex items-center justify-center text-2xl font-bold">
                  {profile.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                title="Change profile picture"
                aria-label="Change profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-slate-900 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-white flex items-center justify-center hover:bg-blue-600 transition-colors cursor-pointer"
              >
                {uploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {profile.displayName}
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {firebaseUser.email || `ID: ${profile.uid.slice(0, 12)}`}
              </div>
              <div className="flex flex-wrap gap-2 mt-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  Level {profile.level} · {profile.xp} XP
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium capitalize">
                  Role: {profile.role}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:border-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowUrlInput((s) => !s)}
                  disabled={uploadingAvatar}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:border-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Use Image URL
                </button>
                {profile.photoURL && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={uploadingAvatar}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:border-red-500 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveDisplayName} className="flex items-center gap-2">
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={savingName}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {savingName ? 'Saving...' : 'Update Name'}
            </button>
          </form>
        </div>

        {showUrlInput && (
          <form onSubmit={handleSaveAvatarUrl} className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              required
              value={avatarUrlInput}
              onChange={(e) => setAvatarUrlInput(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={uploadingAvatar}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save Photo URL
              </button>
              <button
                type="button"
                onClick={() => { setShowUrlInput(false); setAvatarUrlInput(''); }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Private Contact Phone Number */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
          <form onSubmit={handleSavePhoneNumber} className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-blue-500" />
                Contact Phone Number (Private)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value as CountryCode)}
                  aria-label="Country calling code"
                  className="sm:w-44 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.dial}) — {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phoneInput}
                  onChange={(e) => handlePhoneInputChange(e.target.value)}
                  placeholder={`${selectedCountry.dial} phone number or +E.164`}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              {livePhoneCheck && (
                <p
                  className={`text-[11px] font-mono ${
                    livePhoneCheck.valid
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {livePhoneCheck.valid
                    ? `Formatted: ${livePhoneCheck.nationalFormatted}`
                    : `Format: ${selectedCountry.dial} number or full +E.164`}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={savingPhone}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {savingPhone ? 'Saving...' : 'Save Phone Number'}
            </button>
          </form>
        </div>
      </section>

      {/* Verified Certifications & Credentials */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Verified Certifications &amp; Credentials ({certifications.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            Cryptographically Authenticated
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Official engineering certifications earned through Mideo Academy timed capstone examinations. Each credential includes a verifiable ID and digital certificate.
        </p>

        {certifications.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {certifications.map((cert) => (
              <div
                key={cert.id}
                className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase">
                      {cert.verificationCode}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      {cert.grade} · {cert.scorePct}%
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {cert.examTitle}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Category: {cert.category} · Issued {cert.issueDate}
                  </p>
                </div>

                <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-mono truncate">
                    ID: {cert.id.slice(0, 16)}...
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedCert(cert)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Award className="w-3.5 h-3.5" />
                    View Certificate
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
            <Award className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No certifications earned yet
            </p>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Pass rigorous 20-minute capstone exams in Mideo Academy to earn industry-recognized digital credentials.
            </p>
          </div>
        )}
      </section>

      {/* Email & Password Security */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-blue-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Email &amp; Password Authentication
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Your MideoCode account uses standard Email &amp; Password sign-in to keep your projects, course progress, and XP secure.
        </p>

        <div className="max-w-md">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-500" />
                Email &amp; Password
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-xs text-slate-500 break-all">{firebaseUser.email}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              To reset a forgotten password, sign out and use &ldquo;Forgot password?&rdquo; with your registered email and phone number.
            </p>
          </div>
        </div>
      </section>

      {/* Theme & IDE Preferences */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-violet-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Interface &amp; Mideo IDE Preferences
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Application Theme</div>
            <button
              onClick={toggleTheme}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
            >
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Editor Syntax Theme</div>
            <select
              value={settings?.editorTheme || 'oneDark'}
              onChange={(e) =>
                updateEditorSettings({
                  editorTheme: e.target.value as 'oneDark' | 'githubLight',
                })
              }
              className="w-full py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
            >
              <option value="oneDark">One Dark</option>
              <option value="githubLight">GitHub Light</option>
            </select>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Font Size &amp; Tabs</div>
            <div className="flex gap-2">
              <select
                value={settings?.editorFontSize || 14}
                onChange={(e) => updateEditorSettings({ editorFontSize: Number(e.target.value) })}
                className="flex-1 py-2 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
              >
                {[12, 13, 14, 15, 16, 18].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}px
                  </option>
                ))}
              </select>
              <select
                value={settings?.tabSize || 2}
                onChange={(e) => updateEditorSettings({ tabSize: Number(e.target.value) as 2 | 4 })}
                className="flex-1 py-2 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Cloud Autosave</div>
            <button
              onClick={() => updateEditorSettings({ autosave: !(settings?.autosave ?? true) })}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-emerald-500" />
              {settings?.autosave ?? true ? 'Autosave Enabled' : 'Manual Save Only'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Default Landing View</div>
            <select
              value={settings?.startingView || profile?.startingView || 'dashboard'}
              onChange={(e) =>
                updateEditorSettings({
                  startingView: e.target.value as 'dashboard' | 'academy' | 'ide' | 'missions' | 'challenges',
                })
              }
              className="w-full py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
            >
              <option value="dashboard">Dashboard Overview</option>
              <option value="academy">Academy &amp; Courses</option>
              <option value="ide">Cloud IDE Workspace</option>
              <option value="missions">Practical Missions</option>
              <option value="challenges">Coding Challenges</option>
            </select>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Mideo AI Response Style</div>
            <select
              value={settings?.aiStylePreference || profile?.aiStylePreference || 'balanced'}
              onChange={(e) =>
                updateEditorSettings({
                  aiStylePreference: e.target.value as 'fast' | 'balanced' | 'deep',
                })
              }
              className="w-full py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
            >
              <option value="fast">Fast &amp; Concise</option>
              <option value="balanced">Balanced (Smart + Quick)</option>
              <option value="deep">Deep Step-by-Step Mentor</option>
            </select>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">IDE Focus Mode Default</div>
            <button
              type="button"
              onClick={() =>
                updateEditorSettings({
                  defaultFocusMode: !(settings?.defaultFocusMode ?? profile?.defaultFocusMode ?? false),
                })
              }
              className="w-full py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              {settings?.defaultFocusMode ?? profile?.defaultFocusMode ? 'Distraction-Free On' : 'Standard Layout'}
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Default Focus Audio</div>
            <select
              value={settings?.defaultFocusAudio || profile?.defaultFocusAudio || 'off'}
              onChange={(e) =>
                updateEditorSettings({
                  defaultFocusAudio: e.target.value as 'off' | 'lofi' | 'rain' | 'whitenoise',
                })
              }
              className="w-full py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs"
            >
              <option value="off">Off</option>
              <option value="lofi">Lofi Chill</option>
              <option value="rain">Cozy Rain</option>
              <option value="whitenoise">White Noise</option>
            </select>
          </div>
        </div>
      </section>

      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C17] flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
        <span>
          Your account credentials are hashed with scrypt on the server and your contact phone number is stored privately per user ID.
        </span>
      </div>

      {/* About the Creator Section */}
      <section className="rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-600/15 via-[#0D1322] to-violet-600/15 p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 via-violet-600 to-rose-600 flex items-center justify-center text-white font-bold text-2xl shadow-lg shrink-0">
            EA
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Enoch Ayomide
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px] uppercase font-mono">
                Lead Creator &amp; Architect
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Visionary engineer behind MideoCode · Empowering developers worldwide with immersive AI and coding tools.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-500" />
            Inspiration &amp; Vision
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            MideoCode was created to bridge the gap between abstract computer science and hands-on, production-grade software engineering. The inspiration stems from the belief that every developer deserves an all-in-one ecosystem equipped with lightning-fast cloud IDEs, intelligent AI mentorship, live 1v1 Versus battles, peer reviews, and rigorous capstone certifications.
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Creator Contact &amp; Direct Channels
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <a
              href="mailto:Enochayomide2013@gmail.com"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 flex items-center gap-3 transition-colors text-xs"
            >
              <Mail className="w-4 h-4 text-blue-500 shrink-0" />
              <div className="truncate">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Email</div>
                <div className="font-medium text-slate-800 dark:text-slate-200 truncate">Enochayomide2013@gmail.com</div>
              </div>
            </a>

            <a
              href="tel:+2348032813855"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 flex items-center gap-3 transition-colors text-xs"
            >
              <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
              <div className="truncate">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Phone</div>
                <div className="font-medium text-slate-800 dark:text-slate-200">+234 8032813855</div>
              </div>
            </a>

            <a
              href="https://wa.me/2348160108460"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 flex items-center gap-3 transition-colors text-xs sm:col-span-1"
            >
              <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="truncate flex-1">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">WhatsApp</div>
                <div className="font-medium text-slate-800 dark:text-slate-200">+234 8160108460</div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </a>
          </div>
        </div>
      </section>

      {selectedCert && (
        <CertificationModal
          certification={selectedCert}
          onClose={() => setSelectedCert(null)}
        />
      )}
    </div>
  );
}
