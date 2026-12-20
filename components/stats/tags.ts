import type { Transaction } from '@/lib/types';
import type { CatSlice } from './stats-data';

export type Breakdown = 'categories' | 'people' | 'places';
export const tagCopy = {
  en: { people:'People', places:'Places', none:'Untagged', hint:'Add @Ahmed or #Karachi to a note. Only the first person and first place count.' },
  roman: { people:'Log', places:'Jagah', none:'Bina tag', hint:'Note mein @Ahmed ya #Karachi likho. Sirf pehla naam aur pehli jagah ginay jayenge.' },
  ur: { people:'لوگ', places:'جگہیں', none:'بغیر ٹیگ', hint:'نوٹ میں @احمد یا #کراچی لکھو۔ صرف پہلا نام اور پہلی جگہ شمار ہوں گے۔' }
};

type TagGroup = Exclude<Breakdown, 'categories'>;
function tag(tx: Transaction, group: TagGroup) {
  const pattern = group === 'people' ? /(?:^|\s)(@[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/u
    : /(?:^|\s)(#[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/u;
  return pattern.exec(tx.description || '')?.[1];
}

export function tagKey(tx: Transaction, group: TagGroup) {
  return tag(tx, group)?.toLowerCase() ?? 'none';
}

const colors = ['#059669','#2563eb','#9333ea','#ea580c','#e11d48','#0891b2'];
export function byTag(txs: Transaction[], group: TagGroup, none: string) {
  const map = new Map<string, CatSlice>();
  let total = 0;
  for (const tx of txs) {
    const label = tag(tx, group);
    const key = label?.toLowerCase() ?? 'none';
    let row = map.get(key);
    if (!row) {
      const color = label ? colors[map.size % colors.length] : '#94a3b8';
      row = { key, name: label ?? none, color, icon: group === 'people' ? 'User' : 'MapPin', total: 0, count: 0, pct: 0 };
      map.set(key, row);
    }
    row.total += tx.amount;
    row.count++;
    total += tx.amount;
  }
  const rows = [...map.values()];
  for (const row of rows) row.pct = total ? row.total / total : 0;
  return rows.sort((a,b) => b.total - a.total);
}
