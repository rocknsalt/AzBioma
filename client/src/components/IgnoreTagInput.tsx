import { useState, useEffect, useCallback } from 'react';
import { Tag, Check, Loader2 } from 'lucide-react';
import { settingsApi } from '../services/api';
import toast from 'react-hot-toast';

/**
 * Compact "ignore tag" control shown on both assessment pages. Resource groups
 * carrying this tag are excluded from Az and KQL scans (applied server-side).
 * Accepts "name" or "name=value"; stored in the shared app settings.
 */
export default function IgnoreTagInput() {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    settingsApi.get()
      .then(s => {
        const current = s.ignoreTagName
          ? (s.ignoreTagValue ? `${s.ignoreTagName}=${s.ignoreTagValue}` : s.ignoreTagName)
          : '';
        setValue(current);
        setSaved(current);
      })
      .catch(() => {});
  }, []);

  const save = useCallback(async () => {
    setIsSaving(true);
    try {
      const trimmed = value.trim();
      const eq = trimmed.indexOf('=');
      const ignoreTagName = eq === -1 ? trimmed : trimmed.slice(0, eq).trim();
      const ignoreTagValue = eq === -1 ? '' : trimmed.slice(eq + 1).trim();

      const current = await settingsApi.get();
      await settingsApi.save({ ...current, ignoreTagName, ignoreTagValue });
      setSaved(trimmed);
      toast.success(trimmed ? `Ignoring resource groups tagged ${trimmed}` : 'Ignore tag cleared');
    } catch (err: any) {
      toast.error('Failed to save ignore tag: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  }, [value]);

  const isDirty = value.trim() !== saved;

  return (
    <div className="flex items-center gap-1.5" title="Resource groups carrying this tag are excluded from scans. Format: name or name=value">
      <Tag size={13} className="text-gray-400 flex-shrink-0" />
      <input
        className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs w-44 focus:outline-none focus:border-az-400"
        type="text"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && isDirty) save(); }}
        placeholder="Ignore tag (name=value)"
      />
      {isDirty && (
        <button onClick={save} disabled={isSaving} className="w-7 h-7 rounded-lg flex items-center justify-center bg-az-100 text-az-700 hover:bg-az-200">
          {isSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
        </button>
      )}
    </div>
  );
}
