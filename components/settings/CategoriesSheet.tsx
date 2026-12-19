'use client';

import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { useT } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { deleteCategorySafely } from '@/lib/ui/delete-actions';
import { toastError, tryWrite } from '@/lib/ui/toast';
import { Btn, Field, Segmented, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { ColorRow } from '@/components/more/AccountsPage';

export function CategoriesSheet({ data, open, onClose }: { data: AppData; open: boolean; onClose: () => void }) {
  const t = useT();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const tx of data.transactions) if (tx.categoryId != null) m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + 1);
    return m;
  }, [data.transactions]);
  const list = data.categories.filter((c) => c.type === type);

  return (
    <>
      <Sheet
        open={open && !edit}
        onClose={onClose}
        size="full"
        title={t('more.categoriesTitle')}
        footer={
          <Btn className="w-full" onClick={() => setEdit('new')}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('common.newCategory')}
          </Btn>
        }
      >
        <div className="space-y-3 pt-1">
          <Segmented
            ariaLabel={t('more.type')}
            value={type}
            onChange={setType}
            options={[
              { value: 'expense', label: t('common.expense') },
              { value: 'income', label: t('common.income') },
            ]}
          />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setEdit(c)} className="flex min-h-14 w-full items-center gap-3 py-2 text-start">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${c.color}22`, color: c.color }}>
                    <DynamicIcon name={c.icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className={`${smallCls} ${mutedCls}`}>{t('more.entriesCount', { n: counts.get(c.id ?? -1) ?? 0 })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
      <CategoryEditSheet data={data} edit={edit} type={type} onClose={() => setEdit(null)} />
    </>
  );
}

function CategoryEditSheet({ data, edit, type, onClose }: { data: AppData; edit: Category | 'new' | null; type: 'expense' | 'income'; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  if (edit !== prev) {
    setPrev(edit);
    if (edit === 'new') {
      setName('');
      setIcon('Tag');
      setColor(COLOR_PALETTE[0]);
    } else if (edit) {
      setName(edit.name);
      setIcon(edit.icon);
      setColor(edit.color);
    }
  }
  if (!edit) return null;
  const isNew = edit === 'new';

  const save = async () => {
    const n = name.trim();
    if (!n) {
      toastError(t('more.enterName'));
      return;
    }
    const ty = isNew ? type : edit.type;
    const dup = data.categories.some((c) => c.type === ty && c.name.trim().toLowerCase() === n.toLowerCase() && (isNew || c.id !== edit.id));
    if (dup) {
      toastError(t('more.catExists'));
      return;
    }
    const ok = await tryWrite(async () => {
      if (isNew) await db.categories.add({ name: n, type: ty, icon, color });
      else if (edit.id != null) await db.categories.update(edit.id, { name: n, icon, color });
    }, t('common.saveFailed'));
    if (ok) onClose();
  };
  const remove = async () => {
    if (isNew) return;
    if (await deleteCategorySafely(edit, data.categories)) onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      size="full"
      title={isNew ? t('common.newCategory') : t('more.editCategory')}
      footer={
        <div className="flex gap-2">
          {!isNew && <Btn variant="danger" onClick={remove}>{t('common.delete')}</Btn>}
          <Btn className="flex-1" onClick={save}>{t('common.save')}</Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl" style={{ background: `${color}22`, color }}>
            <DynamicIcon name={icon} className="h-7 w-7" />
          </span>
          <div className="flex-1">
            <Field label={t('more.name')}>
              <input data-autofocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder={t('more.catNamePh')} />
            </Field>
          </div>
        </div>
        {ICON_GROUPS.map((g) => (
          <div key={g.label}>
            <span className={`mb-1.5 block ${smallCls} font-medium ${mutedCls}`}>{t(`more.iconGroup${ICON_GROUPS.indexOf(g)}`)}</span>
            <div className="flex flex-wrap gap-2">
              {g.icons.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  aria-label={ic}
                  aria-pressed={icon === ic}
                  onClick={() => setIcon(ic)}
                  className={`grid h-11 w-11 place-items-center rounded-2xl border ${icon === ic ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <DynamicIcon name={ic} className="h-5 w-5" style={{ color: icon === ic ? color : undefined }} />
                </button>
              ))}
            </div>
          </div>
        ))}
        <ColorRow value={color} onChange={setColor} />
      </div>
    </Sheet>
  );
}
