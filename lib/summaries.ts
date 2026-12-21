import type { DBCore, DBCoreMutateRequest, DBCoreTransaction, Transaction as DexieTransaction } from 'dexie';
import type { Transaction } from './types';

export interface Summary {
  key: string;
  balance: number;
  income: number;
  expense: number;
  rev?: string;
  previous?: string;
  ids?: number[];
}

export const revisionKey = 'ledger:revision';
export function revision(): Summary {
  return {key:revisionKey, balance:0, income:0, expense:0, rev:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')};
}

function row(rows: Map<string, Summary>, key: string) {
  let r = rows.get(key);
  if (!r) {
    r = {key, balance: 0, income: 0, expense: 0};
    rows.set(key,r);
  }
  return r;
}

// Account openings remain in accounts. Transfers never change day or month income.
function apply(rows: Map<string, Summary>, tx: Transaction, sign: number) {
  const n = tx.amount * sign;
  row(rows,'account:'+tx.accountId).balance += tx.type === 'income' ? n : -n;
  if (tx.type === 'transfer') {
    if (tx.toAccountId != null) row(rows,'account:'+tx.toAccountId).balance += n;
  } else {
    row(rows,'month:'+tx.date.slice(0,7))[tx.type] += n;
    row(rows,'day:'+tx.date)[tx.type] += n;
  }
}

export async function rebuild(trans: DexieTransaction) {
  const rows = new Map<string, Summary>();
  const table = trans.table<Summary,string>('summaries');
  const ledger = trans.table<Transaction,number>('transactions');
  let last: number | undefined;
  for (;;) {
    const page: Transaction[] = await (last == null ? ledger.toCollection() : ledger.where(':id').above(last)).limit(2048).toArray();
    for (const tx of page) apply(rows,tx,1);
    if (page.length < 2048) break;
    last = page[page.length-1].id!;
  }
  await table.clear();
  await table.bulkPut(Array.from(rows.values()));
}

// One write boundary for manual, voice, recurring, undo, imports and trash.
// Extend the native transaction even when the caller writes only to transactions.
export function withSummaries(core: DBCore): DBCore {
  if (!core.schema.tables.some(t => t.name === 'summaries')) return core;
  const ledger = core.table('transactions');
  const summaries = core.table('summaries');
  const pending = new WeakMap<DBCoreTransaction, Promise<unknown>>();
  async function perform(req: DBCoreMutateRequest) {
    const {trans} = req;
    try {
      const delta = new Map<string, Summary>();
      if (req.type === 'deleteRange') {
        // A restore clears the whole ledger. Avoid materializing its old rows.
        const all = req.range.lower === undefined && req.range.upper === undefined && req.range.type === 3;
        if (!all) {
          const {result} = await ledger.query({trans,values:true,query:{index:ledger.schema.primaryKey,range:req.range}});
          for (const tx of result) apply(delta,tx,-1);
        }
        const response = await ledger.mutate(req);
        if (response.numFailures) throw response.failures[0];
        if (all) {
          const clear = await summaries.mutate(req);
          if (clear.numFailures) throw clear.failures[0];
          return response;
        }
        await flush(trans,delta);
        return response;
      }
      if (req.type !== 'delete') for (const tx of req.values) {
        if (!Number.isFinite(tx.amount) || tx.amount <= 0 || tx.amount > Number.MAX_SAFE_INTEGER / 100)
          throw new RangeError('Enter a positive amount within the supported range');
      }
      const keys = req.type === 'delete' ? req.keys : req.values.map((v,i) => v.id ?? req.keys?.[i]);
      const ids = req.type === 'add' ? [] : [...new Set(keys.filter(k => k != null))];
      const old = ids.length ? await ledger.getMany({trans,keys:ids}) : [];
      const before = new Map(ids.map((id,i) => [id,old[i]]));
      const response = await ledger.mutate(req);
      // Duplicate keys in a bulkPut must only contribute their final value.
      for (let i=0;i<keys.length;i++) {
        if (response.failures[i]) continue;
        const id = keys[i] ?? response.results?.[i];
        const prior = before.get(id);
        if (prior) apply(delta,prior,-1);
        if (req.type !== 'delete') apply(delta,req.values[i],1);
        before.set(id,req.type === 'delete' ? undefined : req.values[i]);
      }
      const changed = keys.length <= 64 ? keys.map((k,i) => k ?? response.results?.[i] ?? (keys.length === 1 ? response.lastResult : undefined)) : undefined;
      await flush(trans,delta,changed?.every(Number.isSafeInteger) ? changed : undefined);
      return response;
    } catch (error) {
      trans.abort();
      throw error;
    }
  }
  async function flush(trans: DBCoreTransaction, delta: Map<string,Summary>, ids?: number[]) {
    const values = Array.from(delta.values()).filter(r => r.balance || r.income || r.expense);
    values.push({...revision(),ids});
    const prior = await summaries.getMany({trans,keys:values.map(r=>r.key)});
    values[values.length-1].previous = prior[values.length-1]?.rev;
    values.forEach((v,i) => {
      if (!prior[i]) return;
      for (const k of ['balance','income','expense'] as const) v[k] += prior[i][k];
    });
    const saved = await summaries.mutate({trans,type:'put',values});
    if (saved.numFailures) throw Object.values(saved.failures)[0];
  }
  return {
    ...core,
    transaction(stores,mode,opts) {
      return core.transaction(mode === 'readwrite' && stores.includes('transactions') && !stores.includes('summaries')
        ? [...stores,'summaries'] : stores,mode,opts);
    },
    table(name) {
      if (name !== 'transactions') return core.table(name);
      return {...ledger, mutate(req) {
        const prev = pending.get(req.trans);
        const task = prev ? prev.then(() => perform(req)) : perform(req);
        pending.set(req.trans,task);
        return task;
      }};
    },
  };
}
