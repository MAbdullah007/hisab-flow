// Builds the "saved" toast after a voice save, in the user's language, from the plan's intents.
// (applyVoicePlan's own `summary` is Roman Urdu only, so the UI does not show it.)

import type { AppData } from '@/lib/app-data';
import { formatMoney } from '@/lib/format';
import { translate, type Lang } from '@/lib/i18n';
import type { VoiceIntent } from '@/lib/voice/types';

const MAX_LISTED = 3;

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
