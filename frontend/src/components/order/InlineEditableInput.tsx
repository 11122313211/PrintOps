import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

interface InlineEditableInputProps {
  value: string;
  placeholder?: string;
  ariaLabel: string;
  fieldPath: string;
  fieldKey: string;
  itemId?: string;
  disabled?: boolean;
  onCommit: (nextValue: string) => void;
  className?: string;
}

/**
 * Controlled inline input that retains local typing and native DOM focus
 * across server state updates, committing on blur or Enter.
 */
export function InlineEditableInput({
  value,
  placeholder,
  ariaLabel,
  fieldPath,
  fieldKey,
  itemId,
  disabled,
  onCommit,
  className,
}: InlineEditableInputProps) {
  const [local, setLocal] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setLocal(value);
    }
  }, [value, focused]);

  const commit = () => {
    const trimmed = local.trim();
    if (trimmed === value.trim()) return;
    onCommit(trimmed);
  };

  return (
    <input
      type="text"
      value={local}
      placeholder={placeholder}
      aria-label={ariaLabel}
      data-field-path={fieldPath}
      data-field-key={fieldKey}
      data-item-id={itemId}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") {
          setLocal(value);
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "field-input w-full rounded-xs border border-border-2 bg-card px-2 py-1 text-xs text-ink-1 transition-colors placeholder:text-ink-3 focus:border-accent",
        !local.trim() && "empty",
        className,
      )}
    />
  );
}
