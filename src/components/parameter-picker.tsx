import { useEffect, useState } from "react";
import { listParameters } from "@/api";
import { Input } from "@/components/ui/input";
import type { ParameterSummary } from "@/types";

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  placeholder?: string;
  /** Only offer encrypted parameters, for fields that hold a secret. */
  secretsOnly?: boolean;
};

/**
 * A key field backed by the parameter store. It stays a free text input —
 * a key can legitimately be one you have not created yet — but suggests what
 * is actually there, so a typo does not become a build failure minutes later.
 */
export function ParameterPicker({
  id,
  value,
  onChange,
  onBlur,
  invalid,
  placeholder,
  secretsOnly,
}: Props) {
  const [parameters, setParameters] = useState<ParameterSummary[]>([]);
  const listId = `${id ?? "parameter"}-options`;

  useEffect(() => {
    let cancelled = false;
    listParameters()
      .then((found) => {
        if (!cancelled) setParameters(found);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const options = secretsOnly
    ? parameters.filter((parameter) => parameter.type === "secure_string")
    : parameters;

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={value}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="font-mono"
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      <datalist id={listId}>
        {options.map((parameter) => (
          <option key={parameter.key} value={parameter.key} />
        ))}
      </datalist>
    </>
  );
}
