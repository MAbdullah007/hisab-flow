'use client';
import { ChoiceField } from '@/components/ui/ChoiceField';

// Settings > Categories: parents with their subs indented. Built-ins can be renamed / recoloured / hidden
// (never deleted, so old entries keep their category); the user's own categories can be deleted safely.

import React, { useMemo, useState } from 'react';
import { GripVertical, ChevronRight, CircleMinus, CirclePlus, CornerDownRight, EyeOff, Plus } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { childrenOf, displayName, rootsOf, sortCategories } from '@/lib/categories';
import { db } from '@/lib/db';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { useLang, useT } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { deleteCategorySafely } from '@/lib/ui/delete-actions';
import { toast, toastError, tryWrite } from '@/lib/ui/toast';
import { Btn, Field, Segmented, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { ColorRow } from '@/components/more/AccountsPage';

type Edit = Category | { isNew: true; parentId?: number } | null;
const isNewEdit = (e: Edit): e is { isNew: true; parentId?: number } => !!e && 'isNew' in e;

export function CategoriesSheet({ data, open, onClose }: { data: AppData; open: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [edit, setEdit] = useState<Edit>(null);
  const [search,setSearch] = useState('');
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    if (!open) return m;
    for (const tx of data.transactions) if (tx.categoryId != null) m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + 1);
    return m;
  }, [data.transactions,open]);
  // hidden ones stay listed (dimmed) so they can be shown again
  const groups = useMemo(() => {
    const all = data.categories.filter((c) => c.type === type);
    const ids = new Set(data.categories.map((c) => c.id));
    const roots = sortCategories(all.filter((c) => c.parentId == null || !ids.has(c.parentId)));
    return roots.map((r) => ({ root: r, subs: childrenOf(r.id, data.categories, true) }));
  }, [data.categories, type]);

  const query = search.trim().toLowerCase();
  const matches = (cat:Category) => (displayName(cat,lang)+' '+cat.name).toLowerCase().includes(query);
  const visible = query ? groups.map(group=>matches(group.root) ? group :
    {...group,subs:group.subs.filter(matches)}).filter(group=>group.subs.length || matches(group.root)) : groups;

  // one-tap remove (−) / bring back (+) right on the list: built-ins are hidden, the user's own are deleted
  const quickRemove = async (c: Category) => {
    if (c.key) {
      const hidden = !c.hidden;
      const ok = await tryWrite(() => db.categories.update(c.id!, { hidden }), t('common.saveFailed'));
      if (ok) toast(t(hidden ? 'more.catHiddenToast' : 'more.catShownToast', { name: displayName(c, lang) }), { kind: 'success' });
      return;
    }
    if (childrenOf(c.id, data.categories, true).length) {
      toastError(t('more.catHasSubs'));
      return;
    }
    await deleteCategorySafely(c, data.categories);
  };

  const [moving, setMoving] = useState<number>();
  const [target, setTarget] = useState<number>();
  const drag = React.useRef<{ y: number; moved: boolean } | null>(null);

  const siblings = (c: Category) => groups.find(g => g.root.id === c.parentId)?.subs ?? groups.map(g => g.root);

  const move = async (c: Category, to: number) => {
    const list = [...siblings(c)];
    const from = list.findIndex(item => item.id === c.id);
    if (from < 0 || to < 0 || to >= list.length || from === to) return;
    list.splice(from, 1);
    list.splice(to, 0, c);
    // Negative positions distinguish an explicit order from the built-in defaults.
    await tryWrite(() => db.transaction('rw', db.categories, async () => {
      await Promise.all(list.map((item, i) => db.categories.update(item.id!, { order: i - list.length })));
    }), t('common.saveFailed'));
  };

  const handle = (c: Category, sub: boolean) => {
    const list = siblings(c);
    if (query || list.length < 2) return null;
    const pos = list.findIndex(item => item.id === c.id);
    const label = t('add.reorder') + ' ' + displayName(c, lang);
    const hit = (e: React.PointerEvent<HTMLButtonElement>) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const id = Number(el?.closest(sub ? '[data-sub]' : '[data-root]')?.getAttribute(sub ? 'data-sub' : 'data-root') ?? NaN);
      return list.findIndex(item => item.id === id);
    };
    return (
      <button type="button" aria-label={label} aria-expanded={moving === c.id}
        className="grid h-11 w-11 shrink-0 touch-none select-none place-items-center rounded-xl text-slate-500 active:bg-emerald-100 cursor-grab"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          drag.current = { y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          if (Math.abs(e.clientY - drag.current.y) < 6 && !drag.current.moved) return;
          drag.current.moved = true;
          setTarget(list[hit(e)]?.id);
          const scroll = e.currentTarget.closest('.overflow-y-auto');
          if (scroll) {
            const box = scroll.getBoundingClientRect();
            scroll.scrollTop += e.clientY < box.top + 32 ? -12 : e.clientY > box.bottom - 32 ? 12 : 0;
          }
        }}
        onPointerCancel={() => { drag.current = null; setTarget(undefined); }}
        onPointerUp={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          if (drag.current?.moved) {
            void move(c, hit(e));
            setMoving(undefined);
          }
          setTarget(undefined);
          if (drag.current) drag.current.y = e.clientY;
        }}
        onClick={e => {
          if (!e.detail || !drag.current?.moved) setMoving(moving === c.id ? undefined : c.id);
          drag.current = null;
        }}
        onKeyDown={e => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          void move(c, pos + (e.key === 'ArrowUp' ? -1 : 1));
        }}
      ><GripVertical size={20} /></button>
    );
  };
  const row = (c: Category, sub: boolean, n: number) => (
    <><div className={target === c.id ? "flex items-center gap-1 ring-2 ring-emerald-500 rounded-xl" : "flex items-center gap-1"}>
    <button
      type="button"
      onClick={() => setEdit(c)}
      className={`flex min-w-0 flex-1 items-center gap-3 text-start ${sub ? 'min-h-11 py-1 ps-6' : 'min-h-14 py-2'} ${c.hidden ? 'opacity-55' : ''}`}
    >
      {sub ? (
        <CornerDownRight className="h-4 w-4 shrink-0 text-slate-400 rtl:-scale-x-100" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${c.color}22`, color: c.color }}>
          <DynamicIcon name={c.icon} className="h-5 w-5" />
        </span>
      )}
      <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${sub ? 'text-[15px]' : 'font-medium'}`}>{displayName(c, lang)}</span>
      {c.hidden && (
        <span className={`inline-flex items-center gap-1 ${smallCls} ${mutedCls}`}>
          <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          {t('more.catHidden')}
        </span>
      )}
      <span className={`${smallCls} ${mutedCls}`}>{t('more.entriesCount', { n })}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 rtl:-scale-x-100" strokeWidth={1.75} aria-hidden="true" />
    </button>
      <button
        type="button"
        onClick={() => void quickRemove(c)}
        aria-label={`${c.hidden ? t('more.catUnhide') : c.key ? t('more.catHide') : t('common.delete')}: ${displayName(c, lang)}`}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full active:scale-95 ${
          c.hidden ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
        }`}
      >
        {c.hidden ? <CirclePlus className="h-6 w-6" strokeWidth={1.75} /> : <CircleMinus className="h-6 w-6" strokeWidth={1.75} />}
      </button>
      {handle(c, sub)}
    </div>
    {moving === c.id && (
      <label className="flex items-center justify-between gap-2 p-2">
        {t('add.reorder')}
        <ChoiceField label={t('add.reorder')} value={String(c.id)} className="max-w-[65%] border-slate-200 dark:border-slate-700"
          onChange={v=>{const i=siblings(c).findIndex(item=>String(item.id)===v); if(i>=0) void move(c,i); setMoving(undefined);}}
          options={siblings(c).map((item,i)=>({value:String(item.id),label:(i+1)+' · '+displayName(item,lang)}))} />
      </label>
    )}</>
  );

  return (
    <>
      <Sheet
        open={open && !edit}
        onClose={onClose}
        size="screen"
        title={t('more.categoriesTitle')}
        footer={
          <Btn className="w-full" onClick={() => setEdit({ isNew: true })}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('common.newCategory')}
          </Btn>
        }
      >
        <div className="space-y-3 pt-1">
          <Segmented
            ariaLabel={t('more.type')}
            value={type}
            onChange={v=>{setType(v);setSearch('');}}
            options={[
              { value: 'expense', label: t('common.expense') },
              { value: 'income', label: t('common.income') },
            ]}
          />
          <input type="search" value={search} onChange={e=>setSearch(e.target.value)}
            aria-label={t('home.searchCategory')} placeholder={t('home.searchCategory')} className={inputCls}/>
          {!visible.length && <p role="status" className={mutedCls}>{t('more.helpNoResult')}</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map(({ root, subs }) => (
              <li key={root.id} data-root={root.id}>
                {row(root, false, counts.get(root.id ?? -1) ?? 0)}
                {subs.length > 0 && (
                  <ul className="pb-2">
                    {subs.map((c) => (
                      <li key={c.id} data-sub={c.id}>{row(c, true, counts.get(c.id ?? -1) ?? 0)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
      <CategoryEditSheet data={data} edit={edit} type={type} onClose={() => setEdit(null)} onAddSub={(p) => setEdit({ isNew: true, parentId: p })} />
    </>
  );
}

function CategoryEditSheet({
  data,
  edit,
  type,
  onClose,
  onAddSub,
}: {
  data: AppData;
  edit: Edit;
  type: 'expense' | 'income';
  onClose: () => void;
  onAddSub: (parentId: number) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [prev, setPrev] = useState<Edit>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [parentId, setParentId] = useState<number | undefined>(undefined);
  if (edit !== prev) {
    setPrev(edit);
    if (isNewEdit(edit)) {
      const p = edit.parentId != null ? data.categories.find((c) => c.id === edit.parentId) : undefined;
      setName('');
      setIcon(p?.icon ?? 'Tag');
      setColor(p?.color ?? COLOR_PALETTE[0]);
      setParentId(p?.id);
    } else if (edit) {
      setName(displayName(edit, lang));
      setIcon(edit.icon);
      setColor(edit.color);
      setParentId(edit.parentId);
    }
  }
  if (!edit) return null;
  const isNew = isNewEdit(edit);
  const cat = isNew ? null : edit;
  const ty = cat ? cat.type : type;
  const builtIn = !!cat?.key;
  const kids = cat?.id != null ? data.categories.filter((c) => c.parentId === cat.id) : [];
  // a user category without subs may move under a parent; built-ins keep their place
  const canMove = !builtIn && kids.length === 0;
  const parents = rootsOf(data.categories, ty).filter((r) => r.id !== cat?.id);
  const isRootCat = !cat || cat.parentId == null || !data.categories.some((c) => c.id === cat.parentId);

  const save = async () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) {
      toastError(t('more.enterName'));
      return;
    }
    const pid = canMove ? parentId : cat?.parentId;
    const lower = n.toLowerCase();
    const dup = data.categories.some(
      (c) =>
        c.type === ty &&
        (c.parentId ?? undefined) === (pid ?? undefined) &&
        c.id !== cat?.id &&
        (c.name.trim().toLowerCase() === lower || displayName(c, lang).toLowerCase() === lower)
    );
    if (dup) {
      toastError(t('more.catExists'));
      return;
    }
    const ok = await tryWrite(async () => {
      if (!cat) {
        const row: Category = { name: n, type: ty, icon, color };
        if (pid != null) row.parentId = pid;
        await db.categories.add(row);
      } else if (cat.id != null) {
        const changes: Partial<Category> = { icon, color };
        // a built-in keeps its translated label until the user really types a new name
        if (n !== displayName(cat, lang)) {
          changes.name = n;
          if (cat.key) changes.customName = true;
        }
        if (canMove) changes.parentId = pid;
        await db.categories.update(cat.id, changes);
      }
    }, t('common.saveFailed'));
    if (ok) onClose();
  };

  const toggleHidden = async () => {
    if (cat?.id == null) return;
    const hidden = !cat.hidden;
    const ok = await tryWrite(() => db.categories.update(cat.id!, { hidden }), t('common.saveFailed'));
    if (ok) {
      toast(t(hidden ? 'more.catHiddenToast' : 'more.catShownToast', { name: displayName(cat, lang) }), { kind: 'success' });
      onClose();
    }
  };

  const remove = async () => {
    if (!cat) return;
    if (kids.length) {
      toastError(t('more.catHasSubs'));
      return;
    }
    if (await deleteCategorySafely(cat, data.categories)) onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      size="screen"
      title={isNew ? t('common.newCategory') : t('more.editCategory')}
      footer={
        <div className="flex gap-2">
          {cat && builtIn && (
            <Btn variant="secondary" onClick={toggleHidden}>
              {cat.hidden ? t('more.catUnhide') : t('more.catHide')}
            </Btn>
          )}
          {cat && !builtIn && (
            <Btn variant="danger" onClick={remove}>
              {t('common.delete')}
            </Btn>
          )}
          <Btn className="flex-1" onClick={save}>
            {t('common.save')}
          </Btn>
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
        {builtIn && <p className={`${smallCls} ${mutedCls}`}>{t('more.catBuiltInNote')}</p>}

        {(isNew || canMove) && parents.length > 0 && (
          <div>
            <span className={`mb-1.5 block ${smallCls} font-medium ${mutedCls}`}>{t('more.catParent')}</span>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label={t('more.catParent')}>
              {[undefined, ...parents].map((p) => {
                const on = (p?.id ?? undefined) === (parentId ?? undefined);
                return (
                  <button
                    key={p?.id ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setParentId(p?.id)}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${
                      on ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {p && <DynamicIcon name={p.icon} className="h-4 w-4" style={{ color: p.color }} />}
                    {p ? displayName(p, lang) : t('more.catParentNone')}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {cat?.id != null && isRootCat && (
          <Btn variant="secondary" className="w-full" onClick={() => onAddSub(cat.id!)}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.catAddSub')}
          </Btn>
        )}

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
