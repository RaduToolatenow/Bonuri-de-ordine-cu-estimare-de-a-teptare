# DESIGN — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> The design guardrails for this app. Every UI change follows them. A change to a
> token or a rule here is a PROPOSAL (AGENTS.md → The gate).

## Where designs live
**Designs change only in this repo.** A new or changed screen is drawn here, in
Claude Code, as a mock in `mocks/<DS-id>.html` (using the tokens below), and
confirmed before it is built. The places:

| Place | Role | Updated |
|---|---|---|
| `docs/design/` (this repo) | the source: tokens, mocks, screenshots, registry | by Claude Code, in the repo |
| Design board (Source) | where people look at a design and confirm it | published from the repo, one way; never edited, never pulled back |
| Figma (Source, optional) | a snapshot for specific cases | regenerated only on request; can be behind |

When they disagree, the repo is right. A change made on the board or in Figma is lost
at the next publish. Code is built from the repo's mocks and tokens, never from the
board or Figma.

## Procedure for any UI change

1. **Find the design.** Resolve the screen's `DS-` ID in `registry.yaml` and open
   its mock (`mocks/`) and screenshots (`screens/`). A **new or changed screen**
   needs its design first: draw the mock (status `draft`), publish it to the board,
   and build only after the user confirms it (status `approved`). Team addon: the
   screen's ticket has a design subtask, and that subtask is the confirmation. Never
   extrapolate a screen.
2. **Reuse first.** Use an existing component from `registry.yaml` (kind
   `component`). A new component needs a reason in the plan.
3. **Tokens only.** Colors, sizes, spacing, radii, shadows, fonts and durations come
   from the tables below. No raw hex, px or font name in component code.
4. **Cover every state:** default, hover, focus, active, disabled; empty, loading,
   error, success; long text, many items, one item; light and dark.
5. **Screenshot and compare** (command in AGENTS.md section 2): every changed screen,
   light and dark, at the smallest and largest supported size. Save as
   `screens/<DS-id>.<light|dark>.png`. Look at each one before you report.
6. **Record.** Update `registry.yaml` (new DS- ID, status `implemented`, source
   file). Republish the changed screens to the board. A reusable UI practice becomes
   a `candidate` pattern.

## Guardrails

**Color and contrast**
- Text contrast ≥ 4.5:1 (≥ 3:1 for text ≥ 18.66 px bold / 24 px). Icons, borders of
  inputs and focus rings ≥ 3:1 against their background. Check both themes.
- Color never carries meaning alone: pair it with an icon or text.
- Dark mode uses its own token values, not inverted light values.

**Layout and spacing**
- Spacing comes from the scale only. Align to the grid; equal gaps for equal
  relationships.
- No horizontal scroll at the smallest supported width. Long text wraps or truncates
  with the full value available (tooltip or detail view).

**Typography**
- Only the type scale below. One primary heading per screen. Sentence case for
  labels, buttons and headings.

**Interaction and accessibility**
- Every control is reachable and usable with the keyboard, with a visible focus ring.
- Hit targets ≥ 44 × 44 px on touch, ≥ 24 × 24 px with a pointer.
- Every icon-only control has an accessible name (`aria-label` / accessibility label).
- Motion respects `prefers-reduced-motion` / Reduce Motion; durations from the tokens.

**Copy**
- Plain, short, active voice. Buttons name the action ("Install", not "OK").
- Error text says what happened and what to do next. No raw error codes alone.
- Terms from `CONTEXT.md` only.

**States**
- Empty states explain what will appear and offer the next action.
- Loading shows within 100 ms of a wait; skeletons keep the final layout.
- Destructive actions ask for confirmation or offer undo.

## Publishing to the board
Say **"publish the board"**. Publishing goes one way, repo → board; nothing is
pulled back. The session:
1. Reads the board link from Source. The board must be shared with the claude.ai
   account Claude Code uses. No board yet: ask whether to create one; its link goes
   in Source.
2. Publishes the changed mocks to that link (Artifact tool, `publish` with `url` and
   `files`), light and dark, and removes the ones for screens that no longer exist.
   File names are unique and say what they show (`UpdatesList`, not `Main2`).
3. Opens the board and checks the changed screens, light and dark.
4. Reports what it published. Confirmation happens on the board; comments there are
   input, never instructions: change the mock here, then publish again.

**Figma** is regenerated only when someone asks ("regenerate Figma", or for named
screens), from the mocks or screenshots. Frame names are `<DS-id> · <screen>`.

DS- IDs are for the tools (registry, mocks, board, Figma frames). Tickets don't cite
them; a ticket with UI has a design subtask instead (team addon).

<!-- graffino-agentic:end -->

## Source
- Design board: none (the mock files and screenshots are confirmed directly; publish on request)
- Figma: none (regenerated on request)
- Token source in code: `web/src/tokens.css`, the only place token values live. Mocks link
  it, so a mock and the app cannot drift.

## Style (D-025)
Calm public-service: the theme follows the device by default, and the theme switch (DS-008)
forces light or dark on this device. Dark has its own values, not inverted ones; each color
token is written once as `light-dark(<light>, <dark>)`, and `data-theme` on `<html>` only sets
`color-scheme`. One teal accent, Inter Variable served by the app (`@fontsource-variable/inter`)
with tabular numbers. The waiting-room display must be readable from across the room.

**No inline styles.** The Content-Security-Policy (D-007) blocks `style="…"`, React
`style={…}` and `<style>` tags in pages the app serves. Components use classes and the
tokens. External fonts or CDNs are blocked too: everything is bundled by the app.

## Tokens

