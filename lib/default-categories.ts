// Built-in categories + sub-categories (v7.1, DB v4). English names are STORED (other code and old backups
// look categories up by name, e.g. 'Other Expense', 'Committee', 'Committee payout'); the shown name comes
// from lib/i18n/strings/categories.ts by `key` unless the user renamed it (customName).
// Pure data + pure merge logic (no Dexie import) so Node scripts can test it.

import type { Category } from './types';

export interface BuiltIn {
  key: string; // 'food' or 'food.lunch'
  name: string; // stored English name
  type: 'expense' | 'income';
  icon: string;
  color: string;
  parent?: string; // parent key for subs
}

type Def = [key: string, name: string, icon: string, color: string, subs?: Array<[string, string]>];

const EXPENSE: Def[] = [
  ['food', 'Food & Dining', 'Utensils', '#f59e0b', [
    ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['fastfood', 'Fast food'],
    ['delivery', 'Food delivery'], ['restaurant', 'Restaurant'], ['sweets', 'Sweets & Mithai'],
  ]],
  ['tea', 'Tea & Snacks', 'Coffee', '#f97316', [
    ['chai', 'Chai'], ['samosa', 'Samosa & Pakora'], ['drinks', 'Cold drinks & Juice'], ['bakery', 'Bakery'],
  ]],
  ['groceries', 'Groceries', 'ShoppingCart', '#10b981', [
    ['atta', 'Atta & Chawal'], ['milk', 'Milk & Dahi'], ['sabzi', 'Sabzi'], ['fruits', 'Fruits'],
    ['meat', 'Meat & Chicken'], ['kiryana', 'Kiryana'], ['oil', 'Ghee & Oil'],
  ]],
  ['home', 'Home & Rent', 'Home', '#3b82f6', [
    ['rent', 'Rent'], ['repairs', 'Repairs'], ['furniture', 'Furniture & Items'], ['maid', 'Maid / Maasi'], ['cleaning', 'Cleaning'],
  ]],
  ['bills', 'Bills & Utilities', 'Zap', '#eab308', [
    ['electricity', 'Electricity'], ['gas', 'Gas'], ['water', 'Water'], ['internet', 'Internet'],
    ['landline', 'PTCL / Landline'], ['cable', 'Cable / TV'],
  ]],
  ['transport', 'Transport', 'Car', '#06b6d4', [
    ['rickshaw', 'Rickshaw'], ['ride', 'Ride apps'], ['bus', 'Bus / Metro'], ['parking', 'Parking & Toll'], ['service', 'Car / Bike service'],
  ]],
  ['fuel', 'Fuel', 'Fuel', '#6366f1', [['petrol', 'Petrol'], ['diesel', 'Diesel'], ['cng', 'CNG']]],
  ['health', 'Health & Meds', 'HeartPulse', '#ef4444', [
    ['doctor', 'Doctor'], ['medicines', 'Medicines'], ['lab', 'Lab tests'], ['hospital', 'Hospital'], ['hakeem', 'Hakeem'],
  ]],
  ['shopping', 'Shopping', 'ShoppingBag', '#ec4899', [
    ['clothes', 'Clothes'], ['shoes', 'Shoes'], ['electronics', 'Electronics'], ['online', 'Online shopping'], ['cosmetics', 'Cosmetics'],
  ]],
  ['mobile', 'Mobile & Net', 'Smartphone', '#8b5cf6', [['load', 'Load'], ['packages', 'Packages'], ['device', 'Phone / Device']]],
  ['family', 'Family & Kids', 'Baby', '#14b8a6', [
    ['kids', 'Kids'], ['pocket', 'Pocket money'], ['baby', 'Baby items'], ['parents', 'Parents'], ['spouse', 'Wife / Husband'],
  ]],
  ['education', 'Education', 'BookOpen', '#0ea5e9', [
    ['fees', 'School fees'], ['tuition', 'Tuition'], ['books', 'Books & Stationery'], ['uniform', 'Uniform'], ['courses', 'Courses'],
  ]],
  ['gifts', 'Gifts & Charity', 'Gift', '#f43f5e', [
    ['zakat', 'Zakat'], ['sadqa', 'Sadqa / Khairat'], ['eidi', 'Eidi given'], ['salami', 'Shaadi salami'], ['qurbani', 'Qurbani'], ['masjid', 'Masjid'],
  ]],
  ['personal', 'Personal Care', 'Scissors', '#d946ef', [['barber', 'Barber'], ['salon', 'Salon'], ['toiletries', 'Toiletries']]],
  ['entertainment', 'Entertainment', 'Clapperboard', '#a855f7', [
    ['movies', 'Movies'], ['games', 'Games'], ['subscriptions', 'Subscriptions'], ['outing', 'Outing'],
  ]],
  ['friends', 'Friends & Gup Shup', 'PartyPopper', '#fb923c', [['hangout', 'Hangout'], ['treat', 'Treat']]],
  ['office', 'Office & Work', 'BriefcaseBusiness', '#475569', [['lunch', 'Office lunch'], ['travel', 'Work travel'], ['supplies', 'Office supplies']]],
  ['committee', 'Committee', 'Users', '#0d9488'],
  ['installments', 'Installments', 'CalendarClock', '#7c3aed', [['bike', 'Bike qist'], ['mobile', 'Mobile qist'], ['loan', 'Loan EMI']]],
  ['travel', 'Travel', 'Plane', '#0284c7', [['tickets', 'Tickets'], ['hotel', 'Hotel'], ['umrah', 'Umrah / Hajj']]],
  ['fitness', 'Fitness & Gym', 'Dumbbell', '#84cc16', [['gym', 'Gym fees'], ['supplements', 'Supplements'], ['sports', 'Sports']]],
  ['other_exp', 'Other Expense', 'Tag', '#64748b'],
];

