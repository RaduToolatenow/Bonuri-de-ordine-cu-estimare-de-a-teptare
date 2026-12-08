/** An error, always with its icon and text (DESIGN.md: color never carries meaning alone). */
export function ErrorMessage({ text }: { text: string }) {
  return (
    <p className="form-error" role="alert">
      <span aria-hidden="true">⚠</span> {text}
    </p>
  );
}

/** Information that is not an error, such as "nobody is waiting" (DS-003). */
export function Notice({ text }: { text: string }) {
  return (
    <p className="notice" role="status">
      <span aria-hidden="true">ℹ</span> {text}
    </p>
  );
}
