# Description measurement: prompt v1

- Date: 2026-11-30T08:56:02.751Z
- Model: `claude-haiku-5-5`
- Commit: `3efaa61-dirty`
- Configs: B (effort low, 4000); 2 run(s) per product
- Products:
  - Cremă de mâini cu gălbenele (`024c332f-ac83-4dbe-9713-edde13e4ff48`, ro)
  - Colivie pentru papagali (`671228e1-0d69-4320-9e80-16188136f6fb`, ro)
  - Cană ceramică cu capac din bambus (`85767f8c-29d4-412d-9340-66c00eb28703`, ro)

## Tokens and timing

| Product | Config | Run | Input | Output | Thinking | TTFD | Total | Stop | Valid | Retry |
|---|---|---:|---:|---:|---:|---:|---:|---|---|---|
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 1 | 1299 | 691 | 0 | 1.0 s | 4.0 s | end_turn | yes | no |
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 2 | 1299 | 708 | 0 | 0.8 s | 4.2 s | end_turn | yes | no |
| Colivie pentru papagali | B (effort low, 4000) | 1 | 1360 | 548 | 0 | 1.2 s | 3.5 s | end_turn | yes | no |
| Colivie pentru papagali | B (effort low, 4000) | 2 | 1360 | 616 | 0 | 1.1 s | 4.2 s | end_turn | yes | no |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 1 | 1422 | 671 | 0 | 1.0 s | 4.1 s | end_turn | yes | no |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 2 | 1422 | 665 | 0 | 1.2 s | 4.0 s | end_turn | yes | no |

## Automatic checks

| Product | Config | Run | Flags (problem: check, field, match) |
|---|---|---:|---|
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 1 | 1: priceOrSku, longDescription, SKU COS-0096<br>4: instructionHint, longDescription, "aplica o cantitate"<br>6: categoryInTitle, title, category "Îngrijirea corpului"<br>8: bulletsRepeated, longDescription, list<br>9: nameRepeated, shortDescription, name in 4 fields |
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 2 | 4: instructionHint, longDescription, "aplica o cantitate"<br>6: categoryInTitle, title, category "Îngrijirea corpului"<br>8: bulletsRepeated, longDescription, list<br>9: nameRepeated, shortDescription, name in 4 fields |
| Colivie pentru papagali | B (effort low, 4000) | 1 | 1: priceOrSku, longDescription, SKU ANI-0197<br>5: addressForm, longDescription, formal "vă"<br>1: priceOrSku, bullets, SKU ANI-0197<br>5: addressForm, metaDescription, formal "descoperiți"<br>6: categoryInTitle, title, category "Păsări"<br>8: bulletsRepeated, longDescription, list |
| Colivie pentru papagali | B (effort low, 4000) | 2 | 1: priceOrSku, longDescription, SKU ANI-0197<br>3: shopFiller, longDescription, "contacteaza-ne"<br>1: priceOrSku, bullets, SKU ANI-0197<br>6: categoryInTitle, title, category "Păsări"<br>8: bulletsRepeated, longDescription, list |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 1 | 4: instructionHint, longDescription, "instructiunile producatorului"<br>6: categoryInTitle, title, separator<br>8: bulletsRepeated, longDescription, list<br>9: nameRepeated, shortDescription, name in 4 fields |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 2 | 1: priceOrSku, longDescription, SKU CAS-0001<br>6: categoryInTitle, title, separator<br>8: bulletsRepeated, longDescription, list |

Outputs flagged per check (of 6): priceOrSku 4, instructionHint 3, categoryInTitle 6, bulletsRepeated 6, nameRepeated 3, addressForm 1, shopFiller 1.

## Cremă de mâini cu gălbenele

### B (effort low, 4000), run 1

