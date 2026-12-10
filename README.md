# Language Trainer (web verzija)

Vežbanje stranih jezika kroz slušanje, izgovor i kucanje rečenica. Radi u browseru, jednako na računaru i telefonu, i može da se „instalira“ na početni ekran telefona (PWA). Radi i bez interneta.

Ova verzija zamenjuje staru desktop aplikaciju (Flask + PyWebView iz foldera `LanguageTrainer/`). Server više nije potreban: sve se izvršava u browseru, a lekcije i istorija se čuvaju na uređaju korisnika.

## Šta ume

- **Vežba po rečenicama**: slušanje (izgovor uređaja, brzina od 0.6× do 1.2×), izgovaranje (prepoznavanje govora), kucanje sa prikazom grešaka po rečima i slovima, ponuđeni odgovori, pomoć „Rešenje“ i „Prevod“.
- **Generator lekcija**: 5 jezika (engleski, nemački, italijanski, francuski, španski), 4 nivoa težine (A1, A2, B1, B2), 11 tema. Po jeziku ima 308 rečenica i 41 pitanje, sve sa prevodom na srpski. Svaki put pravi drugačiju vežbu: druge praznine, ponuđene odgovore i redosled. Na B1 i B2 duže rečenice dobijaju po dve praznine, a pogrešni ponuđeni odgovori biraju se sa istog nivoa.
- **AI generisanje** (opciono): Google Gemini piše nove rečenice na bilo koju temu, 10 jezika, nivoi A1–C2. Ključ je u Cloudflare posredniku, nikad u kodu sajta – vidi `worker/README.md`.
- **Ponavljanje grešaka**: rečenica u kojoj pogrešiš vraća se sutra, a svaka tačna sve ređe (posle 1, 3, 7, 16 i 35 dana), dok je ne savladaš. Na početnoj se vidi koliko je rečenica na redu danas.
- **Moje lekcije**: pravljenje, izmena, uvoz i izvoz `.txt` fajlova i **deljenje lekcije linkom**, jer je cela lekcija upisana u sam link.
- **Rezultat i istorija**: procenat rešenih bez greške, ponavljanje samo pogrešnih rečenica, broj dana vežbanja zaredom.
- Tamna i svetla tema i prečice na tastaturi (Enter, Alt+1…4, Alt+←/→).

## Format lekcije (kompatibilan sa starim fajlovima)

```
Engleski#Srpski#0                      ← jezik učenja # jezik prevoda # 1 = nasumičan redosled
Where is the @station@?#Gde je stanica?          ← diktat; @reč@ je praznina (čuje se pištanje)
$Thank you.#Hvala.#Izvini.#Molim.                 ← izbor tačnog prevoda
*How old are you?#Koliko imaš godina?#I am 20.#I am fine.   ← pitanje; prvi odgovor je tačan
```
Posle prevoda može da se doda 5 kontrola `Y/N` (Slušaj, Govori, Kucanje, Rešenje, Prevod), na primer `Hello.#Zdravo.#Y#N#Y#Y#Y`, kao u starom formatu.

## Lokalno pokretanje

```powershell
python -m http.server 8765 --directory .
```
Zatim otvori http://localhost:8765. Fajl ne može da se otvori duplim klikom (`file://`), jer browseri tada blokiraju JS module.

## Hostovanje (besplatno)

Sajt je potpuno statičan, pa ga može hostovati bilo koji statički hosting:

- **GitHub Pages**: napravi repozitorijum, ubaci sadržaj ovog foldera i uključi *Settings → Pages → Deploy from branch → main / root*.
- **Netlify Drop**: na https://app.netlify.com/drop prevuci ovaj folder. Uz besplatan nalog link ostaje trajno.
- **Cloudflare Pages**: *Create project → Direct upload* ovog foldera.

Za prepoznavanje govora i instalaciju na telefon sajt mora biti na **https** adresi. Sva tri servisa to obezbeđuju automatski.

## Napomene o browserima

- Prepoznavanje govora radi u Chrome-u i Edge-u (računar i Android) i u Safariju na iPhone-u. U Firefox-u ne radi, pa se tamo vežba izgovora automatski preskače.
- Kvalitet izgovora zavisi od glasova instaliranih na uređaju. Glas se bira u Podešavanjima tokom vežbe.

## Struktura

```
index.html            ← jedna stranica
css/app.css           ← dizajn (prilagođen telefonu i računaru)
js/app.js             ← ekrani i logika vežbe
js/format.js          ← čitanje formata lekcije
js/check.js           ← provera kucanja i govora, prikaz grešaka
js/audio.js           ← izgovor, pištanje, prepoznavanje govora
js/generator.js       ← generisanje lekcija
js/review.js          ← ponavljanje grešaka
js/ai.js              ← AI generisanje (Gemini preko posrednika)
worker/worker.js      ← Cloudflare posrednik koji čuva AI ključ (uputstvo: worker/README.md)
js/bank.js            ← banka rečenica (ovde se dodaju nove rečenice i teme)
js/builtin.js         ← ugrađene lekcije
js/store.js           ← čuvanje u browseru
sw.js, manifest.webmanifest, icons/  ← rad bez interneta i instalacija
```

Nove rečenice za generator se dodaju u `js/bank.js`, `js/bank-topics.js` (nove teme) ili `js/bank-more.js`: tema, srpski, prevodi na en, de, it, fr i es, pa nivo (`"A1"`…`"B2"`). Za novi nivo (npr. C1) dovoljno je dodati ga u `LEVELS` i napisati rečenice sa tom oznakom.
