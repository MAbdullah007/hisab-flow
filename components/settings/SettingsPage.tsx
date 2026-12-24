'use client';

import React, { useEffect, useState } from 'react';
import { Calculator, ChevronRight, KeyRound, Languages, Lock, Mic, Monitor, Moon, RotateCcw, ShieldCheck, Shapes, Sun, Type, User, Vibrate } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { LANGS, setLang, useLang, useT, type Lang } from '@/lib/i18n';
import type { AppSettings } from '@/lib/types';
import { savePrefs } from '@/lib/ui/snapshot';
import { checkTotals, resetApp } from '@/components/more/backup-actions';
import { lockText } from '@/components/more/lock-text';
import { ActionRow } from '@/components/more/BackupPage';
import { Btn, Card, PageHeader, SectionTitle, Segmented, Toggle, inputCls, mutedCls, smallCls, updateSettings } from '@/components/more/ui';
import { confirmSheet } from '@/lib/ui/confirm';
import { Personal } from './Personal';
import { CategoriesSheet } from './CategoriesSheet';
import { PinGuide, PinSheet, type PinMode } from './PinSheet';

/** A spot Help can jump to (element id hf-set-<focus>). */
export type SettingsFocus = 'books' | 'trash' | 'pin' | 'customize' | 'daily' | 'categories' | 'checkTotals';

const CURRENCIES = ['Rs', 'PKR', '$', '€', '£', 'AED', 'SAR', '₹'];

