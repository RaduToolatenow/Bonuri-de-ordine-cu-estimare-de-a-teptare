# Open questions — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which real institution is the client, and who is interviewed?
- Q-002 · Which services does the institution offer, and how long does each take?
- Q-003 · Which priority categories exist, and what is the interleaving rule? · _answered_
- Q-004 · How late can a ticket with an appointment arrive and keep its priority? · _answered_
- Q-005 · What is the absent rule?
- Q-006 · How is the client notified on the phone? · _answered_
- Q-007 · Do clients need an account? · _answered_
- Q-008 · What error does the wait estimate have against the field times?
- Q-009 · How does a transfer to a specific counter work?
- Q-010 · Does the public stream need a connection limit per IP? · _answered_

---

## Q-001 · Which real institution is the client, and who is interviewed?
- **Status:** open
- **Blocks:** INTERVIEW.md, FIELD.md, the seed data and every personal variable (the human-input gate).
- **Who answers:** the student, after choosing the institution (a faculty secretariat, a clinic, a town hall counter, a service)
- **Needed by:** the interview by 2026-12-10, the checkpoint on 2026-12-13
- **Known (2026-12-07):** the user chose the kind: a private clinic or a hospital front desk; the exact place and person are not known yet. Interview guide: docs/interview-guide.md.

## Q-002 · Which services does the institution offer, and how long does each take?
- **Status:** open
- **Blocks:** the services seed and the initial estimated durations, before measured durations exist.
- **Who answers:** the person at the counter (interview) and the 2-hour field observation

## Q-003 · Which priority categories exist, and what is the interleaving rule?
- **Status:** answered 2026-12-23
- **Blocks:** the call order (`nextTicket`) and its tests, the core of the twist.
- **Who answers:** the person at the counter; the student then picks a rule that never starves normal tickets (for example one priority after every 2 normal tickets, or priority growing with waiting time)
- **User answers (2026-12-23):** after the front desk interview (INTERVIEW.md, Priorități și programări): urgent tickets go first, outside the quota; then on-time appointments, then priority categories, at most 1 after every 2 normal calls (an admin setting); the quota is counted per service. The admin manages the category list; staff mark a ticket's category or urgency at the console.
- **Recorded as:** D-026

## Q-004 · How late can a ticket with an appointment arrive and keep its priority?
- **Status:** answered 2026-12-23
- **Blocks:** the appointment tolerance and the job that drops late appointments to the normal queue.
- **Who answers:** the person at the counter
- **User answers (2026-12-23):** 15 minutes after the window starts (an admin setting); a later ticket is a normal ticket. An appointment taken before its window waits as a normal ticket and becomes priority when its window starts.
- **Recorded as:** D-026

## Q-005 · What is the absent rule?
- **Status:** open
- **Blocks:** the absent flow: the sheet suggests a ticket called twice without answer loses its turn but can be reactivated within an interval.
- **Who answers:** the person at the counter
- **Known (2026-12-04):** the sheet proposes 2 calls and a configurable reactivation window; the window length is unknown.
- **Known (2026-12-08):** the user chose: absent is allowed after N calls, N an admin setting with default 2 (the sheet's value), recorded in D-015. The reactivation window is still unknown.

## Q-006 · How is the client notified on the phone?
- **Status:** answered 2026-12-23
- **Blocks:** the "3 ahead of you" and "your turn" notifications.
- **Who answers:** the student (Web Push or an SMS mock, both allowed by the sheet)
- **User answers (2026-12-23):** after the front desk interview (INTERVIEW.md, Notificări și echipament): Web Push, opted into with a button on the ticket page; "turn is near" once at 3 people ahead in the call order (an admin setting), and "your turn" on each call and recall. No SMS mock.
- **Recorded as:** D-027

## Q-007 · Do clients need an account?
- **Status:** answered 2026-12-04
- **Blocks:** the ticket flow and the roles list.
- **Who answers:** the student
- **User answers (2026-12-04):** a client may have an account, to leave reviews; a ticket never needs one.
- **Recorded as:** D-005

## Q-008 · What error does the wait estimate have against the field times?
- **Status:** open
- **Blocks:** the Definition of Done row that compares estimates with measured times.
- **Who answers:** the student, from FIELD.md once the observation is done

## Q-009 · How does a transfer to a specific counter work?
- **Status:** open
- **Blocks:** transfer to a counter (R-05); transfer to another service is built (D-016).
- **Who answers:** the person at the counter (interview): does a ticket sent to a counter wait only for that counter, and before or after its other tickets?

## Q-010 · Does the public stream need a connection limit per IP?
- **Status:** answered 2026-12-10
- **Blocks:** a limit on `GET /api/stream` (D-017); the stream carries no data, but one IP could hold many connections open, and D-012 limits only taking tickets.
- **Who answers:** the student, after seeing the stream on live (one display, a few consoles, the clients' phones)
- **User answers (2026-12-10):** yes, after the live audit: at most 200 open streams per IP and 2000 in total, as constants in code.
- **Recorded as:** D-024
