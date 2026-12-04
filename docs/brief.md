# Brief · P50 · Bonuri de ordine cu estimare de așteptare pentru o instituție

> Transcribed from the course catalog (Catalog de proiecte · Web Avansat · Anul 3, Runda 2).
> Categoria D · Comunități & real-time · Dificultate ★★★ · Efort estimat ~32h · Runda 2 · 1 student.
> Allocation: Runda 2, P50 (pagina de alegere). The agent uses this file at `/plan`.

## Pe scurt
Sistem de gestionare a cozii pentru o instituție sau un cabinet real (secretariat,
policlinică, primărie, service, bancă mică): bonuri de ordine luate de la un chioșc sau de
pe telefon, mai multe ghișee și servicii, priorități, afișaj live, estimarea timpului de
așteptare din istoric și notificare când se apropie rândul.

## Input uman obligatoriu
O instituție reală cu coadă (secretariatul facultății în perioada de înscrieri, un cabinet,
un ghișeu al primăriei, un service). Interviu cu persoana de la ghișeu și cu 5 oameni din
coadă: ce servicii există, cât durează fiecare, ce priorități ar trebui să existe
(programări, persoane în vârstă, urgențe), ce îi enervează. **Observație de teren:** măsori
pe 2 ore reale durata serviciilor și lungimea cozii (fișă cu timpi). INTERVIEW.md + FIELD.md.

## Context real
La ghișeu e o coadă fizică, cineva „doar întreabă ceva”, cineva are programare și nimeni nu
știe dacă să plece la o cafea. Timpul de așteptare e un mister și pentru cei de la ghișeu.

## Cerințe funcționale (must)
- Servicii cu durată estimată inițială, ghișee cu serviciile pe care le pot servi, program
  de lucru și pauze.
- **Bonuri:** de la un chioșc (tabletă la intrare, cu printare opțională) sau de pe telefon
  (QR / link), cu serviciul ales; bonul are un cod public.
- **Afișaj live** (ecran în sală): bonurile chemate per ghișeu, următoarele, sunet / anunț;
  pagina de telefon pentru fiecare bon cu poziția și timpul estimat.
- Consola de ghișeu: cheamă următorul, re-cheamă, marchează absent, transferă la alt
  serviciu / ghișeu, notează durata reală.
- **Priorități:** programări (sosite în fereastra lor intră înainte), categorii prioritare
  (configurabile), urgențe marcate de personal; regula de intercalare care nu blochează
  coada normală.
- Absenți: bonul nechemat de 2 ori pierde rândul, dar poate fi reactivat într-un interval
  (regulă configurabilă).
- Notificări pe telefon: „mai sunt 3 în fața ta”, „e rândul tău”; Web Push sau SMS mock.
- Rapoarte: timp mediu de așteptare și de servire per serviciu / ghișeu / oră, vârfuri,
  abandon; roluri: client, operator ghișeu, supervizor, admin.

## Cerințe tehnice specifice
- Afișajul și paginile de bon se actualizează prin SSE / WebSocket; „cheamă următorul” de
  la două ghișee simultan nu cheamă același bon (test).
- Estimarea timpului e calculată din **duratele reale măsurate** (medii glisante per
  serviciu și per ghișeu, pe oră din zi), nu din constante; testată pe datele din FIELD.md.
- Starea cozii e persistată; un restart al serverului nu pierde bonurile și ordinea (test).
- Chioșcul și afișajul sunt pagini kiosk (full screen, fără navigare, revin singure după
  reconectare).

## Twist: intercalarea corectă și estimarea sinceră
Regula de intercalare trebuie să garanteze că un bon normal nu așteaptă la infinit când vin
mereu prioritari (ex. maxim un prioritar la fiecare 2 normali, sau prioritate crescătoare cu
timpul de așteptare), iar programările sosite târziu își pierd prioritatea după o toleranță.
Estimarea timpului ține cont de câte ghișee servesc serviciul tău acum, de pauzele
programate și de câți sunt în fața ta cu servicii diferite; când incertitudinea e mare,
aplicația spune un **interval** (8–15 min), nu un număr fals de precis. Validezi estimările
față de timpii reali măsurați pe teren și raportezi eroarea.

## Variabilele tale
- Instituția reală, serviciile și ghișeele ei.
- Regula de intercalare și categoriile prioritare.
- Datele de teren folosite pentru calibrarea estimărilor.

## Definition of Done
- Sistemul a rulat la instituția reală (sau într-o simulare cu minim 15 colegi și timpii
  reali) pe live, cu afișaj și bonuri de pe telefon.
- Regula de intercalare are minim 5 teste, inclusiv „prioritarii nu blochează coada”.
- Două ghișee nu pot chema același bon (test); restart-ul nu pierde coada (test).
- Estimările sunt comparate cu timpii măsurați pe teren și eroarea e documentată.
- Persoana de la ghișeu a folosit consola; feedback-ul e în INTERVIEW.md.

## La susținere te întrebăm
- Coada are 6 normali și vin 4 prioritari la rând: în ce ordine sunt chemați, după regula ta?
- Cum calculezi „8–15 minute” pentru bonul 47 la serviciul B cu 2 ghișee, dintre care unul
  în pauză peste 5 minute?
- Ce se întâmplă cu bonul chemat de 2 ori fără răspuns dacă omul apare după 10 minute?

## Cerințe comune (catalog, secțiunea 2, și Lab 2)
API documentat (API.md sau OpenAPI) înregistrat ca C- în CONTRACTS.md · bază relațională cu
migrări și seed real, minim 6 tabele · Docker Compose local · minim 2 roluri, parole hash-uite,
rute protejate pe server · validare pe server, protecție SQL injection și XSS · minim 10 teste
(minim 4 pe twist), CI pe GitHub Actions cu teste și ledger-lint · deploy live HTTPS pe un
serviciu de hosting din prima săptămână, fără tuneluri · repo public, minim 25 de commit-uri
pe minim 8 zile · README, SUBMISSION.md, AI_LOG.md (minim 10 intrări), minim 8 decizii D- ·
responsive și accesibil · secrete doar în `.env`.

## Calendar (Lab 2)
- Rezervare P2: 6 dec 2026 · Checkpoint: **duminică 13 dec, 23:59** · Livrare finală:
  **duminică 10 ian 2027, 23:59** · Raport AI 12 ian, RESPONSE.md 13 ian · Susțineri 14 și 21 ian.
- Interviul până pe 10 dec; demo pe live cu clientul până pe 20 dec.