export function LanguagePicker({ big = false, onPick }: { big?: boolean; onPick?: (l: Lang) => void }) {
  const lang = useLang();
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t('more.language')} className={big ? 'grid gap-3' : 'grid grid-cols-3 gap-2'}>
      {LANGS.map((l) => {
        const on = l.id === lang;
        return (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={on}
            lang={l.id === 'ur' ? 'ur' : 'en'}
            dir={l.dir}
            onClick={() => {
              setLang(l.id);
              onPick?.(l.id);
            }}
            className={`rounded-2xl border font-semibold transition-transform duration-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-emerald-500 ${
              big ? 'min-h-16 px-5 text-lg' : 'min-h-11 px-2 text-sm'
            } ${
              on
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            {l.label}
          </button>
        );
      })}
    </div>
  );
}

function Row({ id, icon, title, sub, children }: { id?: string; icon: React.ReactNode; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-4 px-4 py-3.5">
      <div className="mb-2.5 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-slate-900 dark:text-slate-100">{title}</span>
          {sub && <span className={`block ${smallCls} ${mutedCls}`}>{sub}</span>}
        </span>
      </div>
      {children}
    </div>
  );
}

export function SettingsPage({ data, onBack, focus }: { data: AppData; onBack: () => void; focus?: SettingsFocus }) {
  const t = useT();
  const s = data.settings;
  const [editName, setEditName] = useState(false);
  const [name, setName] = useState('');
  const [pinMode, setPinMode] = useState<PinMode | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  // Opened from Help: scroll to the right row (and open Cashbooks, which is folded).
  useEffect(() => {
    if (!focus) return;
    const id = window.setTimeout(() => {
      const el = document.getElementById('hf-set-' + focus);
      if (!el) return;
      if (el instanceof HTMLDetailsElement) el.open = true;
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(id);
  }, [focus]);
  const hasVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const set = (patch: Partial<AppSettings>) => void updateSettings(s, patch);
  const setLook = (patch: Pick<Partial<AppSettings>, 'theme' | 'fontSize'>) => {
    set(patch);
    savePrefs({ theme: patch.theme ?? s.theme ?? 'system', fontSize: patch.fontSize ?? s.fontSize ?? 'md' });
  };

  const profile = s.profileName || t('more.defaultProfile');

  return (
    <div>
      <PageHeader title={t('more.settingsTitle')} subtitle={t('more.settingsSub')} onBack={onBack} />

      {/* Profile */}
      <Card className="flex items-center gap-3 p-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-lg font-bold text-white" aria-hidden="true">
          {s.avatar ? <span className="size-12 rounded-full bg-cover" style={{backgroundImage:"url("+s.avatar+")"}} /> : profile.trim().charAt(0).toUpperCase() || <User className="h-5 w-5" />}
        </span>
        {editName ? (
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await updateSettings(s, { profileName: name.trim() || t('more.defaultProfile') })) setEditName(false);
            }}
          >
            <input data-autofocus autoFocus aria-label={t('more.profileName')} className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
            <Btn type="submit">{t('common.save')}</Btn>
          </form>
        ) : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">{profile}</span>
              <span className={`block ${smallCls} ${mutedCls}`}>{t('more.privacyLine')}</span>
            </span>
            <Btn
              variant="secondary"
              onClick={() => {
                setName(profile);
                setEditName(true);
              }}
            >
              {t('common.edit')}
            </Btn>
          </>
        )}
      </Card>

      <Personal data={data} />
      <SectionTitle>{t('more.lookAndLanguage')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <Row icon={<Languages className="h-5 w-5" strokeWidth={1.75} />} title={t('more.language')} sub={t('more.languageSub')}>
          <LanguagePicker />
        </Row>
        <Row icon={<Sun className="h-5 w-5" strokeWidth={1.75} />} title={t('more.theme')} sub={t('more.themeSub')}>
          <Segmented
            ariaLabel={t('more.theme')}
            value={s.theme || 'system'}
            onChange={(v) => setLook({ theme: v })}
            options={[
              { value: 'system', label: <><Monitor className="h-4 w-4" strokeWidth={1.75} /> {t('more.themeSystem')}</> },
              { value: 'light', label: <><Sun className="h-4 w-4" strokeWidth={1.75} /> {t('more.themeLight')}</> },
              { value: 'black', label: t('home.oled') },
              { value: 'dark', label: <><Moon className="h-4 w-4" strokeWidth={1.75} /> {t('more.themeDark')}</> },
            ]}
          />
        </Row>
        <Row icon={<Type className="h-5 w-5" strokeWidth={1.75} />} title={t('more.textSize')} sub={t('more.textSizeSub')}>
          <Segmented
            ariaLabel={t('more.textSize')}
            value={s.fontSize || 'md'}
            onChange={(v) => setLook({ fontSize: v })}
            options={[
              { value: 'sm', label: <span className="text-sm">A</span>, aria: t('more.sizeSmall') },
              { value: 'md', label: <span className="text-base">A</span>, aria: t('more.sizeNormal') },
              { value: 'lg', label: <span className="text-xl">A</span>, aria: t('more.sizeLarge') },
            ]}
          />
        </Row>
      </Card>

      <SectionTitle>{t('more.moneySection')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <Row icon={<span className="text-sm font-bold">Rs</span>} title={t('more.currency')} sub={t('more.currencySub')}>
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={(s.currency || 'Rs') === c}
                onClick={async () => {
                  if ((s.currency || 'Rs') !== c && await confirmSheet({
                    title:t('more.currency') + ' · ' + (s.currency || 'Rs') + ' → ' + c,
                    message:t('more.currencySub'), confirmLabel:t('common.save'), cancelLabel:t('common.cancel'),
                  })) set({currency:c});
                }}
                className={`min-h-11 min-w-11 rounded-xl border px-3 text-sm font-semibold ${
                  (s.currency || 'Rs') === c
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </Row>
        <Row icon={<span className="text-sm font-bold" dir="ltr">1,0</span>} title={t('more.numberFormat')} sub={t('more.numberFormatSub')}>
          <Segmented
            ariaLabel={t('more.numberFormat')}
            value={s.numberFormat === 'intl' ? 'intl' : 'pk'}
            onChange={(v) => set({ numberFormat: v })}
            options={[
              { value: 'pk', label: <span dir="ltr">1,50,000</span>, aria: t('more.formatPk') },
              { value: 'intl', label: <span dir="ltr">150,000</span>, aria: t('more.formatIntl') },
            ]}
          />
        </Row>
        <div id="hf-set-categories" className="scroll-mt-4 px-4">
          <button type="button" onClick={() => setCatsOpen(true)} className="flex min-h-16 w-full items-center gap-3 text-start">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" aria-hidden="true">
              <Shapes className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t('more.categories')}</span>
              <span className={`block ${smallCls} ${mutedCls}`}>{t('more.categoriesSub', { n: data.categories.length })}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-slate-500 rtl:-scale-x-100" strokeWidth={1.75} />
          </button>
        </div>
      </Card>

      <SectionTitle>{t('more.securitySection')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <Row id="hf-set-pin" icon={<Lock className="h-5 w-5" strokeWidth={1.75} />} title={t('more.pinLock')} sub={s.pinHash ? t('more.pinIsOn') : t('more.pinIsOff')}>
          {s.pinHash ? (
            <div className="flex gap-2">
              <Btn variant="secondary" className="flex-1" onClick={() => setPinMode('change')}>
                <KeyRound className="h-5 w-5" strokeWidth={1.75} /> {t('more.pinChange')}
              </Btn>
              <Btn variant="danger" className="flex-1" onClick={() => setPinMode('remove')}>
                {t('more.pinRemove')}
              </Btn>
            </div>
          ) : (
            <div className="space-y-2">
              <PinGuide settings={s} showBackup={false} />
              <Btn className="w-full" onClick={() => setPinMode('set')}>
                <Lock className="h-5 w-5" strokeWidth={1.75} /> {t('more.pinSet')}
              </Btn>
            </div>
          )}
        </Row>
        <div className="px-4">
          <Toggle checked={s.backupReminders !== false} onChange={(v) => set({ backupReminders: v })} label={t('more.backupReminders')} description={t('more.backupRemindersSub')} />
        </div>
      </Card>

      <SectionTitle>{t('more.voiceAndFeel')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <Row icon={<Mic className="h-5 w-5" strokeWidth={1.75} />} title={t('more.voiceLang')} sub={t('more.voiceLangSub')}>
          <Segmented
            ariaLabel={t('more.voiceLang')}
            value={s.voiceLang === 'ur-PK' || s.voiceLang === 'hi-IN' ? s.voiceLang : 'en-IN'}
            onChange={(v) => set({ voiceLang: v })}
            options={[
              { value: 'en-IN', label: t('more.voiceEn') },
              { value: 'ur-PK', label: t('more.voiceUr') },
              { value: 'hi-IN', label: t('more.voiceHi') },
            ]}
          />
        </Row>
        <div className="flex items-center gap-3 px-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" aria-hidden="true">
            <Vibrate className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="flex-1">
            <Toggle
              checked={s.haptics !== false}
              disabled={!hasVibrate}
              onChange={(v) => {
                set({ haptics: v });
                if (v) {
                  try {
                    navigator.vibrate?.(15);
                  } catch {
                    /* ignore */
                  }
                }
              }}
              label={t('more.haptics')}
              description={hasVibrate ? t('more.hapticsSub') : t('more.hapticsNo')}
            />
          </div>
        </div>
      </Card>

      <Card id="hf-set-checkTotals" className="mt-3 scroll-mt-4">
        <ActionRow icon={<Calculator className="h-5 w-5" strokeWidth={1.75} />} title={lockText('checkTotals')} sub={lockText('checkTotalsSub')} disabled={checking}
          onClick={() => { setChecking(true); void checkTotals().finally(() => setChecking(false)); }} />
      </Card>

      <SectionTitle>{t('more.dangerZone')}</SectionTitle>
      <Card>
        <ActionRow danger icon={<RotateCcw className="h-5 w-5" strokeWidth={1.75} />} title={t('more.resetApp')} sub={t('more.resetSub')} onClick={() => void resetApp()} />
      </Card>

      <div className="flex items-start gap-2 px-1 pb-6 pt-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />
        <p className={`${smallCls} ${mutedCls}`}>{t('more.aboutLine')}</p>
      </div>

      <PinSheet settings={s} mode={pinMode} onClose={() => setPinMode(null)} />
      <CategoriesSheet data={data} open={catsOpen} onClose={() => setCatsOpen(false)} />
    </div>
  );
}
