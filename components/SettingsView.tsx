'use client';

import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  FileSpreadsheet,
  Lock,
  Monitor,
  Moon,
  Plus,
  Share2,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { db } from '@/lib/db';
import {
  exportFullJsonBackup,
  exportToCSV,
  exportToExcel,
  importFromSpreadsheet,
  readBackupFile,
  restoreFullJsonBackup,
} from '@/lib/excel';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { createPinHash, isValidPin, lockoutMsFor, verifyPin } from '@/lib/pin';
import type { AppSettings, Category } from '@/lib/types';
import { confirmSheet } from '@/lib/ui/confirm';
import { deleteCategorySafely } from '@/lib/ui/delete-actions';
import { toast, toastError, tryWrite } from '@/lib/ui/toast';

interface Props {
  categories: Category[];
  settings: AppSettings;
}

const CURRENCIES = ['Rs', 'PKR', '$', '€', '£', 'AED', 'SAR', '₹'];

export function SettingsView({ categories, settings }: Props) {
  const [statusMsg, setStatusMsg] = useState('');
  const [catsExpanded, setCatsExpanded] = useState(false);

  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(settings.profileName || 'My Wallet');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('Tag');
  const [catColor, setCatColor] = useState(COLOR_PALETTE[0]);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinMode, setPinMode] = useState<'set' | 'change' | 'remove'>('set');
  const [pinInput, setPinInput] = useState('');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [busy, setBusy] = useState(false);

  const importSheetRef = useRef<HTMLInputElement>(null);
  const restoreJsonRef = useRef<HTMLInputElement>(null);

  const updateSettings = async (patch: Partial<AppSettings>): Promise<boolean> => {
    const id = settings.id;
    if (id == null) return false;
    return tryWrite(() => db.settings.update(id, patch));
  };

  const runExport = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.warn('[HisabFlow] export failed', err);
      toastError('Export nahi hua. Internet ke baghair pehli dafa export ke liye app ek dafa online kholein.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!(await updateSettings({ profileName: nameInput.trim() || 'My Wallet' }))) return;
    setEditingProfile(false);
    setStatusMsg('Profile updated!');
  };

  const handleImportSheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setBusy(true);
    try {
      const res = await importFromSpreadsheet(file);
      setStatusMsg(
        `${res.imported} imported, ${res.skipped} skipped as duplicates`
      );
    } catch {
      setStatusMsg('Could not import file. Make sure it is a valid .xlsx or .csv.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    let backup;
    try {
      backup = await readBackupFile(file);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Invalid backup JSON file.');
      return;
    }
    const d = backup.data;
    const when = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString() : 'unknown date';
    const ok = await confirmSheet({
      title: 'Backup restore karein?',
      message:
        `Is file mein ${d.transactions.length} entries, ${d.accounts.length} accounts aur ${d.categories.length} categories hain (backup: ${when}).\n\n` +
        'Is phone ka MAUJOODA sara data is backup se replace ho jayega. Hifazat ke liye pehle aapke current data ka ek safety backup download hoga.',
      confirmLabel: 'Restore',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await exportFullJsonBackup('hisabflow-safety-before-restore');
    } catch {
      setBusy(false);
      setStatusMsg('Safety backup nahi ban saka, isliye restore roka gaya. Dobara try karein.');
      return;
    }
    try {
      const res = await restoreFullJsonBackup(backup);
      setStatusMsg(`Restored ${res.imported} transactions from backup! (Safety backup Downloads mein save hai)`);
    } catch (err) {
      console.warn('[HisabFlow] restore failed', err);
      setStatusMsg('Restore nahi hua, aapka purana data mehfooz hai. Dobara try karein.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) return;
    const ok = await tryWrite(() =>
      db.categories.add({
        name: catName.trim(),
        type: catType,
        icon: catIcon,
        color: catColor,
      })
    );
    if (!ok) return;
    setCatName('');
    setCatModalOpen(false);
  };

  const openPinModal = (mode: 'set' | 'change' | 'remove') => {
    setPinMode(mode);
    setPinInput('');
    setCurrentPinInput('');
    setPinModalOpen(true);
  };

  /** Checks the current PIN (with the same lockout as the lock screen). */
  const checkCurrentPin = async (): Promise<boolean> => {
    if (!settings.pinHash) return true;
    if ((settings.pinLockUntil ?? 0) > Date.now()) {
      toastError('Bohat ghalat koshishein. Thori der baad try karein.');
      return false;
    }
    const res = await verifyPin(currentPinInput, settings);
    if (res.ok) return true;
    const fails = (settings.pinFails ?? 0) + 1;
    const wait = lockoutMsFor(fails);
    await updateSettings({ pinFails: fails, pinLockUntil: wait ? Date.now() + wait : 0 });
    toastError('Current PIN ghalat hai');
    return false;
  };

  const handleSavePin = async () => {
    if (busy) return;
    if (pinMode !== 'remove' && !isValidPin(pinInput)) {
      toastError('PIN 4 ya 6 digits ka hona chahiye.');
      return;
    }
    setBusy(true);
    try {
      if (pinMode !== 'set' && !(await checkCurrentPin())) return;
      if (pinMode === 'remove') {
        if (!(await updateSettings({ pinHash: null, pinSalt: undefined, pinFails: 0, pinLockUntil: 0 })))
          return;
        toast('PIN lock hata diya gaya', { kind: 'success' });
      } else {
        const rec = await createPinHash(pinInput);
        if (!(await updateSettings({ ...rec, pinFails: 0, pinLockUntil: 0 }))) return;
        toast(`${rec.pinLength}-digit PIN lock ${pinMode === 'change' ? 'badal diya' : 'on'}!`, {
          kind: 'success',
        });
      }
      setPinInput('');
      setCurrentPinInput('');
      setPinModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.origin + '/hisab-flow/';
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'HisabFlow — Smart Money Tracker',
          text: 'Fast, private, ad-free personal Money Tracker. Each person’s data stays 100% private on their own device.',
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    setStatusMsg('App link copied! Share it with your friends.');
  };

  const profileName = settings.profileName || 'My Wallet';
  const initial = profileName.charAt(0).toUpperCase();

  return (
    <div className="space-y-3.5">
      {statusMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Profile Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-lg font-bold shrink-0">
            {initial || <User className="w-5 h-5" />}
          </div>
          {editingProfile ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm font-semibold w-36"
              />
              <button
                type="button"
                onClick={handleSaveProfile}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
              >
                Save
              </button>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                {profileName}
              </div>
              <div className="text-[11px] text-slate-400">
                100% Private · Stored on your device
              </div>
            </div>
          )}
        </div>
        {!editingProfile && (
          <button
            type="button"
            onClick={() => {
              setNameInput(profileName);
              setEditingProfile(true);
            }}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Edit profile"
          >
            <Edit2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Excel & Google Sheets */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Excel Reports & Backup (100% Free)
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runExport(() => exportToExcel(settings.currency))}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-emerald-500 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Excel Report (.xlsx)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runExport(exportToCSV)}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Google Sheets CSV
          </button>
          <button
            type="button"
            onClick={() => importSheetRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold"
          >
            <Upload className="w-4 h-4" /> Import Excel/CSV
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runExport(() => exportFullJsonBackup())}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Full Backup (.json)
          </button>
        </div>
        <button
          type="button"
          onClick={() => restoreJsonRef.current?.click()}
          className="w-full py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          Restore from Full Backup (.json)
        </button>
        <input
          ref={importSheetRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleImportSheet}
          className="hidden"
        />
        <input
          ref={restoreJsonRef}
          type="file"
          accept=".json"
          onChange={handleRestoreJson}
          className="hidden"
        />
      </div>

      {/* Collapsible Categories (Zero Clutter) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setCatsExpanded((v) => !v)}
            className="flex items-center gap-2 text-left"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Categories ({categories.length})
            </h3>
            {catsExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>

        {catsExpanded && (
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pt-1">
            {categories.map((c) => (
              <div
                key={c.id}
                className="py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${c.color}20`, color: c.color }}
                  >
                    <DynamicIcon name={c.icon} className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {c.name}
                    </div>
                    <div className="text-[10px] uppercase text-slate-400">
                      {c.type}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteCategorySafely(c, categories)}
                  aria-label={`Delete ${c.name}`}
                  className="p-1.5 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security & Preferences */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Preferences & Security
          </h3>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600 dark:text-slate-300">Currency</span>
          <select
            value={settings.currency}
            onChange={(e) => updateSettings({ currency: e.target.value })}
            className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-500">Theme</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateSettings({ theme: t.id })}
                  className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-2xl border text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600 dark:text-slate-300">Font Size</span>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl">
            {(
              [
                { id: 'sm', label: 'Small' },
                { id: 'md', label: 'Medium' },
                { id: 'lg', label: 'Large' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => updateSettings({ fontSize: f.id })}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                  (settings.fontSize || 'md') === f.id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-slate-400" /> App PIN
          </span>
          {settings.pinHash ? (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => openPinModal('change')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Change
              </button>
              <button
                type="button"
                onClick={() => openPinModal('remove')}
                className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-semibold"
              >
                Remove PIN
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openPinModal('set')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
            >
              Set PIN
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="w-full py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4" /> Share App with Friends (100% Isolated Data)
        </button>
      </div>

      {/* Add Category Modal (4-column Icon Grid) */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">New Category</h3>
              <button type="button" onClick={() => setCatModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCatType(t)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize ${
                    catType === t
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatColor(c)}
                  className={`w-6 h-6 rounded-full ${
                    catColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="space-y-3 max-h-56 overflow-y-auto p-1">
              {ICON_GROUPS.map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-5 gap-2">
                    {group.icons.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setCatIcon(ic)}
                        className={`w-10 h-10 mx-auto rounded-full flex items-center justify-center transition ${
                          catIcon === ic
                            ? 'text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                        style={
                          catIcon === ic ? { backgroundColor: catColor } : undefined
                        }
                      >
                        <DynamicIcon name={ic} className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveCategory}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Add Category
            </button>
          </div>
        </div>
      )}

      {/* Set PIN Modal */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-xs space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {pinMode === 'set' ? 'Set PIN' : pinMode === 'change' ? 'Change PIN' : 'Remove PIN'}
              </h3>
              <button type="button" onClick={() => setPinModalOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            {pinMode !== 'set' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-500">Current PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  autoFocus
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.5em] text-xl font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>
            )}
            {pinMode !== 'remove' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-500">New PIN (4 ya 6 digits)</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  autoFocus={pinMode === 'set'}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.5em] text-xl font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleSavePin}
              className={`w-full py-2.5 rounded-xl text-white font-semibold text-sm disabled:opacity-50 ${
                pinMode === 'remove' ? 'bg-rose-600' : 'bg-emerald-500'
              }`}
            >
              {pinMode === 'set' ? 'Enable PIN Lock' : pinMode === 'change' ? 'Save new PIN' : 'Remove PIN'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
