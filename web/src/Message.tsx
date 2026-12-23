/** An error, always with its icon and text (DESIGN.md: color never carries meaning alone). */
export function ErrorMessage({ text }: { text: string }) {
  return (
    <p className="form-error" role="alert">
      <span aria-hidden="true">⚠</span> {text}
    </p>
  );
}

/** Information that is not an error, such as "nobody is waiting" (DS-003); ✓ for a success (DS-005). */
export function Notice({ text, icon = 'ℹ' }: { text: string; icon?: 'ℹ' | '✓' }) {
  return (
    <p className="notice" role="status">
      <span aria-hidden="true">{icon}</span> {text}
    </p>
  );
}

/** A hint already true when the screen opens, so not announced as a change. */
export function Hint({ text }: { text: string }) {
  return (
    <p className="notice">
      <span aria-hidden="true">ℹ</span> {text}
    </p>
  );
}
