# Registro delle modifiche

Regola (decisa da Alberto il 21/12/2026):
- ogni modifica all'app viene elencata qui, numerata;
- si lavora a blocchi di 10 modifiche: arrivati a 10, non si fanno altre modifiche
  finché Alberto non rilascia la versione (Gilda › Sviluppatore › Rilascia);
- dopo il rilascio si apre un nuovo blocco nella versione successiva.

## Versione 13 — rilasciata il 21/12/2026 alle 10:52
Gli amici l'hanno ricevuta. Per un errore, le modifiche fatte dopo il rilascio (fino alle 16:24) sono finite direttamente nella 13 già rilasciata.

## Versione 14 — blocco 1 (6/10)
1. Avviso «È arrivata la versione N · Tocca per aggiornare» quando esce una nuova versione mentre l'app è aperta (controllo all'apertura, al ritorno in primo piano e ogni 5 minuti).
2. Finestra delle novità ad altezza fissa: se le novità non ci stanno si dividono in più schede (Avanti / Indietro, puntini), senza scorrimento.
3. Tornei: «Salva partita» diventa «Fine partita»; non si chiude finché qualcuno non ha vinto i set necessari; i set già segnati restano salvati sul telefono come parziale (nel torneo compare «in corso 1–0»); niente «Solo chi ha vinto» nei tornei.
4. Tornei: i parziali si salvano nel database e li vedono tutti; può segnarli chiunque del gruppo, anche chi non gioca (tabella pp_parziali, funzione pp_parziale_salva).
5. Tornei: con «Fine partita» il risultato vale subito, senza conferma (pp_add_match con «diretta»; le versioni vecchie continuano a chiedere la conferma).
6. Podio del torneo anche con due soli giocatori (due posti, senza il terzo vuoto).
