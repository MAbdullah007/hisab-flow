const indexKey = 'hisabflow:book-index';
type Book = {id:string; name:string};
export function books():Book[] {
  if (typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(localStorage.getItem(indexKey) || '[]');
    return Array.isArray(list) ? list.filter(b=>typeof b?.name === 'string' && /^[a-f0-9-]{36}$/.test(b.id)) : [];
  } catch { return []; }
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
