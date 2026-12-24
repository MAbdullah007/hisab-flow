// applyVoicePlan(): the ONLY voice file that writes to the database.
// All writes happen in one Dexie transaction; undo() reverts exactly what was done.
import { repay } from '../repay.ts';
import { db } from '../db.ts';
import { localDate, localTime } from '../date.ts';
import type { Category, DebtRecord, Transaction } from '../types';
import type { ApplyResult, DraftEntry, VoicePlan } from './types';

/** Optional changes made in the confirm card. Entry key: `${intentIndex}.${entryIndex}`. */
export interface VoiceApplyEdits {
  skipIntents?: number[];
  entries?: Record<string, Partial<DraftEntry> & { skip?: boolean }>;
}

const PALETTE = ['#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#14b8a6', '#6366f1', '#84cc16', '#64748b'];

function fmt(n: number, cur: string): string {
  return `${cur} ${Math.round(n).toLocaleString('en-US')}`;
}

export async function applyVoicePlan(plan: VoicePlan, edits?: VoiceApplyEdits): Promise<ApplyResult> {
  for (const intent of plan.intents) {
    const amounts = intent.kind === 'add' ? intent.entries.map(e => e.amount)
      : intent.kind === 'debt' ? [intent.amount]
      : intent.kind === 'edit' && intent.patch.amount !== undefined ? [intent.patch.amount]
      : intent.kind === 'debt-settle' && intent.amount != null ? [intent.amount] : [];
    if (amounts.some(n => n == null || !Number.isFinite(n) || n < 0.01 || n > 9999999999)) throw Error('Invalid amount');
  }
  const [settings, accounts] = await Promise.all([db.settings.toCollection().first(), db.accounts.toArray()]);
  const cur = settings?.currency || 'Rs';
  const fallbackAccount = (accounts.find((a) => a.type === 'cash') ?? accounts[0])?.id;

  const createdTx: number[] = [];
  const createdDebts: number[] = [];
  const createdCats: number[] = [];
  const restoreTx: Transaction[] = []; // previous rows of edited or deleted transactions
  const undoPayments: Array<Awaited<ReturnType<typeof repay>>> = [];
  const restoreCats: Category[] = []; // previous rows of renamed / hidden categories
  const added: string[] = [];
  const done: string[] = [];
  const skipped: string[] = [];

  await db.transaction('rw', [db.transactions, db.categories, db.debts, db.trash, db.receipts, db.accounts], async () => {
    const catCache = new Map<string, number>();
    const ensureCategory = async (nc: NonNullable<DraftEntry['newCategory']>, parentId?: number): Promise<number | undefined> => {
      const name = nc.name.trim();
      if (!name) return undefined;
      const key = `${nc.type}:${parentId ?? ''}:${name.toLowerCase()}`;
      if (catCache.has(key)) return catCache.get(key);
      const existing = (await db.categories.where('name').equalsIgnoreCase(name).toArray()).find(
        (c) => c.type === nc.type && !c.hidden && (parentId == null || c.parentId === parentId)
      );
      if (existing?.id != null) {
        catCache.set(key, existing.id);
        return existing.id;
      }
      const count = await db.categories.count();
      const cat: Omit<Category, 'id'> = { name, type: nc.type, icon: nc.icon || 'Tag', color: PALETTE[count % PALETTE.length], ...(parentId != null ? { parentId } : {}) };
      const id = (await db.categories.add(cat as Category)) as number;
      createdCats.push(id);
      catCache.set(key, id);
      return id;
    };

    let seq = 0;
    for (let i = 0; i < plan.intents.length; i++) {
      if (edits?.skipIntents?.includes(i)) continue;
      const intent = plan.intents[i];
      switch (intent.kind) {
        case 'add': {
          for (let j = 0; j < intent.entries.length; j++) {
            const over = edits?.entries?.[`${i}.${j}`];
            if (over?.skip) continue;
            const e: DraftEntry = { ...intent.entries[j], ...over };
            if (e.amount == null || !(e.amount > 0)) {
              skipped.push(`${e.title} (amount nahi)`);
              continue;
            }
            const accountId = e.accountId ?? fallbackAccount;
            if (accountId == null) {
              skipped.push(`${e.title} (account nahi)`);
              continue;
            }
            if (e.type === 'transfer' && (e.toAccountId == null || e.toAccountId === accountId)) {
              skipped.push(`${e.title} (doosra account nahi)`);
              continue;
            }
            if (!await db.accounts.get(accountId) || (e.type === 'transfer' && !await db.accounts.get(e.toAccountId!))) throw Error('Unknown account');
            if (e.type !== 'transfer' && e.categoryId != null && !e.newCategory && (await db.categories.get(e.categoryId))?.type !== e.type) throw Error('Unknown category');
            let categoryId = e.type === 'transfer' ? undefined : e.categoryId;
            if (e.type !== 'transfer' && e.newCategory) categoryId = (await ensureCategory(e.newCategory)) ?? categoryId;
            const row: Omit<Transaction, 'id'> = {
              type: e.type,
              amount: e.amount,
              title: e.title.trim() || 'Voice entry',
              // the entry note (Transaction.description): only the who / why words the parser kept.
              // Never the whole sentence: "chai add kar do 2 din pehle" must save as just "Chai".
              description: e.note?.trim() ?? '',
              categoryId,
              accountId,
              toAccountId: e.type === 'transfer' ? e.toAccountId : undefined,
              date: e.date,
              time: localTime(),
              createdAt: Date.now() + seq++,
            };
            const id = (await db.transactions.add(row as Transaction)) as number;
            createdTx.push(id);
            added.push(`${row.title} ${fmt(row.amount, cur)}`);
          }
          break;
        }
        case 'debt': {
          if (intent.amount == null || !(intent.amount > 0) || !intent.person.trim()) {
            skipped.push(`${intent.person || 'udhaar'} (amount nahi)`);
            break;
          }
          const row: Omit<DebtRecord, 'id'> = {
            personName: intent.person.trim(),
            type: intent.debtType,
            amount: intent.amount,
            paidAmount: 0,
            note: intent.note,
            date: intent.date,
            settled: false,
          };
          const id = (await db.debts.add(row as DebtRecord)) as number;
          createdDebts.push(id);
          done.push(`${row.personName} ${row.type === 'lent' ? 'ko diye' : 'se liye'} ${fmt(row.amount, cur)} (udhaar)`);
          break;
        }
        case 'debt-settle': {
          const debt = intent.debtId == null ? undefined : await db.debts.get(intent.debtId);
          if (!debt?.id || debt.settled || debt.type !== intent.direction ||
              debt.personName.trim().toLowerCase() !== intent.person.trim().toLowerCase()) throw Error('Debt changed');
          const remaining = Math.round((debt.amount - debt.paidAmount) * 100) / 100;
          const pay = intent.amount ?? remaining;
          if (remaining <= 0 || pay > remaining) throw Error('Check outstanding amount');
          undoPayments.push(await repay(db, [debt], pay, intent.date || localDate()));
          const paidAmount = Math.round((debt.paidAmount + pay) * 100) / 100;
          done.push(paidAmount >= debt.amount ? `${debt.personName} ka udhaar poora ho gaya` : `${debt.personName}: ${fmt(pay, cur)} wapas, ${fmt(debt.amount - paidAmount, cur)} baqi`);
          break;
        }
        case 'delete': {
          if (intent.targetTxId == null) {
            skipped.push(intent.description);
            break;
          }
          const row = await db.transactions.get(intent.targetTxId);
          if (!row) {
            skipped.push('entry nahi mili');
            break;
          }
          restoreTx.push({ ...row });
          const image = (await db.receipts.get(intent.targetTxId))?.data;
          await db.trash.put({ id: intent.targetTxId, tx: row, deletedAt: Date.now(), image });
          await db.receipts.delete(intent.targetTxId);
          await db.transactions.delete(intent.targetTxId);
          done.push(`${row.title} ${fmt(row.amount, cur)} delete ho gayi`);
          break;
        }
        case 'edit': {
          if (intent.targetTxId == null) {
            skipped.push(intent.description);
            break;
          }
          const row = await db.transactions.get(intent.targetTxId);
          if (!row) {
            skipped.push('entry nahi mili');
            break;
          }
          const patch: Partial<Transaction> = { ...intent.patch };
          if (intent.newCategory) {
            const id = await ensureCategory(intent.newCategory);
            if (id != null) patch.categoryId = id;
          }
          if (!Object.keys(patch).length) {
            skipped.push('kuch badalna nahi tha');
            break;
          }
          restoreTx.push({ ...row });
          await db.transactions.update(intent.targetTxId, patch);
          done.push(`${row.title} update ho gayi`);
          break;
        }
        case 'cat-create': {
          if (intent.existingId != null) {
            skipped.push(`${intent.name} (pehle se hai)`);
            break;
          }
          const before = createdCats.length;
          const id = await ensureCategory({ name: intent.name, type: intent.type, icon: intent.icon }, intent.parentId);
          if (id == null) skipped.push('category ka naam nahi');
          else done.push(createdCats.length > before ? `Nayi category: ${intent.name}` : `${intent.name} pehle se hai`);
          break;
        }
        case 'cat-rename': {
          const cat = intent.categoryId != null ? await db.categories.get(intent.categoryId) : undefined;
          const to = intent.to.trim();
          if (!cat?.id || !to) {
            skipped.push(intent.description);
            break;
          }
          restoreCats.push({ ...cat });
          await db.categories.update(cat.id, { name: to, ...(cat.key ? { customName: true } : {}) });
          done.push(`${cat.name} ka naam ab ${to}`);
          break;
        }
        case 'cat-delete': {
          // only built-ins are handled here (hidden, entries untouched). The user's own categories go through
          // lib/ui/delete-actions deleteCategorySafely in the UI, which asks where to move the entries first.
          const cat = intent.categoryId != null ? await db.categories.get(intent.categoryId) : undefined;
          if (!cat?.id || !cat.key) {
            skipped.push(intent.description);
            break;
          }
          const kids = await db.categories.where('parentId').equals(cat.id).toArray();
          for (const c of [cat, ...kids]) {
            if (c.id == null || c.hidden) continue;
            restoreCats.push({ ...c });
            await db.categories.update(c.id, { hidden: true });
          }
          done.push(`${cat.name} chhupa di (entries wahi hain)`);
          break;
        }
        case 'move': {
          let to = intent.toCategoryId;
          if (intent.newCategory) to = (await ensureCategory(intent.newCategory)) ?? to;
          if (to == null || !intent.txIds.length) {
            skipped.push(intent.description);
            break;
          }
          let n = 0;
          for (const id of intent.txIds) {
            const row = await db.transactions.get(id);
            if (!row || row.type === 'transfer' || row.categoryId === to) continue;
            restoreTx.push({ ...row });
            await db.transactions.update(id, { categoryId: to });
            n++;
          }
          done.push(`${n} ${n === 1 ? 'entry' : 'entries'} ${intent.toName} mein`);
          break;
        }
        default:
          break;
      }
    }
    if (skipped.length) throw Error('Incomplete voice plan');
  });

  const parts: string[] = [];
  if (added.length) parts.push(`${added.length} ${added.length === 1 ? 'entry' : 'entries'} add ho gayi: ${added.join(', ')}`);
  parts.push(...done);
  if (skipped.length) parts.push(`Chhor di: ${skipped.join(', ')}`);
  const summary = parts.join('. ') || 'Kuch save nahi hua.';

  let undone = false;
  const undo = async () => {
    if (undone) return;
    undone = true;
    await db.transaction('rw', [db.transactions, db.categories, db.debts, db.trash, db.receipts], async () => {
      if (createdTx.length) await db.transactions.bulkDelete(createdTx);
      for (const undoPayment of undoPayments.slice().reverse()) await undoPayment();
      if (createdDebts.length) {
        const live = await db.debts.bulkGet(createdDebts);
        if (live.some(d => !d || d.paidAmount)) throw Error('Debt changed');
        await db.debts.bulkDelete(createdDebts);
      }
      for (const t of restoreTx) {
        if (t.id == null) continue;
        const removed = await db.trash.get(t.id);
        if (removed?.image) await db.receipts.put({id:t.id, data:removed.image});
        await db.trash.delete(t.id);
      }
      if (restoreTx.length) await db.transactions.bulkPut(restoreTx.slice().reverse()); // earliest snapshot wins

      if (restoreCats.length) await db.categories.bulkPut(restoreCats.slice().reverse());
      for (const id of createdCats) {
        const inUse = await db.transactions.where('categoryId').equals(id).count();
        if (!inUse) await db.categories.delete(id);
      }
    });
  };

  return { summary, undo };
}
