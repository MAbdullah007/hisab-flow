// Instant open, part 2: the very first frame of a returning user shows their real Home,
// painted from plain HTML before any app JS runs.
//
// - When the user leaves the app (or the Home data changes) we keep a copy of the Home screen's HTML
//   in localStorage (never when a PIN is set, never another month or a half-open state).
// - On the next open, BOOT_SCRIPT (inline, end of <body>, no JS bundle needed) lays that copy over the
//   app's own <main> (hidden meanwhile). Once the live data is in, React has rendered the same Home in
//   the same place and removeBootCopy() drops the copy before the browser paints again, so the user
//   sees one steady screen (no placeholder, no half-filled Home, no jump).
// - It also catches a tap on the + button made before the app JS is ready (EARLY_TAP), so the
//   Add sheet still opens: the + works from the first frame.
//
// PREPAINT_FLAGS (in <head>) marks <html> with data-hf-snap / data-hf-boot so CSS can choose
// between the brand-new-user Home (pre-rendered in the HTML) and the returning-user placeholder.

import { bookSuffix } from '../books';
export const BOOT_KEY = 'hisabflow:boot:v1' + bookSuffix;
const SNAPSHOT_KEY = 'hisabflow:snapshot:v1';

interface BootCopy {
  /** YYYY-MM-DD the copy was taken. Used for the same month only; on a later day the parts that depend
   *  on "today" (marked data-hf-day: today's spend, day titles) stay blank until the live Home is in. */
  day: string;
  lang: string;
  html: string;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Inline <head> code (runs before first paint). Keep it tiny and ES5. */
export const PREPAINT_FLAGS = `try{var d=document.documentElement,s=localStorage.getItem(${JSON.stringify(SNAPSHOT_KEY)});if(s&&!JSON.parse(s).hasPin&&!new URLSearchParams(location.search).has('book')){d.setAttribute("data-hf-snap","");var b=JSON.parse(localStorage.getItem(${JSON.stringify(BOOT_KEY)})||"null"),n=new Date(),t=n.getFullYear()+"-"+("0"+(n.getMonth()+1)).slice(-2)+"-"+("0"+n.getDate()).slice(-2),l=localStorage.getItem("hf:lang")||"en";if(b&&b.html&&b.lang===l&&b.day&&b.day.slice(0,7)===t.slice(0,7)&&!matchMedia("(min-width: 768px)").matches){d.setAttribute("data-hf-boot","");if(b.day!==t)d.setAttribute("data-hf-stale","")}}}catch(e){}`;

/** Inline end-of-<body> code: lay the saved Home copy over the placeholder + catch early + taps. */
export const BOOT_SCRIPT = `(function(){var w=window;w.__hfEarly=0;document.addEventListener("click",function(e){var t=e.target;if(!w.__hfLive&&t&&t.closest&&t.closest("[data-hf-fab]"))w.__hfEarly=1},true);try{var d=document.documentElement;if(!d.hasAttribute("data-hf-boot"))return;var b=JSON.parse(localStorage.getItem(${JSON.stringify(BOOT_KEY)})||"null");if(!b||!b.html||JSON.parse(localStorage.getItem("hisabflow:snapshot:v1")||"{}").hasPin)return;var o=document.createElement("div");o.id="hf-boot";o.setAttribute("aria-hidden","true");o.innerHTML=b.html;document.body.appendChild(o)}catch(e){document.documentElement.removeAttribute("data-hf-boot")}})()`;

/** React has rendered the live screen: drop the HTML copy (call from a layout effect, before paint). */
export function removeBootCopy(): void {
  if (typeof document === 'undefined') return;
  document.getElementById('hf-boot')?.remove();
  document.documentElement.removeAttribute('data-hf-boot');
  document.documentElement.removeAttribute('data-hf-stale');
}

/** A + tap that happened before the app JS was ready (consumed once). */
export function takeEarlyTap(): boolean {
  const w = window as Window & { __hfEarly?: number; __hfLive?: boolean };
  w.__hfLive = true;
  const tapped = w.__hfEarly === 1;
  w.__hfEarly = 0;
  return tapped;
}

export function clearBootCopy(): void {
  try {
    localStorage.removeItem(BOOT_KEY);
  } catch {
    // ignore
  }
}

/**
 * Keep a copy of the visible Home screen. `ok` = Home tab showing, current month, live data,
 * no PIN, nothing selected. Bubbles/tips and swipe-open rows are left out.
 */
export function saveBootCopy(ok: boolean, lang: string): void {
  if (typeof document === 'undefined') return;
  if (!ok) return;
  try {
    const panel = document.querySelector<HTMLElement>('[data-hf-panel="home"]');
    const main = panel?.closest('main');
    if (!panel || !main || panel.hidden || document.documentElement.dataset.selecting) return;
    if (!panel.querySelector('[data-hf-current-month]')) return; // empty state or another month
    const clone = panel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[role="status"], [role="menu"], [data-hf-transient]').forEach((n) => n.remove());
    clone.querySelectorAll<HTMLElement>('[data-tx-row] > [role="button"]').forEach((n) => n.style.removeProperty('transform'));
    clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    clone.removeAttribute('data-hf-panel');
    const cls = main.className.replace(/\bhf-main\b/, '');
    const html = `<main class="${cls}" style="${main.getAttribute('style') ?? ''}">${clone.outerHTML}</main>`;
    if (html.length > 400_000) return;
    const copy: BootCopy = { day: today(), lang, html };
    localStorage.setItem(BOOT_KEY, JSON.stringify(copy));
  } catch {
    // quota / private mode: the copy is only an optimisation
  }
}
