const indexKey = 'hisabflow:book-index';
type Book = {id:string; name:string};
export function books():Book[] {
  if (typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(localStorage.getItem(indexKey) || '[]');
    return Array.isArray(list) ? list.filter(b=>typeof b?.name === 'string' && /^[a-f0-9-]{36}$/.test(b.id)) : [];
  } catch { return []; }
}
export const requestedBook = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('book');

// Recover isolated databases after an index loss. Never open an unknown link as Main.
export async function recoverBooks() {
  if (!globalThis.indexedDB?.databases) return false;
  const names = await indexedDB.databases();
  const list = books();
  let changed = false;
  for (const {name} of names) {
    const id = /^MoneyTrackerPWADB:([a-f0-9-]{36})$/.exec(name ?? '')?.[1];
    if (!id || list.some(b => b.id === id)) continue;
    list.push({id, name:'Cashbook ' + id.slice(0,8)});
    changed = true;
  }
  if (changed) localStorage.setItem(indexKey,JSON.stringify(list));
  return changed && list.some(b => b.id === requestedBook);
}

export const activeBook = typeof window === 'undefined' ? undefined :
  books().find(b=>b.id === new URLSearchParams(window.location.search).get('book'));
export const bookSuffix = activeBook ? ':' + activeBook.id : '';
export function switchBook(id:string) {
  const url = new URL(window.location.href);
  if(id) url.searchParams.set('book',id);
  else url.searchParams.delete('book');
  window.location.replace(url.href);
}
export function createBook(name:string) {
  const list = books();
  if (!name.trim() || list.some(b=>b.name.toLowerCase() === name.trim().toLowerCase())) throw Error();
  const id = crypto.randomUUID();
  localStorage.setItem(indexKey, JSON.stringify([...list,{id,name:name.trim()}]));
  switchBook(id);
}
