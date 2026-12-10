# AI posrednik (Cloudflare Worker)

`worker.js` prima zahtev iz aplikacije (jezik, nivo, tema, broj rečenica), dodaje tajni Gemini ključ
i vraća proverene rečenice. Ključ nikad ne ulazi u kod aplikacije ni u ovaj repozitorijum.

## Postavljanje (jednom, ~15 minuta)

1. **Gemini ključ** – otvori https://aistudio.google.com/api-keys, prijavi se Google nalogom,
   napravi ključ (*Create API key*) i kopiraj ga. Besplatan nivo ne traži karticu.
2. **Cloudflare nalog** – registruj se na https://dash.cloudflare.com/sign-up (besplatno).
3. **Napravi Worker** – u Cloudflare-u: *Compute (Workers)* → *Create* → *Start with Hello World* →
   ime npr. `language-trainer-ai` → *Deploy*. Zatim *Edit code*, obriši sve, nalepi ceo `worker.js`
   i klikni *Deploy*.
4. **Dodaj ključ** – na stranici Workera: *Settings* → *Variables and Secrets* → *Add* →
   tip **Secret**, ime `GEMINI_API_KEY`, vrednost = ključ iz koraka 1 → *Deploy*.
5. **Adresa** – Worker ima adresu oblika `https://language-trainer-ai.<tvoje-ime>.workers.dev`.
   Upiši je u `js/ai.js` (`DEFAULT_ENDPOINT`) i objavi aplikaciju.

Proba pre objavljivanja: u konzoli browsera na sajtu
`localStorage.setItem("lt.aiEndpoint", "https://…workers.dev")` pa osveži stranicu.

## Opciona podešavanja (Settings → Variables and Secrets, tip Text)

- `GEMINI_MODEL` – drugi model (podrazumevano `gemini-3.5-flash-lite`).
- `ALLOWED_ORIGINS` – sajtovi koji smeju da koriste Worker, odvojeni zarezom
  (podrazumevano `https://lot1na.github.io` i localhost za razvoj).

## Ograničenja

- Najviše 30 zahteva na sat po IP adresi (grubo, štiti od preteranog klikanja).
- Iznad toga važi besplatna kvota Gemini-ja; kad se potroši, aplikacija to javi i nudi banku rečenica.
- Na besplatnom nivou Google može da koristi poslate teme za unapređenje svojih modela.