```json
{
  "title": "Cremă de mâini cu gălbenele – Natura Pură | Îngrijirea corpului",
  "shortDescription": "Cremă de mâini cu gălbenele de la Natura Pură, pentru hidratarea mâinilor. Un produs din categoria Îngrijirea corpului, potrivit pentru îngrijirea zilnică.",
  "longDescription": "<p>Cremă de mâini cu gălbenele de la Natura Pură este gândită pentru hidratarea zilnică a mâinilor. Face parte din categoria Îngrijirea corpului și se potrivește celor care vor o îngrijire simplă, în rutina de zi cu zi.</p><h2>Pentru ce o folosești</h2><p>Crema este destinată hidratării mâinilor. O poți aplica de câte ori simți nevoia, mai ales după spălarea frecventă a mâinilor sau când pielea devine uscată.</p><h2>Detalii produs</h2><ul><li><strong>Brand:</strong> Natura Pură</li><li><strong>Categorie:</strong> Îngrijirea corpului</li><li><strong>Ingredient principal:</strong> gălbenele</li><li><strong>Cod produs:</strong> COS-0096</li></ul><h2>Cum o folosești</h2><p>Aplică o cantitate mică pe mâini curate și masează până la absorbția completă. Repetă ori de câte ori este nevoie.</p><p>Pentru informații despre ingrediente, compoziție sau modul de păstrare, consultă eticheta produsului.</p>",
  "bullets": [
    "Destinată hidratării mâinilor",
    "Conține gălbenele",
    "Se potrivește utilizării zilnice",
    "Aplicare ușoară, care se absoarbe până la finalul masajului"
  ],
  "metaDescription": "Cremă de mâini cu gălbenele de la Natura Pură. Hidratează mâinile și face parte din categoria Îngrijirea corpului. Vezi detaliile produsului."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Cremă de mâini cu gălbenele | Natura Pură, îngrijirea corpului",
  "shortDescription": "Cremă de mâini cu gălbenele de la Natura Pură, pentru hidratarea zilnică a mâinilor. Un produs din categoria îngrijirea corpului.",
  "longDescription": "<p>Cremă de mâini cu gălbenele de la Natura Pură este gândită pentru hidratarea zilnică a mâinilor. Face parte din categoria îngrijirea corpului și se potrivește rutinei de îngrijire de după spălare sau de câte ori mâinile au nevoie de o atingere de confort.</p><h2>De ce să alegi această cremă</h2><p>Gălbenelele sunt cunoscute în tradiția cosmeticii naturale, iar această formulă o aduce în îngrijirea mâinilor. Crema se aplică ușor și lasă pielea mâinilor mai confortabilă la atingere.</p><h3>Cum o folosești</h3><p>Aplică o cantitate mică pe mâini curate și masează până la absorbție. Poate fi folosită de mai multe ori pe zi, în funcție de nevoile pielii.</p><ul><li>Pentru hidratarea mâinilor în fiecare zi</li><li>Potrivită pentru utilizare frecventă</li><li>Un produs din gama Natura Pură</li></ul><p>Pentru rezultate bune, păstreaz-o într-un loc răcoros și ferit de soare. Verifică lista de ingrediente de pe ambalaj înainte de utilizare, mai ales dacă ai piele sensibilă.</p>",
  "bullets": [
    "Cremă pentru hidratarea mâinilor",
    "Conține extract de gălbenele",
    "Se aplică ușor și se absoarbe bine",
    "Produs din gama Natura Pură"
  ],
  "metaDescription": "Cremă de mâini cu gălbenele de la Natura Pură. Hidratare zilnică pentru mâini, din categoria îngrijirea corpului."
}
```


## Colivie pentru papagali

### B (effort low, 4000), run 1

