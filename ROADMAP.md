# Roadmap

Idee e possibili evoluzioni di **Rep**, da valutare prima di passare allo sviluppo.

## Idee da valutare

- [ ] **Confronto progressi con chi ha iniziato nello stesso periodo**
  Aggiungere un modo per confrontare i propri progressi con quelli di altre persone che hanno iniziato palestra nello stesso periodo (stessa anzianità di allenamento / coorte).
  - **Punti da decidere**:
    - *Come ottenere il riferimento*: oggi l'app vive solo in `localStorage` senza account né server. Opzioni possibili: benchmark anonimi/statici per fascia di anzianità, raccolta anonima opt-in con un piccolo backend, oppure confronto diretto tra amici tramite link/export.
    - *Cosa confrontare*: crescita percentuale nel tempo (anche con schede diverse), singoli esercizi del catalogo (stesso `id`), oppure carichi rapportati al peso corporeo.
    - *Impostazione*: restare fedeli allo stile sobrio dell'app (riferimento utile e leggibile, senza classifiche aggressive o gamification).

- [ ] **Schede sperimentali**
  Creare una scheda da zero o duplicare quella attuale per provare giorni, esercizi e serie diversi, mantenendo la possibilità di tornare alla scheda abituale.
  - Da decidere come mostrare nello storico e nei progressi gli allenamenti fatti con una scheda sperimentale.

- [ ] **Usare Rep con un'AI (Claude, ChatGPT)**
  Far leggere scheda e storico a un'AI per avere consigli o una scheda nuova, da riportare poi nell'app.
  - **Primo passo, senza server**: un pulsante "Copia per l'AI" con scheda e storico in testo da incollare in chat, e l'importazione della scheda che l'AI restituisce. I dati restano sul telefono finché non li incolla l'utente.
  - **Eventuale passo successivo, server MCP**: l'AI si collega direttamente, come già fanno Hevy e Liftosaur. Richiede account, database e sincronizzazione, quindi solo se il primo passo viene usato davvero.
  - **Punti da decidere**:
    - *Formato della scheda da importare*: deve essere facile da scrivere per l'AI e controllato dall'app prima di salvare, usando gli `id` del catalogo per ritrovare lo storico degli esercizi.
    - *Importazione*: sostituire la scheda attuale o salvarla come scheda sperimentale (vedi sopra). Lo storico non si tocca in nessun caso.
