import { useRef, useEffect } from 'react';

/**
 * Checkbox that can also render the "indeterminate" dash — used for group
 * headers where only some children are selected. `indeterminate` is a DOM
 * property with no HTML attribute, so it has to be set imperatively.
 */
export default function TriStateCheckbox({
  checked,
  indeterminate = false,
  onChange,
  className = 'w-4 h-4 rounded accent-az-600 cursor-pointer flex-shrink-0',
  title,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  title?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      title={title}
      onChange={e => onChange(e.target.checked)}
      // Group headers double as expand/collapse targets — don't trigger those.
      onClick={e => e.stopPropagation()}
      className={className}
    />
  );
}
