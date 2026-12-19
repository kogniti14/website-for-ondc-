import React, { useState, useEffect } from 'react';

interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | string | null | undefined;
  onValueChange: (val: number) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  /** Shows empty input with placeholder when value is 0 (ideal for optional amounts/discounts) */
  emptyWhenZero?: boolean;
}

/**
 * Controlled numeric input that preserves an empty edit buffer while typing,
 * fixes the React "0 cannot be backspaced/deleted" bug, strips accidental leading
 * zeros (e.g. "050" -> "50"), and opens a numeric keypad on mobile devices.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onValueChange,
  allowDecimal = true,
  allowNegative = false,
  emptyWhenZero = false,
  min,
  max,
  placeholder,
  onFocus,
  onBlur,
  ...rest
}) => {
  const formatProp = (v: number | string | null | undefined): string => {
    if (v === '' || v === null || v === undefined || Number.isNaN(Number(v))) return '';
    if (emptyWhenZero && Number(v) === 0) return '';
    return String(v);
  };

  const [text, setText] = useState<string>(() => formatProp(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatProp(value));
      return;
    }
    // Sync only if parent changed the numeric value externally while not cleared by user
    const numProp = Number(value);
    const numText = text === '' || text === '-' || text === '.' || text === '-.' ? 0 : Number(text);
    if (text !== '' && !Number.isNaN(numProp) && numProp !== numText) {
      setText(formatProp(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;

    // Normalize non-numeric characters cleanly
    const pattern = allowDecimal
      ? allowNegative
        ? /^-?\d*\.?\d*$/
        : /^\d*\.?\d*$/
      : allowNegative
      ? /^-?\d*$/
      : /^\d*$/;

    if (!pattern.test(raw)) return;

    // Strip accidental leading zero before another digit (e.g., "050" -> "50", "-05" -> "-5"), preserving "0."
    if (raw.length > 1 && /^(-?)0\d/.test(raw)) {
      raw = raw.replace(/^(-?)0+(?=\d)/, '$1');
    }

    setText(raw);

    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      onValueChange(0);
      return;
    }

    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      onValueChange(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    // Select single "0" on focus so typing immediately replaces it on desktop & mobile
    if (text === '0') {
      const target = e.currentTarget;
      requestAnimationFrame(() => {
        try {
          target.select();
        } catch {}
      });
    }
    if (onFocus) onFocus(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    if (text === '' || text === '-' || text === '.' || text === '-.') {
      onValueChange(0);
      setText(emptyWhenZero ? '' : '0');
    } else {
      let finalNum = Number(text);
      if (typeof max === 'number' && finalNum > max) finalNum = max;
      if (typeof min === 'number' && finalNum < min && !(emptyWhenZero && finalNum === 0)) {
        finalNum = min;
      }
      onValueChange(finalNum);
      setText(emptyWhenZero && finalNum === 0 ? '' : String(finalNum));
    }
    if (onBlur) onBlur(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      placeholder={placeholder ?? '0'}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
};