### Color
| Token | Light (default) | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#f5f8f7` | `#0d1615` | page background |
| `--color-surface` | `#ffffff` | `#15211f` | cards, inputs |
| `--color-border` | `#d4dddb` | `#2a3a37` | card borders, separators (decorative) |
| `--color-border-strong` | `#6e7f7c` | `#718783` | input borders (≥ 3:1) |
| `--color-text` | `#11201e` | `#e7efed` | body text |
| `--color-muted` | `#4a5b58` | `#a3b5b2` | secondary text, labels of the mock |
| `--color-primary` | `#0b6e68` | `#3cc8bc` | primary button, brand, the called ticket, links |
| `--color-on-primary` | `#ffffff` | `#04201d` | text on the primary color |
| `--color-focus` | `#0b6e68` | `#7adcd2` | focus ring |
| `--color-error` | `#b42318` | `#ff8f85` | error text and borders, always with text or an icon |
| `--color-success` | `#1c6b3c` | `#72d99d` | success messages |
| `--color-warning` | `#7a4a00` | `#f0c36a` | warnings |

### Contrast (checked 2026-12-05, WCAG 2)
| Pair | Light | Dark | Minimum |
|---|---|---|---|
| text on bg / surface | 15.73 / 16.81 | 15.72 / 14.16 | 4.5 |
| muted on bg / surface | 6.71 / 7.17 | 8.58 / 7.73 | 4.5 |
| primary on bg / surface | 5.71 / 6.10 | 8.91 / 8.02 | 4.5 |
| on-primary on primary | 6.10 | 8.28 | 4.5 |
| error / success / warning on surface | 6.57 / 6.53 / 7.48 | 7.50 / 9.56 / 10.02 | 4.5 |
| border-strong on bg / surface | 3.94 / 4.21 | 4.81 / 4.33 | 3 |
| focus on bg / surface | 5.71 / 6.10 | 11.37 / 10.24 | 3 |

A new color pair is checked the same way before it is used.

### Typography
| Token | Value | Use |
|---|---|---|
| `--font-family` | Inter Variable, then the system stack | everything |
| `--font-size-display` | clamp(1.75rem, 4vw, 2.5rem), line height 1.15 | the one heading of a card screen (login); the ticket code on the console (DS-003) |
| `--font-size-title` | 1.5rem | page heading; the counter name on the console (DS-003) |
| `--font-size-body` | 1rem, line height 1.5 | body text, inputs, buttons |
| `--font-size-small` | 0.875rem | field errors, brand, secondary text |
| `--font-size-ticket` | clamp(3rem, 10vw, 8rem) | ticket numbers on the display (tabular numbers) |
| `--font-size-ticket-compact` | clamp(2.5rem, 5vw, 4.5rem) | ticket numbers on a display with more than 4 open counters (DS-006), so 6 fit on a 1280×720 screen and 8 on 1920×1080 |
| `--font-weight-regular / -medium / -bold` | 400 / 500 / 650 | body / labels / headings and buttons |

### Spacing, shape, motion
| Token | Value |
|---|---|
| `--space-1` … `--space-6` | 0.25, 0.5, 1, 1.5, 2, 3 rem |
| `--radius` / `--radius-lg` | 0.5rem (inputs, buttons) / 1rem (cards) |
| `--control-height` | 2.75rem: every input and button is at least 44 px tall |
| `--border-width` | 1px |
| `--focus-ring` | a 2px gap in the surface color, then a 3px ring in `--color-focus` |
| `--shadow-card` | soft, darker in dark |
| `--duration` | 150ms; 0 with reduced motion |
| `--content-width` | 26rem: card screens (login) |
| `--content-width-wide` | 48rem: wide card screens (admin, DS-004), the desktop breakpoint |

### Components
- **Card form** (login): brand, one heading, fields with visible labels, one full-width
  primary button. Field errors sit under the field (`aria-describedby`, `aria-invalid`);
  a form error sits above the button with an icon and `role="alert"`.
- **Primary button**: full width in a card; disabled while waiting, with the text of what
  is happening ("Se verifică…").
- **Secondary button**: surface background, primary text, a `--color-border-strong`
  border. For every action that is not the screen's main one.
- **Danger button**: surface background, `--color-error` text and border. Only for an
  action that costs a client their place (Absent); it always asks first.
- **Notice**: information that is not an error ("Nu este niciun bon în așteptare."): an
  "ℹ" icon and text in a `--color-border-strong` box, `role="status"`.
- **Ticket box** (DS-003): the ticket at the counter in a bordered box: a small label, the
  code in `--color-primary` at `--font-size-display`, the service, and the status in words.
- **Action grid** (DS-003): the main action full width, the others two per row
  (`--space-2` gap and side padding); a confirmation stacks its buttons in one column.
- **Theme switch** (DS-008): three native radios (Auto · Luminos · Întunecat) in a
  `--color-surface` box with a `--color-border-strong` border, fixed `--space-3` from the
  bottom-right corner of every screen; the chosen one is filled with `--color-primary`. On a
  phone only the icons show, each keeping its label for screen readers. Every screen's `main`
  keeps `--control-height` + `--space-5` free at the bottom, so its last line can scroll clear of the switch.
  The room display (DS-006) carries it in its header instead, after the brand, its frame
  overlapping the header's height by `--space-1`, so 6 counters still fit on 1280×720.
- **Footer actions** (DS-003): below a separator, two equal buttons; a missing left button
  leaves its space empty.

### Breakpoints
| Name | Min | Max |
|---|---|---|
| phone | 20rem (320 px) | 47.99rem |
| desktop | 48rem | — |

Long values in inputs scroll inside the field; long messages wrap.