const INCOME: Def[] = [
  ['salary', 'Salary', 'Briefcase', '#10b981'],
  ['freelance', 'Freelance', 'Laptop', '#3b82f6'],
  ['business', 'Business', 'TrendingUp', '#8b5cf6'],
  ['bonus', 'Bonus', 'Award', '#f59e0b'],
  ['parttime', 'Part-time', 'Clock', '#0ea5e9'],
  ['investment', 'Investment & Profit', 'PiggyBank', '#059669'],
  ['rent_in', 'Rent received', 'KeyRound', '#6366f1'],
  ['gifts_in', 'Gifts received', 'Gift', '#ec4899', [['eidi', 'Eidi'], ['salami', 'Salami']]],
  ['committee_payout', 'Committee payout', 'HandCoins', '#0d9488'],
  ['other_inc', 'Other Income', 'Coins', '#14b8a6'],
];

function flatten(defs: Def[], type: 'expense' | 'income'): BuiltIn[] {
  const out: BuiltIn[] = [];
  for (const [key, name, icon, color] of defs) out.push({ key, name, type, icon, color });
  for (const [key, , icon, color, subs] of defs) {
    for (const [sk, sn] of subs ?? []) out.push({ key: `${key}.${sk}`, name: sn, type, icon, color, parent: key });
  }
  return out;
}

/** Parents first (in grid order), then subs. Index = default order. */
export const BUILT_INS: BuiltIn[] = [...flatten(EXPENSE, 'expense'), ...flatten(INCOME, 'income')];
export const BUILT_IN_BY_KEY = new Map(BUILT_INS.map((b) => [b.key, b]));

