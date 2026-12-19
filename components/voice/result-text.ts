// Builds the "saved" toast after a voice save, in the user's language, from the plan's intents.
// (applyVoicePlan's own `summary` is Roman Urdu only, so the UI does not show it.)

import type { AppData } from '@/lib/app-data';
import { categoryLabel, displayName } from '@/lib/categories';
import { formatMoney } from '@/lib/format';
import { translate, type Lang } from '@/lib/i18n';
import type { VoiceIntent } from '@/lib/voice/types';

const MAX_LISTED = 3;

// Texts for the category / move commands (confirm card + toast), in all 3 app languages.
const CMD: Record<string, Record<Lang, string>> = {
  note: { en: 'Note', roman: 'Note', ur: 'نوٹ' },
  notePh: { en: 'Note (optional), e.g. with family', roman: 'Note (optional), jaise family ke saath', ur: 'نوٹ (اختیاری)، جیسے فیملی کے ساتھ' },
  createTitle: { en: 'New category', roman: 'Nayi category', ur: 'نئی کیٹیگری' },
  createUnder: { en: 'under {parent}', roman: '{parent} mein', ur: '{parent} میں' },
  exists: { en: '"{name}" already exists', roman: '"{name}" pehle se hai', ur: '"{name}" پہلے سے موجود ہے' },
  deleteTitle: { en: 'Remove category', roman: 'Category hatayein', ur: 'کیٹیگری ہٹائیں' },
  deleteBuiltIn: {
    en: 'Built-in category: it will be hidden. Its {n} entries stay as they are.',
    roman: 'Built-in category hai: chhupa di jayegi. Iski {n} entries waisi hi rahengi.',
    ur: 'یہ بلٹ اِن کیٹیگری ہے: چھپا دی جائے گی۔ اس کی {n} انٹریز ویسی ہی رہیں گی۔',
  },
  deleteOwn: {
    en: 'It has {n} entries. You will choose where to move them first.',
    roman: 'Is mein {n} entries hain. Pehle poocha jayega ke kahan shift karni hain.',
    ur: 'اس میں {n} انٹریز ہیں۔ پہلے پوچھا جائے گا کہ انہیں کہاں منتقل کرنا ہے۔',
  },
  deleteEmpty: { en: 'No entries in it.', roman: 'Is mein koi entry nahi.', ur: 'اس میں کوئی انٹری نہیں۔' },
  notFound: { en: 'Category "{name}" not found', roman: '"{name}" category nahi mili', ur: '"{name}" کیٹیگری نہیں ملی' },
  renameTitle: { en: 'Rename category', roman: 'Category ka naam badlein', ur: 'کیٹیگری کا نام بدلیں' },
  moveTitle: { en: 'Move {n} entries to {to}', roman: '{n} entries {to} mein shift', ur: '{n} انٹریز {to} میں منتقل' },
  moveNone: { en: 'No matching entries found', roman: 'Aisi koi entry nahi mili', ur: 'ایسی کوئی انٹری نہیں ملی' },
  more: { en: '+{n} more', roman: '+{n} aur', ur: '+{n} مزید' },
  doCreate: { en: 'Create category', roman: 'Category bana do', ur: 'کیٹیگری بنا دیں' },
  doDelete: { en: 'Remove category', roman: 'Category hata do', ur: 'کیٹیگری ہٹا دیں' },
  doRename: { en: 'Rename', roman: 'Naam badlo', ur: 'نام بدلیں' },
  doMove: { en: 'Move entries', roman: 'Entries shift karo', ur: 'انٹریز منتقل کریں' },
  created: { en: 'Category {name} created', roman: '{name} category ban gayi', ur: '{name} کیٹیگری بن گئی' },
  renamed: { en: '{from} is now {to}', roman: '{from} ka naam ab {to}', ur: '{from} کا نام اب {to}' },
  hidden: { en: '{name} hidden', roman: '{name} chhupa di', ur: '{name} چھپا دی' },
  moved: { en: '{n} entries moved to {to}', roman: '{n} entries {to} mein chali gayi', ur: '{n} انٹریز {to} میں چلی گئیں' },
};

/** Text for the category / move commands in the app language. */
export function cmdText(key: keyof typeof CMD, lang: Lang, vars: Record<string, string | number> = {}): string {
  const s = CMD[key]?.[lang] ?? CMD[key]?.en ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export function voiceResultText(todo: VoiceIntent[], data: AppData, lang: Lang): string {
  const s = data.settings;
  const money = (n: number) => formatMoney(n, s.currency || 'Rs', false, s.numberFormat ?? 'pk');
  const tr = (key: string, vars?: Record<string, string | number>) => translate(key, vars, lang);
  const sep = lang === 'ur' ? '، ' : ', ';
  const txTitle = (id: number | null) => data.transactions.find((x) => x.id === id)?.title ?? '';

  const added: string[] = [];
  const parts: string[] = [];
  for (const it of todo) {
    switch (it.kind) {
      case 'add':
        for (const e of it.entries) if (e.amount != null && e.amount > 0) added.push(`${e.title} ${money(e.amount)}`);
        break;
      case 'debt':
        if (it.amount != null)
          parts.push(tr(it.debtType === 'lent' ? 'common.voiceLent' : 'common.voiceBorrowed', { name: it.person.trim(), amount: money(it.amount) }));
        break;
      case 'debt-settle':
        parts.push(
          it.amount != null && it.amount > 0
            ? tr('common.voiceSettledPart', { name: it.person.trim(), amount: money(it.amount) })
            : tr('common.voiceSettled', { name: it.person.trim() })
        );
        break;
      case 'delete':
        parts.push(tr('common.voiceDeleted', { title: txTitle(it.targetTxId) || it.description }));
        break;
      case 'edit':
        parts.push(tr('common.voiceEdited', { title: txTitle(it.targetTxId) || it.description }));
        break;
      case 'cat-create':
        if (it.existingId == null) parts.push(cmdText('created', lang, { name: it.name }));
        break;
      case 'cat-rename': {
        const c = data.categories.find((x) => x.id === it.categoryId);
        parts.push(cmdText('renamed', lang, { from: c ? displayName(c, lang) : it.from, to: it.to }));
        break;
      }
      case 'cat-delete': {
        const c = data.categories.find((x) => x.id === it.categoryId);
        if (it.builtIn) parts.push(cmdText('hidden', lang, { name: c ? displayName(c, lang) : it.name }));
        break;
      }
      case 'move': {
        const c = data.categories.find((x) => x.id === it.toCategoryId);
        parts.push(cmdText('moved', lang, { n: it.txIds.length, to: c ? categoryLabel(c, data.categories, lang) : it.newCategory?.name ?? it.toName }));
        break;
      }
      default:
        break;
    }
  }

  if (added.length) {
    const shown = added.slice(0, MAX_LISTED).join(sep) + (added.length > MAX_LISTED ? tr('common.andMore', { n: added.length - MAX_LISTED }) : '');
    parts.unshift(added.length === 1 ? tr('common.voiceAddedOne', { list: shown }) : tr('common.voiceAddedN', { n: added.length, list: shown }));
  }
  return parts.join(lang === 'ur' ? '۔ ' : '. ') || tr('common.saved');
}
