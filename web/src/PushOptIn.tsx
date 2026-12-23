import { PushConfig } from './api';
import { ErrorMessage, Hint, Notice } from './Message';
import { PUSH_TEXT, pushNoteText, pushOnText } from './ticket-text';
import { usePushOptIn } from './usePushOptIn';

/** DS-005, D-027: the button that turns on phone notifications for this ticket, and its states. */
export function PushOptIn({ token }: { token: string }) {
  const { view, start } = usePushOptIn(token);
  if (view.kind === 'loading') return null;

  const button = (config: PushConfig | null, busy: boolean) => (
    <>
      <button className="button button-secondary" type="button" disabled={busy} onClick={() => void start()}>
        {busy ? PUSH_TEXT.starting : PUSH_TEXT.button}
      </button>
      {config && <p className="push-note">{pushNoteText(config.ahead)}</p>}
    </>
  );

  return (
    <div className="push">
      {view.kind === 'unsupported' && <Hint text={PUSH_TEXT.unsupported} />}
      {view.kind === 'iphone' && <Hint text={PUSH_TEXT.iphone} />}
      {view.kind === 'denied' && <Notice text={PUSH_TEXT.denied} />}
      {view.kind === 'on' && <Notice icon="✓" text={pushOnText(view.config.ahead)} />}
      {view.kind === 'off' && button(view.config, false)}
      {view.kind === 'starting' && button(view.config, true)}
      {view.kind === 'failed' && (
        <>
          <ErrorMessage text={view.message} />
          {button(view.config, false)}
        </>
      )}
    </div>
  );
}
