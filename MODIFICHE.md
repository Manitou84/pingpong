# Registro delle modifiche

Regola (decisa da Alberto il 21/12/2026):
- ogni modifica all'app viene elencata qui, numerata;
- si lavora a blocchi di 10 modifiche: arrivati a 10, non si fanno altre modifiche
  finché Alberto non rilascia la versione (Gilda › Sviluppatore › Rilascia);
- dopo il rilascio si apre un nuovo blocco nella versione successiva.

## Versione 13 — rilasciata il 21/12/2026 alle 10:52
Gli amici l'hanno ricevuta. Per un errore, le modifiche fatte dopo il rilascio (fino alle 16:24) sono finite direttamente nella 13 già rilasciata.

## Versione 14 — blocco 1 (10/10) — BLOCCO PIENO: niente altre modifiche finché non viene rilasciata la 14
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

In attesa (blocco successivo, dopo il rilascio della 14):
- Schermata di accesso con Face ID: abbassare tutti gli elementi alla stessa altezza della schermata biometrica dell'app CdI.
