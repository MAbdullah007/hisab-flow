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
  restoreFullJsonBackup,
} from '@/lib/excel';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { hashPin } from '@/lib/smart-suggest';
import type { AppSettings, Category } from '@/lib/types';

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
  const [pinInput, setPinInput] = useState('');

  const importSheetRef = useRef<HTMLInputElement>(null);
  const restoreJsonRef = useRef<HTMLInputElement>(null);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    if (settings.id != null) {
      await db.settings.update(settings.id, patch);
    }
  };

  const handleSaveProfile = async () => {
    await updateSettings({ profileName: nameInput.trim() || 'My Wallet' });
    setEditingProfile(false);
    setStatusMsg('Profile updated!');
  };

  const handleImportSheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importFromSpreadsheet(file);
      setStatusMsg(`Imported ${res.imported} transactions successfully!`);
    } catch {
      setStatusMsg('Could not import file. Make sure it is a valid .xlsx or .csv.');
    }
    e.target.value = '';
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await restoreFullJsonBackup(file);
      setStatusMsg(`Restored ${res.imported} transactions from backup!`);
    } catch {
      setStatusMsg('Invalid backup JSON file.');
    }
    e.target.value = '';
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) return;
    await db.categories.add({
      name: catName.trim(),
      type: catType,
      icon: catIcon,
      color: catColor,
    });
    setCatName('');
    setCatModalOpen(false);
  };

  const handleSavePin = async () => {
    if (!/^\d{4}$/.test(pinInput)) {
      setStatusMsg('PIN must be exactly 4 digits.');
      return;
    }
    const h = await hashPin(pinInput);
    await updateSettings({ pinHash: h });
    setPinInput('');
    setPinModalOpen(false);
    setStatusMsg('4-digit PIN lock enabled!');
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
            onClick={() => exportToExcel(settings.currency)}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-emerald-500 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Excel Report (.xlsx)
          </button>
          <button
            type="button"
            onClick={exportToCSV}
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
            onClick={exportFullJsonBackup}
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
                  onClick={() => c.id != null && db.categories.delete(c.id)}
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
            <Lock className="w-4 h-4 text-slate-400" /> 4-Digit App PIN
          </span>
          {settings.pinHash ? (
            <button
              type="button"
              onClick={() => updateSettings({ pinHash: null })}
              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-semibold"
            >
              Remove PIN
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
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
              <h3 className="text-base font-bold">Set 4-Digit PIN</h3>
              <button type="button" onClick={() => setPinModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full text-center tracking-[0.5em] text-xl font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
            />
            <button
              type="button"
              onClick={handleSavePin}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Enable PIN Lock
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