/** The 20 defaults every v1-v3 install was seeded with (name, icon, color) -> key. */
const LEGACY: Array<[key: string, name: string, icon: string, color: string]> = [
  ['food', 'Food & Dining', 'Utensils', '#f59e0b'],
  ['tea', 'Tea & Snacks', 'Coffee', '#f97316'],
  ['groceries', 'Groceries', 'ShoppingCart', '#10b981'],
  ['home', 'Home & Rent', 'Home', '#3b82f6'],
  ['bills', 'Bills & Utilities', 'Zap', '#eab308'],
  ['transport', 'Transport', 'Car', '#06b6d4'],
  ['fuel', 'Fuel', 'Fuel', '#6366f1'],
  ['health', 'Health & Meds', 'HeartPulse', '#ef4444'],
  ['shopping', 'Shopping', 'ShoppingBag', '#ec4899'],
  ['mobile', 'Mobile & Net', 'Smartphone', '#8b5cf6'],
  ['family', 'Family & Kids', 'Baby', '#14b8a6'],
  ['gifts', 'Gifts & Charity', 'Gift', '#f43f5e'],
  ['education', 'Education', 'BookOpen', '#0ea5e9'],
  ['fitness', 'Fitness & Gym', 'Dumbbell', '#84cc16'],
  ['other_exp', 'Other Expense', 'Tag', '#64748b'],
  ['salary', 'Salary', 'Briefcase', '#10b981'],
  ['freelance', 'Freelance', 'Laptop', '#3b82f6'],
  ['business', 'Business', 'TrendingUp', '#8b5cf6'],
  ['bonus', 'Bonus', 'Award', '#f59e0b'],
  ['other_inc', 'Other Income', 'Coins', '#14b8a6'],
];

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Minimal table surface used by the merge (Dexie Table satisfies it; tests use a shim). */
export interface CategoryTableLike {
  toArray(): Promise<Category[]>;
  update(id: number, changes: Partial<Category>): Promise<number>;
  bulkAdd(items: Category[], options: { allKeys: true }): Promise<number[]>;
}

/**
 * Give old default categories their keys and add any missing built-in parents/subs.
 * Never deletes, never renames, never touches transactions. Idempotent (matches by key first).
 * Must run inside ONE rw transaction on the categories table (two tabs then cannot both add).
 */
export async function mergeBuiltIns(table: CategoryTableLike): Promise<{ keyed: number; added: number }> {
  const all = await table.toArray();
  const byKey = new Map<string, Category>();
  for (const c of all) if (c.key && !byKey.has(c.key)) byKey.set(c.key, c);
  let keyed = 0;
  const claim = async (c: Category, key: string, extra: Partial<Category> = {}) => {
    if (c.id == null) return;
    const order = BUILT_INS.findIndex((b) => b.key === key);
    const changes: Partial<Category> = { key, order, ...extra };
    await table.update(c.id, changes);
    Object.assign(c, changes);
    byKey.set(key, c);
    keyed++;
  };

  // 1. roots: exact name (same type, no key, not a sub) ...
  const free = (c: Category) => !c.key && c.parentId == null;
  for (const b of BUILT_INS) {
    if (b.parent || byKey.has(b.key)) continue;
    const hit = all.find((c) => free(c) && c.type === b.type && norm(c.name) === norm(b.name));
    if (hit) await claim(hit, b.key);
  }
  // ... then renamed old defaults: untouched icon + colour of the v1-v3 seed (shown with their own name)
  for (const [key, , icon, color] of LEGACY) {
    if (byKey.has(key)) continue;
    const b = BUILT_IN_BY_KEY.get(key)!;
    const hit = all.find((c) => free(c) && c.type === b.type && c.icon === icon && c.color.toLowerCase() === color);
    if (hit) await claim(hit, key, { customName: true });
  }

  // 2. add missing roots
  const roots = BUILT_INS.filter((b) => !b.parent && !byKey.has(b.key));
  if (roots.length) {
    const rows: Category[] = roots.map((b) => ({
      name: b.name, type: b.type, icon: b.icon, color: b.color, key: b.key, order: BUILT_INS.indexOf(b),
    }));
    const ids = await table.bulkAdd(rows, { allKeys: true });
    rows.forEach((r, i) => byKey.set(r.key!, { ...r, id: ids[i] }));
  }

  // 3. subs: reuse a user's own sub with the same name under that parent, else add
  const subs: Category[] = [];
  for (const b of BUILT_INS) {
    if (!b.parent || byKey.has(b.key)) continue;
    const parent = byKey.get(b.parent);
    if (parent?.id == null) continue;
    const mine = all.find((c) => !c.key && c.parentId === parent.id && norm(c.name) === norm(b.name));
    if (mine) {
      await claim(mine, b.key);
      continue;
    }
    subs.push({
      name: b.name, type: parent.type, icon: b.icon, color: b.color, key: b.key, parentId: parent.id, order: BUILT_INS.indexOf(b),
    });
  }
  if (subs.length) await table.bulkAdd(subs, { allKeys: true });
  return { keyed, added: roots.length + subs.length };
}
