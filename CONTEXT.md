# CONTEXT — Bonuri-de-ordine-cu-estimare-de-a-teptare vocabulary

<!-- graffino-agentic:begin v1 -->
> The approved terms for this project. Use each term exactly as defined, in the part
> of speech given. Never swap in a synonym; never use a word on an _Avoid_ line.
<!-- graffino-agentic:end -->

Terms come from `docs/brief.md`. Replace and extend them with the words the person at the
counter uses in the interview (Q-001). Code uses the English term; the interface uses the
Romanian one.

**Ticket** (noun) — a numbered place in the queue for one service, with a public code (RO: bon de ordine, bon).
_Avoid_: token, number

**Counter** (noun) — a desk where an operator serves tickets for a set of services (RO: ghișeu).
_Avoid_: desk, window, station

**Service** (noun) — what a client comes for, with its own queue and duration (RO: serviciu).
_Avoid_: request type, category

**Kiosk** (noun) — the tablet at the entrance where a client takes a ticket (RO: chioșc).
_Avoid_: terminal

**Display** (noun) — the screen in the waiting room that shows called and next tickets (RO: afișaj).
_Avoid_: board, monitor

**Appointment** (noun) — a ticket booked for a time window; it goes first if it arrives inside the window (RO: programare).
_Avoid_: reservation, booking

**Priority category** (noun) — a configured group served before normal tickets, such as elderly people (RO: categorie prioritară).
_Avoid_: VIP

**Urgency** (noun) — a ticket marked urgent by staff (RO: urgență).

**Interleaving** (noun) — the rule that mixes priority and normal tickets so normal ones never wait forever (RO: intercalare).
_Avoid_: merging, sorting

**Lane** (noun) — where a waiting ticket stands in the call order: urgent, appointment, category or normal (D-026). A code term; the interface never shows it.

**Call order** (noun) — the order in which a service's waiting tickets will be called (D-026); the call, the position, the estimate and the display all read it.

**Call** (verb) — to bring the next ticket to a counter (RO: a chema). **Recall** (verb) — to call the same ticket again (RO: a re-chema).

**Absent** (adjective) — a ticket called twice without its client showing up; it loses its turn and can be reactivated within a window (RO: absent).
_Avoid_: no-show, skipped

**Transfer** (verb) — to send a ticket to another service or counter (RO: a transfera).

**Service time** (noun) — the real time from start (the client is at the counter) to finish, measured (RO: durată de servire). D-015.

**Start** (verb) — to mark that the called client is at the counter (RO: a începe). **Finish** (verb) — to mark the ticket served (RO: a termina).

**Wait time** (noun) — the time from taking the ticket to being called (RO: timp de așteptare).

**Estimate** (noun) — the predicted wait, shown as an interval such as 8–15 min (RO: estimare, interval estimat).
_Avoid_: ETA

**Ticket status names** (interface labels, DS-003, DS-005): WAITING → În așteptare, CALLED → Chemat,
SERVING → În servire, DONE → Servit, ABSENT → Absent, CANCELLED → Anulat.
The number of calls reads "chemat o dată", "chemat de 2 ori".

**Ticket page** (noun) — the public page of one ticket on the client's phone, at `/bon/<token>` (RO: pagina bonului). DS-005.

**Display labels** (interface, DS-006): Bonuri chemate (the heading), Urmează (the next codes per
service), Acum (the newest call), Liber (a counter with no ticket), Pornește sunetul (turns the chime on, D-030).

**Estimate labels** (interface, DS-005, D-021): Timp estimat de așteptare: 8–15 min; circa 4 min when
both ends are the same; sub un minut at 0; Nu putem estima timpul acum when no open counter serves the service.

**Home page labels** (interface, DS-013, D-033): Vino când îți vine rândul (the heading), Ia un bon, Fă o
programare, Intră în cont, Cine așteaptă acum (6 persoane așteaptă, Nu așteaptă nimeni).

**Kiosk labels** (interface, DS-007): Alege serviciul (the heading), Bonul tău (the taken ticket),
Gata (back to the services). The kiosk and the phone page speak to the client with "tu".

**Appointment labels** (interface, DS-011, DS-007, D-031): Programări (the staff screen), Adaugă programarea,
A venit / Nu a venit încă; Am programare (the client's button), Codul programării (6 characters, shown
as 3F7 A9C), Ia bonul. A late client reads "Ai venit după ora programării, așa că intri la rând cu ceilalți."

**Online booking labels** (interface, DS-014, DS-015, D-031, D-032): Creează cont, Programările mele (the client's
screen), Fă o programare, Dimineața / După-amiaza, Fă programarea, Anulează programarea / Păstrează programarea.

**Report labels** (interface, DS-012, D-029): Rapoarte (the screen), Arată raportul, Bonuri luate, Ora de vârf
(marked Vârf in the table), Așteptare medie, Servire medie, Absenți (called, did not come), Nechemați (still
waiting when their day ended).

**Admin screen labels** (interface, DS-004): Administrare (the screen), Servicii and Ghișee
(its tabs); a service is Activ / Inactiv, a counter is Deschis / Închis; Pauze (a counter's breaks,
D-020), with Ziua, De la, Până la, Adaugă pauza, and Șterge pauza to confirm a delete.

**Priority labels** (interface, DS-009, DS-010, D-026): Bon prioritar (the console panel), Codul bonului,
Prioritate with Fără prioritate, Urgență and the categories; after a save "A012 este acum: Urgență.".
Categorii (the admin tab); a category is Activă / Inactivă.

**Notification labels** (interface, DS-005, D-027): Anunță-mă pe telefon (the button), Se pornesc
notificările…; Rândul tău se apropie and E rândul tău (the two notifications).

**Role names** (interface labels, D-032): CLIENT → Client, OPERATOR → Operator ghișeu,
SUPERVISOR → Supervizor, ADMIN → Administrator.
