# Registro delle modifiche

Regola (decisa da Alberto il 21/12/2026):
- ogni modifica all'app viene elencata qui, numerata;
- si lavora a blocchi di 10 modifiche: arrivati a 10, non si fanno altre modifiche
  finché Alberto non rilascia la versione (Gilda › Sviluppatore › Rilascia);
- dopo il rilascio si apre un nuovo blocco nella versione successiva.

## Versione 13 — rilasciata il 21/12/2026 alle 10:52
Gli amici l'hanno ricevuta. Per un errore, le modifiche fatte dopo il rilascio (fino alle 16:24) sono finite direttamente nella 13 già rilasciata.

## Versione 14 — rilasciata il 21/12/2026 alle 17:06 (modifiche 1–13)
Per un errore le modifiche 14, 15 e 16, fatte dopo il rilascio, sono finite direttamente nella 14 già in uso. Dal 23/12 la v14 è congelata.
1. Avviso «È arrivata la versione N · Tocca per aggiornare» quando esce una nuova versione mentre l'app è aperta (controllo all'apertura, al ritorno in primo piano e ogni 5 minuti).
2. Finestra delle novità ad altezza fissa: se le novità non ci stanno si dividono in più schede (Avanti / Indietro, puntini), senza scorrimento.
3. Tornei: «Salva partita» diventa «Fine partita»; non si chiude finché qualcuno non ha vinto i set necessari; i set già segnati restano salvati sul telefono come parziale (nel torneo compare «in corso 1–0»); niente «Solo chi ha vinto» nei tornei.
4. Tornei: i parziali si salvano nel database e li vedono tutti; può segnarli chiunque del gruppo, anche chi non gioca (tabella pp_parziali, funzione pp_parziale_salva).
5. Tornei: con «Fine partita» il risultato vale subito, senza conferma (pp_add_match con «diretta»; le versioni vecchie continuano a chiedere la conferma).
6. Podio del torneo anche con due soli giocatori (due posti, senza il terzo vuoto).
7. Tornei: solo i giocatori del torneo segnano parziali e risultati; chi non gioca lo segue da osservatore (niente tocchi, avviso «Stai guardando da osservatore»).
8. Tornei: oltre ad amministratore e creatore, anche i giocatori del torneo possono concluderlo.
9. Tornei: controlli sulle partite: ogni set completo (a 11 con 2 punti di vantaggio, ai vantaggi di 2 esatti), niente set dopo la vittoria, partita finita solo se qualcuno ha vinto i set necessari (2-0 oppure 3 set giocati).
10. Tornei: il torneo si conclude solo quando tutte le partite sono finite (tasto disattivato prima; controllo anche nel database).