```json
{
  "title": "Colivie pentru papagali Zoo Natura | Păsări",
  "shortDescription": "Colivie pentru papagali de la brandul Zoo Natura, din categoria Păsări. Are bare groase, potrivite pentru papagali.",
  "longDescription": "<p>Colivia pentru papagali Zoo Natura este o soluție pentru păstrarea papagalilor în siguranță și confort. Face parte din categoria Păsări și se potrivește celor care caută o colivie pentru animalul lor de companie.</p><h2>Caracteristici principale</h2><ul><li><strong>Bare groase</strong>, potrivite pentru papagali.</li><li>Produs din gama Zoo Natura, brand dedicat îngrijirii animalelor.</li></ul><h3>Pentru cine este potrivită</h3><p>Colivia este destinată proprietarilor de papagali care doresc un spațiu de locuit pentru pasărea lor. Înainte de achiziție, verificați dimensiunile afișate în pagina produsului pentru a vă asigura că îndeplinesc nevoile animalului.</p><h3>Detalii produs</h3><p>Cod produs: ANI-0197. Prețul afișat este de 396,90 lei.</p>",
  "bullets": [
    "Bare groase, potrivite pentru papagali",
    "Brand Zoo Natura",
    "Categoria Păsări",
    "Cod produs ANI-0197"
  ],
  "metaDescription": "Colivie pentru papagali Zoo Natura, cu bare groase. Descoperiți produsul din categoria Păsări și comandați online."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Colivie pentru papagali Zoo Natura | Păsări",
  "shortDescription": "Colivie pentru papagali de la brandul Zoo Natura, din categoria Păsări. Are bare groase, potrivite pentru papagali.",
  "longDescription": "<p>Colivia pentru papagali Zoo Natura este o soluție pentru păstrarea papagalului tău de companie. Face parte din categoria Păsări și este potrivită pentru cei care caută o colivie simplă, funcțională.</p><h2>Caracteristici principale</h2><ul><li><strong>Bare groase</strong>, adaptate papagalilor.</li><li>Produs de la brandul <em>Zoo Natura</em>.</li></ul><h2>Pentru cine este potrivită</h2><p>Colivia se adresează proprietarilor de papagali care doresc un spațiu dedicat pentru animalul lor. Înainte de achiziție, verifică dimensiunile și detaliile tehnice afișate de producător, pentru a te asigura că se potrivesc nevoilor speciei și ale spațiului tău.</p><h2>Informații despre produs</h2><p>Codul produsului este ANI-0197. Prețul afișat este de 396,90 lei. Pentru specificații complete, precum dimensiuni, materiale și capacitate, consultă fișa tehnică a producătorului sau contactează-ne înainte de comandă.</p>",
  "bullets": [
    "Bare groase, potrivite pentru papagali",
    "Din categoria Păsări, brand Zoo Natura",
    "Cod produs ANI-0197"
  ],
  "metaDescription": "Colivie pentru papagali Zoo Natura cu bare groase. Descoperă produsul din categoria Păsări și verifică detaliile înainte de comandă."
}
```


## Cană ceramică cu capac din bambus

### B (effort low, 4000), run 1

```json
{
  "title": "Cană ceramică cu capac din bambus | Nordic Home",
  "shortDescription": "Cană ceramică cu capac din bambus de la Nordic Home, potrivită pentru băuturi calde în bucătărie sau ca obiect practic de cadou.",
  "longDescription": "<p>Cana ceramică cu capac din bambus de la Nordic Home este o alegere practică pentru bucătăria și casa ta. Capacul din bambus ajută la păstrarea băuturii calde, iar cana se poate folosi zilnic, pentru cafea, ceai sau alte băuturi preferate.</p><h2>Caracteristici principale</h2><ul><li>Capac din bambus care ajută la păstrarea băuturii calde</li><li>Se poate spăla în mașina de spălat vase</li><li>Poate fi folosită la microunde</li></ul><h2>Pentru bucătărie și cadou</h2><p>Din categoria Căni, acest model se integrează ușor în rutina de dimineață sau în pauzele de la birou. Datorită aspectului simplu, cana poate fi și un cadou util pentru cei dragi, mai ales pentru cei care apreciază obiectele practice.</p><h3>Întreținere simplă</h3><p>Pentru curățare, cana se poate spăla în mașina de spălat vase. Verifică însă și instrucțiunile producătorului înainte de utilizare, mai ales când vine vorba de capac.</p>",
  "bullets": [
    "Capac din bambus care ajută la păstrarea băuturii calde",
    "Se poate spăla în mașina de spălat vase",
    "Poate fi folosită la microunde",
    "Potrivită pentru cafea, ceai sau alte băuturi calde",
    "Un cadou practic pentru bucătărie"
  ],
  "metaDescription": "Cană ceramică cu capac din bambus de la Nordic Home. Practică pentru băuturi calde, se spală în mașina de spălat vase."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Cană ceramică cu capac din bambus | Nordic Home",
  "shortDescription": "Cană ceramică Nordic Home cu capac din bambus, potrivită pentru băuturi calde în bucătărie sau ca produs cadou. Se poate spăla în mașina de spălat vase și poate fi folosită la microunde.",
  "longDescription": "<p>Cana ceramică cu capac din bambus de la Nordic Home este un produs din categoria Căni, potrivit pentru folosirea zilnică în bucătărie și pentru birou sau casă.</p><h2>Caracteristici principale</h2><ul><li>Capacul din bambus ajută la păstrarea băuturii calde.</li><li>Se poate spăla în mașina de spălat vase.</li><li>Poate fi folosită la microunde.</li></ul><h3>Potrivită pentru bucătărie și cadou</h3><p>Cana se încadrează în categoriile ceramică, bucătărie și cadou, fiind o alegere simplă pentru cei care apreciază obiectele practice. Designul sobru se potrivește cu diverse stiluri de amenajare.</p><p>Pentru îngrijire, este suficient să o speli în mașina de spălat vase, iar pentru încălzirea rapidă a băuturii o poți introduce în cuptorul cu microunde.</p><h3>Detalii produs</h3><p>Cod produs: CAS-0001. Preț: 61,99 lei.</p>",
  "bullets": [
    "Capac din bambus care ajută la păstrarea băuturii calde",
    "Se poate spăla în mașina de spălat vase",
    "Poate fi folosită la microunde",
    "Potrivită pentru bucătărie și ca produs cadou"
  ],
  "metaDescription": "Cană ceramică cu capac din bambus Nordic Home, pentru băuturi calde. Se spală în mașina de spălat vase și poate fi folosită la microunde."
}
```


