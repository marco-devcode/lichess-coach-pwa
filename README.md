# Lichess Coach PWA

Applicazione web progressiva (PWA) ottimizzata per **iPhone** (e utilizzabile anche su Android e PC) che integra in un unico posto l'analisi post-partita stile Chess.com con **Stockfish WASM**, le statistiche storiche del tuo account Lichess, il **Laboratorio Aperture** guidato contro Bot e il gioco live sui server Lichess.

## Funzionalità principali

- **Chess Coach & Game Review (tutte le cadenze: Bullet, Blitz, Rapid, Classical)**
  - Sincronizzazione automatica dal tuo profilo Lichess e importazione di file PGN.
  - Classificazione completa delle mosse: *Geniale (`!!`)*, *Ottima (`!`)*, *Migliore*, *Eccellente*, *Buona*, *Da manuale*, *Imprecisione (`?!`)*, *Errore (`?`)*, *Occasione mancata*, *Blunder (`??`)*.
  - Spiegazioni tattiche e posizionali in italiano, linea consigliata del motore, grafico del vantaggio, precisione % e modalità **"Riprova l'errore"**.
  - Analisi istantanea per partite già valutate su Lichess + coda in background (con Wake Lock) per partite nuove o storiche salvate in IndexedDB.
- **Statistiche & Recap**
  - Rating Lichess live (Bullet, Blitz, Rapid, Classical), filtri per cadenza e colore, andamento della precisione nel tempo, conteggio errori/mosse geniali e rendimento per apertura.
- **Laboratorio Aperture contro Bot**
  - Scegli colore e apertura (es. *Partita Italiana - Gioco Piano*, *Gioco Pianissimo*, *Attacco Fegatello*, *Sistema di Londra*, *Siciliana*, *Caro-Kann*, *Francese* e altre).
  - Modalità **Guida Visiva** (evidenziazione caselle e frecce con consigli in italiano) o **Quiz Memoria**, Elo del Bot regolabile (`800` - `2200`) e suggeritore Stockfish opzionale.
- **Gioca su Lichess**
  - Accesso OAuth2 PKCE ufficiale per partite Rapid, Classical, Corrispondenza, sfide dirette ad amici (anche Blitz) e Lichess AI, con blocco Fair Play attivo durante la partita.

## Sviluppo locale

```bash
npm install
npm run dev -- --host
```

Test e build di produzione:

```bash
npm test
npm run build
```

## Installazione su iPhone

1. Apri l'URL HTTPS della PWA in **Safari**.
2. Tocca **Condividi** -> **Aggiungi alla schermata Home**.
3. Avvia **Chess Coach** dalla schermata Home a schermo intero.