11. Schermata di accesso con Face ID come quella dell'app CdI: icona, «Bentornato!» e pulsante Face ID al centro dello schermo, «Usa la password» fissato in basso.
12. Set a 21 punti (2 di scarto se si arriva 20-20) per partite e tornei. Prima di una partita libera (singolo o doppio) e alla creazione di un torneo si può scegliere «11 punti» (2 di scarto dal 10-10); la scelta resta memorizzata. Controlli dei set anche nel database; cappotto adattato (al massimo 2 punti a 11, 4 a 21).
13. Punti e set: l'app ricorda l'ultima scelta (21/11 punti, 1/3 set) e la propone sia nella partita libera sia nella creazione del torneo.
14. Gilda › Regolamento: pagina con il regolamento completo (set e vantaggi, conferme, classifica singolo e doppio, tornei, esperienza e livelli, bonus serie e taglie, imprese e mosse speciali, segni e premi scherzosi).
15. Premio torneo: chi vince un torneo concluso prende +20 punti in classifica (stagione dell'ultima partita del torneo), indicati nella scheda del campione e nel Regolamento.
16. Premio torneo esteso al podio: +20 al primo, +10 al secondo, +5 al terzo (nell'eliminazione diretta +5 a ciascun semifinalista sconfitto); punti mostrati sul podio e nel Regolamento.

## Versione 15 — rilasciata il 23/12/2026 (modifica 17). CONGELATA: le prossime modifiche vanno nella 16
17. Le partite libere (singolo, doppio, solo vittorie) contano subito. Servono le conferme di tutti solo se un giocatore le contesta: allora escono dalla classifica finché il punteggio non è confermato. Si può contestare anche una partita mai giocata. Chi l'ha inserita la corregge o la elimina da solo entro 24 ore. Restano: ok dell'amministratore per le partite di più di 7 giorni fa, correzioni confermate per tornei e partite già confermate da tutti.
18. (23/12, messa subito nella v15 in uso per decisione di Alberto, senza passare dalla 16) Fuori classifica: chi non ha ancora una partita valida in singolo nella stagione non ha posizione; compare in un riquadro a parte sotto la classifica, nel Blasone e nella scheda giocatore. Aggiornati Regolamento e guida di primo accesso (che si apre da sola solo ai nuovi); nessuna novità annunciata.
19. (23/12, messa subito nella v15 in uso per decisione di Alberto) Blasone dello sviluppatore: gruppo e stagione restano sulla stessa riga accanto all'etichetta della versione (carattere più piccolo).
20. (23/12, subito nella v15 per decisione di Alberto) Sotto i titoli delle schede: al posto della spada, a tutta larghezza un filo d'oro con due racchette e la pallina (colori adattati al tema chiaro).
21. (23/12, subito nella v15 per decisione di Alberto) Nei titoli delle pagine, al posto delle spade incrociate, il simbolo della voce corrispondente nella barra, dorato e senza bolla di vetro.
22. (23/12, subito nella v15) Icone illustrate nei titoli: scudo (Blasone), libro (Cronache), spade incrociate (Duello, anche tra i due sfidanti), coppa (Giostre), compagni con corona (Gilda). Sostituisce la 21.
23. (23/12, subito nella v15) Barra: Cronache ha un libro aperto al posto della pallina.
24. (23/12, subito nella v15) Barra: Duello ha due spade incrociate al posto del più nel cerchio.
25. (23/12, subito nella v15) Barra: Gilda ha due compagni, uno con la corona, come nel titolo.
26. (23/12, subito nella v15) «Sfottò» diventa «Beffe» in tutta l'app.
27. (23/12, subito nella v15) Tasti, selettori e voce attiva della barra: acciaio e borchie nel tema scuro, ceralacca e oro nel tema chiaro.
28. (23/12, subito nella v15) Imprese: «Ammazzagiganti» sta su una riga anche sugli iPhone piccoli.
29. (23/12, subito nella v15) Imprese toccabili (Blasone e scheda giocatore): 15 leggende epiche, come si ottiene, quando e contro chi è stata conquistata, quanto manca, mossa sbloccata, chi ce l'ha.
30. (23/12, subito nella v15) Nuove imprese annunciate in cima al Blasone (e con il numero sulla barra): si legge la storia, poi si chiude e va nell'«Archivio imprese». Cosa è già archiviato sta nel database, quindi vale su ogni telefono. Nel Blasone si possono vedere anche tutte e 15.
31. (23/12, subito nella v15) Solo per lo sviluppatore: sfondo «teschio inciso» al posto del cerchio magico, con la scelta Teschio | Magia in Gilda › Sviluppatore. Gli altri continuano a vedere la magia.
32. (23/12, subito nella v15) Sfondi per tutti in Gilda › Impostazioni › Sfondo, come premi: Elmo (Inarrestabile), Lupo (Imbattuto del mese), Stemma (Vincitore di torneo), Castello (50 vittorie), Drago (Leggenda vivente), Mago (100 vittorie), Teschio (150 vittorie); Magia per tutti. Lo sviluppatore li ha tutti sbloccati. La scelta si è spostata da Sviluppatore a Impostazioni.
33. (23/12, subito nella v15) Lo sfondo scelto si vede anche nella schermata della biometria.
34. (23/12, subito nella v15) Tornei: premio in denaro facoltativo. Quota da 1 a 5 € scelta da chi crea il torneo e visibile prima di accettare; il terzo riprende la quota (due terzi nell'eliminazione), al secondo un terzo del resto, al primo il rimanente. Minimo 4 giocatori nel girone, 5 nell'eliminazione. Chi ha creato il torneo può togliere il premio prima dell'avvio. L'app fa solo i conti, nessun pagamento.
35. (23/12, subito nella v15) Sfondi molto più leggeri (da 42% a 12%) in tutti e due i temi: non distraggono da testi e tasti.
36. (23/12, subito nella v15) Colori: otto casate al posto dei colori base (Corona, Forgia, Drago, Rosa, Arcano, Ghiaccio, Foresta, Ossidiana), ognuna con metallo, smalto e sfondo propri, da scegliere con gli scudi in Gilda › Impostazioni › Aspetto. Chi aveva già un colore passa alla casata corrispondente.
37. (23/12, subito nella v15) Tasti, selettori e barra in metallo spazzolato con cornice lucida, in tutti e due i temi; titoli sbalzati e angoli dei riquadri più marcati.
38. (23/12, subito nella v15) Aggiornamento automatico: a ogni ritorno nell'app (e ogni 3 minuti) si controlla se sul sito c'è una copia nuova, anche dentro la stessa versione. Si aggiorna da sola sulla schermata di Face ID o appena si rientra, tornando dov'eri; mai a metà di una partita o di un modulo. Altrimenti un avviso da toccare. Per pubblicare: `sh pubblica.sh 15`.
39. (23/12, subito nella v15) Toccando Cronache nella barra si apre sempre la Classifica.
40. (23/12, subito nella v15) Inviti con QR code, oltre al messaggio: in Gilda › Amministratore, dopo «Crea l'invito», il QR porta nome utente e codice; chi lo inquadra sceglie solo la password. Vale anche per i codici «nuova password». Il QR è disegnato dall'app, senza servizi esterni.

Prossime modifiche: versione 16 (da aprire).