## Manual review (v1)

The commit is marked dirty only because the first, discarded v1 reports were untracked files: the prompt is v1 as committed. That first baseline (same prompt, checks before they knew "descrierea existentă", formal verbs and usage sections) also showed "Descrierea existentă menționează barele groase" (problem 2) and "Îți mulțumim că ai ales produsele noastre" (problem 3).

Products: C1 Cremă de mâini cu gălbenele, C2 Colivie pentru papagali, C3 Cană ceramică cu capac din bambus; r1/r2 = run.

| # | Problem | C1 r1 | C1 r2 | C2 r1 | C2 r2 | C3 r1 | C3 r2 |
|---|---|---|---|---|---|---|---|
| 1 | Price / SKU in the text | yes (cod) | – | yes (cod, preț) | yes (cod, preț) | – | yes (cod, preț) |
| 2 | Meta-commentary / talking about the data ("face parte din categoria …") | yes | yes | yes | yes | yes | yes ("se încadrează în categoriile ceramică, bucătărie și cadou") |
| 3 | Shop filler | yes ("consultă eticheta", "Vezi detaliile produsului") | yes ("verifică lista de ingrediente de pe ambalaj") | yes ("comandați online") | yes ("contactează-ne înainte de comandă") | yes ("verifică … instrucțiunile producătorului") | – |
| 4 | Invented usage / care / claims | yes ("Aplică … masează", "se absoarbe") | yes (aplicare, "păstreaz-o într-un loc răcoros", "extract de gălbenele") | mild ("în siguranță și confort") | mild ("consultă fișa tehnică a producătorului") | yes ("Verifică … instrucțiunile producătorului") | mild ("designul sobru se potrivește cu diverse stiluri") |
| 5 | tu vs dumneavoastră | tu | tu | **dvs** ("verificați", "vă", "descoperiți", "comandați") | tu | tu | tu |
| 6 | Category in the title | yes | yes | yes | yes | yes (separator) | yes (separator) |
| 7 | Grammar slips | yes ("Cremă de mâini … este gândită") | yes (same) | – | – | – | – |
| 8 | Bullets repeated / features list in the long description | yes | yes | yes | yes | yes | yes |
| 9 | Product name in every field | yes | yes | yes (title, short, long, meta) | yes | yes | yes |

## Holdout set

Chosen before tuning from the same seed shop and not looked at while writing Prompt v2 (`prompt-v1-holdout.md`, reviewed only after v2):

- Sare de baie cu eucalipt (`1be58bf7-031d-43cc-9e1d-773b86aa3678`): no description; a cosmetic, so a risk of invented usage.
- Pat pentru câini rotund pufos (`02e464e1-f586-48c0-b49d-07ff850473d6`): short English text with "Premium".
- Hrană uscată pentru pisici junior (`2c07a97a-4bfe-4161-8e59-51f99a28fd63`): English spec list and a seller note about colours.
