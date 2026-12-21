'use client';
import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';

export function StorageStatus() {
  const lang = useLang();
  const [info,setInfo] = useState('');
  useEffect(() => {
    const manager = navigator.storage;
    if (!manager?.estimate) return;
    void Promise.all([manager.estimate(),manager.persisted?.()]).then(([{usage},kept]) => {
      const mb = ((usage ?? 0)/1048576).toFixed(1);
      const note = lang === 'ur' ? 'یہ آن لائن بیک اپ نہیں ہے۔ فائل الگ محفوظ کریں۔'
        : lang === 'en' ? 'This is not a cloud backup. Save a copy elsewhere.'
        : 'Yeh cloud backup nahi hai. File alag save karein.';
      const label = lang === 'ur' ? (kept ? 'مستقل اسٹوریج' : 'براؤزر ڈیٹا ہٹا سکتا ہے')
        : lang === 'en' ? (kept ? 'Persistent storage' : 'Browser may remove local data')
        : (kept ? 'Storage mehfooz hai' : 'Browser data hata sakta hai');
      setInfo(mb + ' MB · ' + label + '. ' + note);
    }).catch(()=>{});
  },[lang]);
  return info ? <p className="mb-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">{info}</p> : null;
}
