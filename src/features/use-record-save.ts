import { useRef, useState } from 'react';

export function useRecordSave() {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const submit = async (save: () => Promise<boolean>) => {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setSaving(true);
    setSaveError('');
    try {
      if (!(await save())) {
        setSaveError('保存失败，请重试');
      }
    } catch {
      setSaveError('保存失败，请重试');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  return { submit, saving, saveError };
}
