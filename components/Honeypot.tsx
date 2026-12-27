import type { ChangeEvent } from "react";

export default function Honeypot({
  name = "website",
  value,
  onChange,
}: {
  name?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="honeypot" aria-hidden="true">
      <label>
        Leave this field empty
        <input
          name={name}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...(value === undefined ? {} : { value, onChange })}
        />
      </label>
    </div>
  );
}
