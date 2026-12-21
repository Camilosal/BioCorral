"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui";
import {
  caretForDigits,
  collapseDeletion,
  digitsBeforeCaret,
  formatNumber,
  toCanonical,
  type Kind,
} from "./calculator-model";

/**
 * Campo numérico con separadores de miles en formato colombiano: la persona ve 1.200.000
 * mientras escribe y el estado guarda la forma canónica ("1200000").
 */
export function NumericField({
  label,
  help,
  suffix,
  kind,
  value,
  onValueChange,
}: {
  label: string;
  help: string;
  suffix: string;
  kind: Kind;
  value: string;
  onValueChange: (canonical: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const caretDigits = useRef<number | null>(null);
  const shown = formatNumber(value, kind);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (caretDigits.current === null) return;
    const input = boxRef.current?.querySelector("input");
    if (input && document.activeElement === input) {
      const position = caretForDigits(shown, caretDigits.current);
      input.setSelectionRange(position, position);
    }
    caretDigits.current = null;
  }, [shown, focused]);

  return (
    <div ref={boxRef}>
      <Input
        label={label}
        help={help}
        suffix={suffix}
        type="text"
        inputMode={kind === "cop" ? "numeric" : "decimal"}
        autoComplete="off"
        value={shown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const target = event.target;
          const caret = target.selectionStart ?? target.value.length;
          caretDigits.current = digitsBeforeCaret(target.value, caret);
          onValueChange(toCanonical(collapseDeletion(shown, target.value, caret), kind));
        }}
        className="[&_input]:tabular-nums [&_input]:font-semibold"
        touchSize="field"
      />
    </div>
  );
}
