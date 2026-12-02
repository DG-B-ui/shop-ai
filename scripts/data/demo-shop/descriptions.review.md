# Demo shop descriptions: review

25 versions for 17 products: 22 generated with claude-haiku-5-5 (Prompt v2, text only, effort low), 3 edited by hand. Tokens: 54823 in, 13079 out.

After the review, rename `descriptions.draft.json` to `descriptions.json` and run `npm run db:seed:demo`.

## Problems

None: the draft passes the demo fixture checks.

## Summary

| Product | State | Versions | Automatic checks (problem: check, field, match) |
|---|---|---|---|
| Cană din ceramică pictată cu rățușcă, 350 ml | approved | v1 approved | v1 8: bulletsRepeated, longDescription, bullet "capacitate de 350 ml" |
| Tocător din lemn cu mâner | draft | v1 draft, v2 draft, v3 draft | v2 8: bulletsRepeated, longDescription, bullet "finisat cu ulei alimentar"<br>v3 8: bulletsRepeated, longDescription, bullet "finisat cu ulei alimentar" |
| Ceainic din porțelan alb, 600 ml | approvedNewDraft | v1 approved, v2 draft | v1 8: bulletsRepeated, longDescription, bullet "capac si maner lateral"<br>v2 8: bulletsRepeated, longDescription, bullet "capac si maner lateral" |
| Lingură de lemn pentru gătit, 32 cm | none | none | none |
| Miere de salcâm, 500 g | approved | v1 approved | v1 8: bulletsRepeated, longDescription, bullet "extrasa la rece" |
| Dulceață de caise, 350 g | approved | v1 draft, v2 approved | v1 8: bulletsRepeated, longDescription, bullet "facuta in casa, din caise"<br>v2 8: bulletsRepeated, longDescription, bullet "facuta in casa, din caise, zahar si zeama de lamaie" |
| Ciuperci shiitake uscate, 50 g | draft | v1 draft | none |
| Ulei de măsline extravirgin, 500 ml | approved | v1 approved | none |
| Săpun natural cu ulei de măsline, 100 g | approved | v1 approved | v1 8: bulletsRepeated, longDescription, bullet "facut prin procedeul la rece" |
| Burete natural din lufa | edited | v1 draft, v2 approved (edit) | v1 8: bulletsRepeated, longDescription, bullet "realizat din fructul uscat al plantei lufa" |
| Flori de lavandă uscate, 100 g | draft | v1 draft, v2 draft | v1 5: addressForm, shortDescription, formal "săculeți"<br>v1 5: addressForm, longDescription, formal "săculeți"<br>v1 5: addressForm, bullets, formal "săculeți"<br>v1 5: addressForm, metaDescription, formal "săculeți"<br>v1 8: bulletsRepeated, longDescription, bullet "cultura proprie de langa sibiu"<br>v2 5: addressForm, shortDescription, formal "săculeți"<br>v2 5: addressForm, longDescription, formal "săculeți"<br>v2 5: addressForm, bullets, formal "săculeți"<br>v2 5: addressForm, metaDescription, formal "săculeți"<br>v2 8: bulletsRepeated, longDescription, bullet "provin din cultura proprie, de langa sibiu" |
| Ulei esențial de pin, 10 ml | none | none | none |
| Lumânare albă din ceară de soia, 8 cm | draft | v1 draft | none |
| Coș de cumpărături împletit cu mânere | edited | v1 draft, v2 approved (edit) | v1 8: bulletsRepeated, longDescription, bullet "impletit manual din frunze de palmier uscate" |
| Vază de podea din ceramică pictată, 60 cm | approved | v1 approved | v1 8: bulletsRepeated, longDescription, bullet "decorata manual cu motive florale albe" |
| Coș pentru pâine cu ștergar | approved | v1 approved | v1 8: bulletsRepeated, longDescription, bullet "rachita impletita manual" |
| Pălărie de vară din paie | draft | v1 draft | v1 8: bulletsRepeated, longDescription, bullet "impletita din paie de hartie" |
| Curea neagră din piele naturală | edited | v1 draft, v2 approved (edit) | v1 8: bulletsRepeated, longDescription, bullet "catarama metalica argintie" |
| Set 2 batiste din bumbac | draft | v1 draft | v1 8: bulletsRepeated, longDescription, bullet "doua batiste din bumbac 100%" |
| Pămătuf de ras cu mâner negru | none | none | none |

## The human edit

### Burete natural din lufa

Version 2 is the owner's edit of version 1: "lufa" no longer appears twice in the meta description, and the vague phrases ("potrivite nevoilor tale", the last sentence about a care routine) are gone. No facts were added.

- **metaDescription**
  - before: Burete natural din lufa Casa Livezii, realizat din fructul uscat al plantei lufa, cu fibre naturale, de aproximativ 25 cm lungime.
  - after: Burete natural Casa Livezii, din fructul uscat al plantei lufa, întreg, cu fibre naturale. Are aproximativ 25 cm și se poate tăia.
- **longDescription**
  - before: îl tai în bucăți mai mici, potrivite nevoilor tale.
  - after: îl tai în bucăți mai mici.
- **longDescription**
  - before:  Este un accesoriu simplu, din materie primă naturală, pe care îl poți integra în rutina ta de îngrijire.
  - after: _(removed)_

### Coș de cumpărături împletit cu mânere

Version 2 is the owner's edit of version 1: "organizarea prin casă" is not in the product data, so it is removed. No facts were added.

- **longDescription**
  - before: , dar și pentru organizarea prin casă
  - after: _(removed)_

### Curea neagră din piele naturală

Version 2 is the owner's edit of version 1. It fixes the grammar of the first sentence ("Curea neagră … are" → "Cureaua neagră … are"), drops the brand from it and removes the generic phrases about the cut and about matching clothes. Once those are gone, the sentence gets its predicate from the size sentence of the third paragraph, which is removed so nothing repeats. No facts were added.

- **longDescription**
  - before: <p>Are 3,5 cm lățime și 115 cm lungime. Lungimea se poate scurta, astfel încât să o ajustezi la măsura ta.</p>
  - after: _(removed)_
- **longDescription**
  - before: <p>Curea neagră din piele naturală de la Casa Livezii are o croială simplă, potrivită pentru lucrurile de zi cu zi. Culoarea neagră se asortează ușor cu îmbrăcăminte de diferite stiluri.</p>
  - after: <p>Cureaua neagră din piele naturală are 3,5 cm lățime și 115 cm lungime. Lungimea se poate scurta, astfel încât să o ajustezi la măsura ta.</p>

## Every version

### Cană din ceramică pictată cu rățușcă, 350 ml (approved)

Product data: Cană din ceramică, albastru deschis, pictată manual cu o rățușcă galbenă pe valuri albastre. Capacitate 350 ml, înălțime 11 cm. Smălțuită pe interior. Se poate spăla în mașina de spălat vase; nu se folosește în cuptorul cu microunde.

#### v1: approved, claude-haiku-5-5, 2515 in / 503 out, 2026-11-16T08:00:00.000Z

- **Title** (44): Cană din ceramică pictată cu rățușcă, 350 ml
- **Short description** (118): Cană din ceramică albastru deschis, pictată manual cu o rățușcă galbenă pe valuri albastre. Are capacitatea de 350 ml.
- **Meta description** (98): Cană din ceramică albastru deschis, pictată manual cu o rățușcă galbenă, cu capacitatea de 350 ml.
- **Bullets**: “Pictată manual cu o rățușcă galbenă pe valuri albastre” · “Capacitate de 350 ml” · “Înălțime de 11 cm” · “Interior smălțuit” · “Se poate spăla în mașina de spălat vase” · “Nu se folosește în cuptorul cu microunde”

```html
<p>Cana din ceramică are un albastru deschis și o rățușcă galbenă pictată manual, înconjurată de valuri albastre. Fiecare desen are mici diferențe, fiindcă este realizat pe mână, astfel că fiecare cană are propriul aspect.</p>
<p>Are o capacitate de 350 ml și o înălțime de 11 cm, potrivită pentru cafea, ceai sau o ciocolată caldă. Interiorul este smălțuit, ceea ce ajută la curățarea ei.</p>
<h3>Detalii practice</h3>
<p>Cana poate fi spălată în mașina de spălat vase. Nu se folosește în cuptorul cu microunde.</p>
```

### Tocător din lemn cu mâner (draft)

Product data: Tocător dreptunghiular din lemn masiv, cu mâner rotund dintr-o singură bucată. Dimensiuni 38 × 25 cm, grosime 2 cm. Finisat cu ulei alimentar. Se spală de mână, nu în mașina de spălat vase; se unge din când în când cu ulei.

#### v1: draft, claude-haiku-5-5, 2506 in / 586 out, 2026-11-16T08:40:00.000Z

- **Title** (51): Tocător din lemn cu mâner, Casa Livezii, 38 × 25 cm
- **Short description** (127): Tocător dreptunghiular din lemn masiv, cu mâner rotund dintr-o singură bucată. Are dimensiunile 38 × 25 cm și grosimea de 2 cm.
- **Meta description** (103): Tocător din lemn cu mâner de la Casa Livezii, din lemn masiv, de 38 × 25 cm, finisat cu ulei alimentar.
- **Bullets**: “Lemn masiv, în formă dreptunghiulară” · “Mâner rotund dintr-o singură bucată” · “Dimensiuni 38 × 25 cm, grosime 2 cm” · “Finisat cu ulei alimentar” · “Se spală de mână, nu în mașina de spălat vase”

```html
<p>Tocătorul din lemn cu mâner de la Casa Livezii are o formă dreptunghiulară și dimensiunile de 38 × 25 cm, cu o grosime de 2 cm. Este realizat din lemn masiv, iar mânerul rotund face parte dintr-o singură bucată cu tocătorul.</p>
<p>Suprafața este finisată cu ulei alimentar, care ajută la protejarea lemnului. Mânerul te ajută să ridici și să muți tocătorul cu ușurință, iar suprafața generoasă îți oferă spațiu pentru tăiat legume, fructe sau pâine.</p>
<h2>Întreținere</h2>
<p>Tocătorul se spală de mână și nu se introduce în mașina de spălat vase. Pentru a-i păstra aspectul, se unge din când în când cu ulei.</p>
```

#### v2: draft, claude-haiku-5-5, 2506 in / 610 out, 2026-11-17T08:40:00.000Z

- **Title** (51): Tocător din lemn cu mâner, Casa Livezii, 38 × 25 cm
- **Short description** (122): Tocător dreptunghiular din lemn masiv, cu mâner rotund dintr-o singură bucată. Măsoară 38 × 25 cm și are grosimea de 2 cm.
- **Meta description** (130): Tocător din lemn masiv cu mâner rotund, 38 × 25 cm, finisat cu ulei alimentar. Brandul Casa Livezii, pentru bucătăria de zi cu zi.
- **Bullets**: “Lemn masiv, dintr-o singură bucată” · “Mâner rotund integrat în tocător” · “Dimensiuni 38 × 25 cm, grosime 2 cm” · “Finisat cu ulei alimentar” · “Se spală de mână, nu în mașina de spălat vase”

```html
<p>Tocătorul din lemn masiv are formă dreptunghiulară și măsoară 38 × 25 cm, cu o grosime de 2 cm. Mânerul rotund este realizat dintr-o singură bucată cu tocătorul, astfel că mânerul face corp comun cu restul piesei.</p>
<p>Tocătorul este finisat cu ulei alimentar, ceea ce îi oferă o suprafață pregătită pentru uzul din bucătărie. Pentru ca tocătorul să rămână în stare bună, îl poți spăla de mână, nu în mașina de spălat vase, iar din când în când îl poți unge cu ulei.</p>
<p>Brandul Casa Livezii propune această piesă pentru bucătăria de zi cu zi, unde un tocător cu mâner este util atât pentru pregătirea legumelor, cât și pentru servirea unor preparate.</p>
```

#### v3: draft, claude-haiku-5-5, 2506 in / 568 out, 2026-11-18T08:40:00.000Z

- **Title** (51): Tocător din lemn cu mâner, Casa Livezii, 38 × 25 cm
- **Short description** (118): Tocător dreptunghiular din lemn masiv, cu mâner rotund dintr-o singură bucată. Măsoară 38 × 25 cm, având 2 cm grosime.
- **Meta description** (96): Tocător din lemn masiv cu mâner rotund, 38 × 25 cm, finisat cu ulei alimentar. Se spală de mână.
- **Bullets**: “Lemn masiv, dintr-o singură bucată cu mânerul” · “Dimensiuni 38 × 25 cm, grosime 2 cm” · “Finisat cu ulei alimentar” · “Mâner rotund pentru o prindere comodă” · “Se spală de mână”

```html
<p>Tocătorul din lemn masiv are o formă dreptunghiulară și un mâner rotund, făcut dintr-o singură bucată cu placa. Dimensiunile de 38 × 25 cm și grosimea de 2 cm îți oferă suprafață suficientă pentru tăiat legume, fructe sau pâine.</p>
<p>Tocătorul este finisat cu ulei alimentar, astfel că suprafața rămâne netedă și plăcută la atingere. Mânerul rotund se ține ușor în mână, iar tocătorul poate fi și agățat sau depozitat pe un suport.</p>
<h3>Întreținere</h3>
<p>Tocătorul se spală de mână și nu se introduce în mașina de spălat vase. Din când în când, îl poți unge cu ulei pentru a păstra lemnul în stare bună.</p>
```

### Ceainic din porțelan alb, 600 ml (approvedNewDraft)

Product data: Ceainic din porțelan alb, glazurat, cu capac și mâner lateral. Capacitate 600 ml, potrivit pentru 2–3 căni de ceai. Se poate spăla în mașina de spălat vase.

#### v1: approved, claude-haiku-5-5, 2477 in / 542 out, 2026-11-16T09:20:00.000Z

- **Title** (44): Ceainic din porțelan alb Atelier Lut, 600 ml
- **Short description** (132): Ceainicul din porțelan alb, glazurat, are capacitate de 600 ml și este potrivit pentru 2–3 căni de ceai. Are capac și mâner lateral.
- **Meta description** (143): Ceainic din porțelan alb glazurat, de 600 ml, cu capac și mâner lateral. Potrivit pentru 2–3 căni de ceai și se spală în mașina de spălat vase.
- **Bullets**: “Capacitate de 600 ml, pentru 2–3 căni de ceai” · “Porțelan alb, glazurat” · “Capac și mâner lateral” · “Se poate spăla în mașina de spălat vase”

```html
<p>Ceainicul din porțelan alb de la Atelier Lut are o capacitate de 600 ml, suficientă pentru 2–3 căni de ceai. Este realizat din porțelan glazurat, cu un aspect curat și simplu, potrivit pentru servirea ceaiului acasă.</p>
<h2>Design și utilizare</h2>
<p>Ceainicul are capac și mâner lateral, astfel încât îl poți ține ușor în timpul turnării. Forma lui simplă se potrivește atât pentru un ceai servit zilnic, cât și pentru o întâlnire cu prietenii.</p>
<h3>Curățare</h3>
<p>Ceainicul se poate spăla în mașina de spălat vase, ceea ce face curățarea după fiecare utilizare mai simplă.</p>
```

#### v2: draft, claude-haiku-5-5, 2477 in / 483 out, 2026-11-17T09:20:00.000Z

- **Title** (44): Ceainic din porțelan alb Atelier Lut, 600 ml
- **Short description** (132): Ceainicul din porțelan alb, glazurat, are capacitate de 600 ml și este potrivit pentru 2–3 căni de ceai. Are capac și mâner lateral.
- **Meta description** (116): Ceainic din porțelan alb Atelier Lut, 600 ml, glazurat, cu capac și mâner lateral. Potrivit pentru 2–3 căni de ceai.
- **Bullets**: “Capacitate de 600 ml, pentru 2–3 căni de ceai” · “Porțelan alb, glazurat” · “Capac și mâner lateral” · “Se poate spăla în mașina de spălat vase”

```html
<p>Ceainicul din porțelan alb de la Atelier Lut are o capacitate de 600 ml, suficientă pentru 2–3 căni de ceai. Este realizat din porțelan alb, cu glazură, iar forma sa simplă se potrivește cu orice fel de masă.</p>
<p>Ceainicul are capac și mâner lateral, astfel încât poți turna ceaiul cu ușurință. Corpul glazurat are o suprafață netedă, ușor de curățat.</p>
<p>Ceainicul se poate spăla în mașina de spălat vase, ceea ce face curățarea după fiecare utilizare mai simplă.</p>
```

### Lingură de lemn pentru gătit, 32 cm (none)

Product data: Lingură de lemn sculptată dintr-o singură bucată, cu coadă lungă și căuș adânc. Lungime 32 cm. Nu zgârie vasele antiaderente. Se spală de mână.

No description (on purpose).

### Miere de salcâm, 500 g (approved)

Product data: Miere de salcâm extrasă la rece, de la o stupină din Dealurile Buzăului. Borcan de sticlă de 500 g cu capac metalic. Culoare deschisă, gust delicat; cristalizează foarte lent. Se păstrează la temperatura camerei, ferită de soare.

#### v1: approved, claude-haiku-5-5, 2495 in / 571 out, 2026-11-16T10:40:00.000Z

- **Title** (37): Miere de salcâm Stupina Poiana, 500 g
- **Short description** (145): Miere de salcâm extrasă la rece, de la o stupină din Dealurile Buzăului, într-un borcan de sticlă de 500 g. Are culoare deschisă și gust delicat.
- **Meta description** (138): Miere de salcâm de la Stupina Poiana, extrasă la rece din Dealurile Buzăului. Borcan de sticlă de 500 g, gust delicat și culoare deschisă.
- **Bullets**: “Extrasă la rece” · “Provine de la o stupină din Dealurile Buzăului” · “Culoare deschisă și gust delicat” · “Cristalizează foarte lent” · “Borcan de sticlă de 500 g cu capac metalic”

```html
<p>Mierea de salcâm de la Stupina Poiana este extrasă la rece, de la o stupină din Dealurile Buzăului. Are o culoare deschisă și un gust delicat, potrivit pentru cei care preferă mierea blândă.</p>
<p>Se livrează într-un borcan de sticlă de 500 g, cu capac metalic. Cristalizează foarte lent, astfel că își păstrează consistența lichidă o perioadă lungă.</p>
<h2>Pentru ce o poți folosi</h2>
<p>Mierea de salcâm poate fi adăugată în ceai, în iaurt sau pe pâine, în funcție de preferințe. Gustul ei delicat se potrivește atât dimineții, cât și desertului.</p>
<h3>Păstrare</h3>
<p>Ține borcanul la temperatura camerei, ferit de soare.</p>
```

### Dulceață de caise, 350 g (approved)

Product data: Dulceață de caise făcută în casă, din caise, zahăr și zeamă de lămâie, fără conservanți. Borcan de 350 g cu capac roșu. După deschidere se păstrează la frigider și se consumă în 3 săptămâni.

#### v1: draft, claude-haiku-5-5, 2477 in / 484 out, 2026-11-16T11:20:00.000Z

- **Title** (37): Dulceață de caise Casa Livezii, 350 g
- **Short description** (105): Dulceață de caise făcută în casă, din caise, zahăr și zeamă de lămâie, fără conservanți. Borcan de 350 g.
- **Meta description** (105): Dulceață de caise făcută în casă, din caise, zahăr și zeamă de lămâie, fără conservanți. Borcan de 350 g.
- **Bullets**: “Făcută în casă, din caise” · “Ingrediente: caise, zahăr și zeamă de lămâie” · “Fără conservanți” · “Borcan de 350 g cu capac roșu” · “După deschidere, se păstrează la frigider și se consumă în 3 săptămâni”

```html
<p>Dulceața de caise Casa Livezii este făcută în casă, din caise, zahăr și zeamă de lămâie. Nu conține conservanți, astfel că ai în față un produs cu ingrediente puține și ușor de recunoscut.</p>
<p>Borcanul are 350 g și capac roșu, potrivit pentru a păstra dulceața la îndemână în cămară. Ai la dispoziție o cantitate care se poate folosi pe parcursul câtorva zile, pentru micul dejun, cu iaurt sau în deserturi.</p>
<p>După deschidere, dulceața se păstrează la frigider și se consumă în 3 săptămâni.</p>
```

#### v2: approved, claude-haiku-5-5, 2477 in / 469 out, 2026-11-17T11:20:00.000Z

- **Title** (37): Dulceață de caise Casa Livezii, 350 g
- **Short description** (105): Dulceață de caise făcută în casă, din caise, zahăr și zeamă de lămâie, fără conservanți. Borcan de 350 g.
- **Meta description** (108): Dulceață de caise făcută în casă, fără conservanți, în borcan de 350 g. Din caise, zahăr și zeamă de lămâie.
- **Bullets**: “Făcută în casă, din caise, zahăr și zeamă de lămâie” · “Fără conservanți” · “Borcan de 350 g cu capac roșu” · “După deschidere se păstrează la frigider și se consumă în 3 săptămâni”

```html
<p>Dulceața de caise Casa Livezii este făcută în casă, din caise, zahăr și zeamă de lămâie. Nu conține conservanți, iar compoziția este simplă, ușor de recunoscut din lista de ingrediente.</p>
<p>Borcanul are 350 g și un capac roșu, potrivit pentru a fi păstrat în cămara ta. Dulceața poate fi folosită pe pâine, în clătite sau alături de iaurt, după gustul tău.</p>
<h3>După deschidere</h3>
<p>Odată deschis, borcanul se păstrează la frigider și se consumă în cel mult 3 săptămâni.</p>
```

### Ciuperci shiitake uscate, 50 g (draft)

Product data: Ciuperci shiitake întregi, uscate, ambalate în pungă reînchidibilă de 50 g. Se hidratează 30 de minute în apă caldă înainte de gătit; apa rămasă se poate folosi la supe și sosuri. A se păstra într-un loc uscat.

#### v1: draft, claude-haiku-5-5, 2498 in / 495 out, 2026-11-16T12:00:00.000Z

- **Title** (43): Ciuperci shiitake uscate Casa Livezii, 50 g
- **Short description** (111): Ciuperci shiitake întregi, uscate, în pungă reînchidibilă de 50 g. Se hidratează în apă caldă înainte de gătit.
- **Meta description** (124): Ciuperci shiitake uscate Casa Livezii, întregi, în pungă reînchidibilă de 50 g. Se hidratează în apă caldă înainte de gătit.
- **Bullets**: “Ciuperci shiitake întregi, uscate” · “Ambalaj de 50 g, reînchidibil” · “Se hidratează în aproximativ 30 de minute în apă caldă” · “Apa rămasă după hidratare poate fi folosită la supe și sosuri”

```html
<p>Ciupercile shiitake uscate Casa Livezii sunt ciuperci întregi, livrate în pungă reînchidibilă de 50 g. Pungița reînchidibilă te ajută să păstrezi restul produsului după ce ai deschis-o.</p>
<p>Înainte de gătit, ciupercile se hidratează aproximativ 30 de minute în apă caldă. După hidratare, le poți folosi în preparatele tale pregătite la plită sau la cuptor.</p>
<p>Apa în care au stat ciupercile poate fi folosită la supe și sosuri, astfel încât să nu o arunci.</p>
```

### Ulei de măsline extravirgin, 500 ml (approved)

Product data: Ulei de măsline extravirgin, presat la rece, din Grecia. Sticlă de 500 ml cu dop de plută. Potrivit pentru salate și gătit la temperaturi moderate. A se păstra la întuneric, la temperatura camerei.

#### v1: approved, claude-haiku-5-5, 2487 in / 456 out, 2026-11-16T12:40:00.000Z

- **Title** (48): Ulei de măsline extravirgin Casa Livezii, 500 ml
- **Short description** (157): Ulei de măsline extravirgin, presat la rece, din Grecia, în sticlă de 500 ml cu dop de plută. Potrivit pentru salate și pentru gătit la temperaturi moderate.
- **Meta description** (106): Ulei de măsline extravirgin Casa Livezii, presat la rece, din Grecia, în sticlă de 500 ml cu dop de plută.
- **Bullets**: “Ulei extravirgin, presat la rece” · “Origine: Grecia” · “Sticlă de 500 ml cu dop de plută” · “Potrivit pentru salate” · “Potrivit pentru gătit la temperaturi moderate”

```html
<p>Uleiul de măsline extravirgin Casa Livezii este presat la rece și provine din Grecia. Sticla de 500 ml are dop de plută și se potrivește atât pentru prepararea salatelor, cât și pentru gătit la temperaturi moderate.</p>
<p>Uleiul are o culoare și o aromă specifice uleiului extravirgin, iar sticla îl ține la îndemână în bucătărie. Pentru ca uleiul să rămână în stare bună, sticla se ține la întuneric, la temperatura camerei.</p>
```

### Săpun natural cu ulei de măsline, 100 g (approved)

Product data: Săpun solid alb, făcut prin procedeul la rece, cu ulei de măsline, ulei de cocos și unt de shea. Fără parfum și fără coloranți. Calup de 100 g. Se păstrează pe o săpunieră care se scurge, ca să țină mai mult.

#### v1: approved, claude-haiku-5-5, 2509 in / 459 out, 2026-11-16T13:20:00.000Z

- **Title** (55): Săpun natural cu ulei de măsline, 100 g, Săpunăria Mică
- **Short description** (146): Săpun solid alb, făcut prin procedeul la rece, cu ulei de măsline, ulei de cocos și unt de shea. Fără parfum și fără coloranți, în calup de 100 g.
- **Meta description** (116): Săpun solid alb făcut la rece, cu ulei de măsline, ulei de cocos și unt de shea. Fără parfum, fără coloranți, 100 g.
- **Bullets**: “Făcut prin procedeul la rece” · “Conține ulei de măsline, ulei de cocos și unt de shea” · “Fără parfum și fără coloranți” · “Calup de 100 g”

```html
<p>Săpunul solid alb din calupul de 100 g este făcut prin procedeul la rece și are în compoziție ulei de măsline, ulei de cocos și unt de shea. Fiind fără parfum și fără coloranți, îți oferă o spumă simplă, fără arome adăugate.</p>
<p>Calupul se potrivește celor care preferă produsele cu o listă scurtă de ingrediente și vor un săpun discret, fără miros adăugat. Ca să se mențină mai mult, este bine să îl lași după utilizare pe o săpunieră care se scurge.</p>
```

### Burete natural din lufa (edited)

Product data: Burete din fructul uscat al plantei lufa, întreg, cu fibrele naturale. Lungime aproximativ 25 cm; se poate tăia în bucăți. Se înmoaie în apă caldă înainte de prima folosire. Se usucă după fiecare utilizare.

#### v1: draft, claude-haiku-5-5, 2489 in / 563 out, 2026-11-16T14:00:00.000Z

- **Title** (43): Burete natural din lufa Casa Livezii, 25 cm
- **Short description** (127): Burete din fructul uscat al plantei lufa, întreg, cu fibre naturale. Are aproximativ 25 cm lungime și poate fi tăiat în bucăți.
- **Meta description** (130): Burete natural din lufa Casa Livezii, realizat din fructul uscat al plantei lufa, cu fibre naturale, de aproximativ 25 cm lungime.
- **Bullets**: “Realizat din fructul uscat al plantei lufa” · “Păstrat întreg, cu fibrele naturale” · “Lungime aproximativ 25 cm” · “Poate fi tăiat în bucăți mai mici” · “Se înmoaie în apă caldă înainte de prima folosire”

```html
<p>Buretele natural din lufa este realizat din fructul uscat al plantei lufa, păstrat întreg, cu fibrele sale naturale. Are aproximativ 25 cm lungime, astfel că poți alege dacă îl folosești așa cum este sau îl tai în bucăți mai mici, potrivite nevoilor tale.</p>
<p>Înainte de prima utilizare, buretele se înmoaie în apă caldă. După fiecare folosire, lasă-l să se usuce, ca să rămână în stare bună.</p>
<p>Fiind un produs din fruct uscat, fiecare burete are forma și fibrele proprii, ceea ce face ca fiecare piesă să fie unică. Este un accesoriu simplu, din materie primă naturală, pe care îl poți integra în rutina ta de îngrijire.</p>
```

#### v2: approved, edited from v1, 2026-11-16T17:00:00.000Z

- **Title** (43): Burete natural din lufa Casa Livezii, 25 cm
- **Short description** (127): Burete din fructul uscat al plantei lufa, întreg, cu fibre naturale. Are aproximativ 25 cm lungime și poate fi tăiat în bucăți.
- **Meta description** (130): Burete natural Casa Livezii, din fructul uscat al plantei lufa, întreg, cu fibre naturale. Are aproximativ 25 cm și se poate tăia.
- **Bullets**: “Realizat din fructul uscat al plantei lufa” · “Păstrat întreg, cu fibrele naturale” · “Lungime aproximativ 25 cm” · “Poate fi tăiat în bucăți mai mici” · “Se înmoaie în apă caldă înainte de prima folosire”

```html
<p>Buretele natural din lufa este realizat din fructul uscat al plantei lufa, păstrat întreg, cu fibrele sale naturale. Are aproximativ 25 cm lungime, astfel că poți alege dacă îl folosești așa cum este sau îl tai în bucăți mai mici.</p>
<p>Înainte de prima utilizare, buretele se înmoaie în apă caldă. După fiecare folosire, lasă-l să se usuce, ca să rămână în stare bună.</p>
<p>Fiind un produs din fruct uscat, fiecare burete are forma și fibrele proprii, ceea ce face ca fiecare piesă să fie unică.</p>
```

### Flori de lavandă uscate, 100 g (draft)

Product data: Flori de lavandă uscate, curățate de tulpini, din cultură proprie de lângă Sibiu. Pungă de hârtie de 100 g. Se folosesc pentru săculeți parfumați în dulap sau în apa de baie.

#### v1: draft, claude-haiku-5-5, 2485 in / 620 out, 2026-11-16T14:40:00.000Z

- **Title** (43): Flori de lavandă uscate Casa Livezii, 100 g
- **Short description** (150): Flori de lavandă uscate, curățate de tulpini, din cultură proprie de lângă Sibiu. Se pot folosi pentru săculeți parfumați în dulap sau în apa de baie.
- **Meta description** (140): Flori de lavandă uscate, curățate de tulpini, din cultură proprie de lângă Sibiu. Pungă de 100 g, pentru săculeți parfumați sau apa de baie.
- **Bullets**: “Flori de lavandă uscate, curățate de tulpini” · “Cultură proprie de lângă Sibiu” · “Ambalaj de 100 g, în pungă de hârtie” · “Potrivite pentru săculeți parfumați în dulap” · “Pot fi folosite și în apa de baie”

```html
<p>Florile de lavandă uscate din acest produs sunt curățate de tulpini, astfel că ai la dispoziție doar florile. Vin din cultură proprie de lângă Sibiu, de la brandul Casa Livezii.</p>
<p>Gramajul este de 100 g, ambalate într-o pungă de hârtie. Ai în față un produs simplu, pe care îl poți adapta la nevoile tale.</p>
<h2>Cum le poți folosi</h2>
<p>Florile de lavandă uscate se potrivesc pentru săculeți parfumați, pe care îi poți pune în dulap, printre haine sau lenjerie. Le poți folosi și în apa de baie, dacă vrei o atmosferă plăcută în timpul relaxării.</p>
<p>Dacă ții la un miros discret și natural, florile uscate de lavandă sunt o alegere potrivită pentru organizarea spațiilor de depozitare din casă.</p>
```

#### v2: draft, claude-haiku-5-5, 2485 in / 565 out, 2026-11-17T14:40:00.000Z

- **Title** (43): Flori de lavandă uscate Casa Livezii, 100 g
- **Short description** (150): Flori de lavandă uscate, curățate de tulpini, din cultură proprie de lângă Sibiu. Se pot folosi pentru săculeți parfumați în dulap sau în apa de baie.
- **Meta description** (135): Flori de lavandă uscate, curățate de tulpini, din cultură proprie de lângă Sibiu. Ambalaj de 100 g, potrivit pentru săculeți parfumați.
- **Bullets**: “Flori de lavandă uscate și curățate de tulpini” · “Provin din cultură proprie, de lângă Sibiu” · “Ambalaj de 100 g, în pungă de hârtie” · “Potrivite pentru săculeți parfumați în dulap” · “Pot fi folosite și în apa de baie”

```html
<p>Florile de lavandă uscate din acest pachet sunt curățate de tulpini și provin din cultură proprie, de lângă Sibiu. Ambalajul este o pungă de hârtie cu 100 g de produs.</p>
<p>Lavanda uscată este potrivită pentru săculeți parfumați, pe care îi poți pune în dulap, printre haine sau lenjerie. Poți folosi florile și în apa de baie, pentru o atmosferă plăcută.</p>
<h2>Despre produs</h2>
<p>Florile sunt uscate și curățate, astfel că ajung gata de folosit, fără pregătiri suplimentare. Din pungă poți umple săculeți de casă sau poți combina florile cu alte ingrediente pe care le alegi tu.</p>
```

### Ulei esențial de pin, 10 ml (none)

Product data: Ulei esențial de pin, distilat cu abur din ace de pin. Flacon de sticlă de 10 ml cu capac înfiletat. Pentru difuzoare de aromă; nu se aplică pe piele nediluat. A se păstra departe de îndemâna copiilor.

No description (on purpose).

### Lumânare albă din ceară de soia, 8 cm (draft)

Product data: Lumânare cilindrică albă din ceară de soia, fără parfum, cu fitil de bumbac. Diametru 8 cm, înălțime 9 cm. Timp de ardere aproximativ 40 de ore. Se aprinde pe o suprafață rezistentă la căldură și nu se lasă nesupravegheată.

#### v1: draft, claude-haiku-5-5, 2515 in / 531 out, 2026-11-16T16:00:00.000Z

- **Title** (51): Lumânare albă din ceară de soia, 8 cm, Casa Livezii
- **Short description** (112): Lumânare cilindrică albă din ceară de soia, fără parfum, cu fitil de bumbac. Are 8 cm diametru și 9 cm înălțime.
- **Meta description** (139): Lumânare albă cilindrică din ceară de soia, fără parfum, cu fitil de bumbac. 8 cm diametru, 9 cm înălțime, aproximativ 40 de ore de ardere.
- **Bullets**: “Ceară de soia, cu fitil de bumbac” · “Fără parfum” · “Formă cilindrică albă, 8 cm diametru și 9 cm înălțime” · “Timp de ardere aproximativ 40 de ore”

```html
<p>Lumânarea albă din ceară de soia are formă cilindrică și un aspect curat, potrivit pentru un decor discret în orice cameră. Este realizată din ceară de soia și are fitil de bumbac.</p>
<p>Lumânarea nu are parfum, așa că nu adaugă miros, ci doar un aspect simplu și luminos. Are 8 cm diametru și 9 cm înălțime, dimensiuni care o fac ușor de așezat pe o masă, un bufet sau un raft.</p>
<p>Timpul de ardere este de aproximativ 40 de ore. Lumânarea este din colecția Casa Livezii și poate fi folosită ca piesă de decor, alături de alte lumânări sau obiecte din casă.</p>
```

### Coș de cumpărături împletit cu mânere (edited)

Product data: Coș de cumpărături împletit manual din frunze de palmier uscate, în formă de sacoșă dreptunghiulară. Două mânere din chingă textilă roșu închis, prinse cu nituri metalice. Dimensiuni 32 × 30 × 12 cm. Se curăță cu o cârpă uscată.

#### v1: draft, claude-haiku-5-5, 2508 in / 545 out, 2026-11-16T16:40:00.000Z

- **Title** (51): Coș de cumpărături împletit Casa Livezii, cu mânere
- **Short description** (136): Coș de cumpărături împletit manual din frunze de palmier uscate, cu două mânere din chingă textilă roșu închis. Măsoară 32 × 30 × 12 cm.
- **Meta description** (131): Coș de cumpărături împletit manual din frunze de palmier uscate, cu două mânere din chingă roșu închis. Dimensiuni 32 × 30 × 12 cm.
- **Bullets**: “Împletit manual din frunze de palmier uscate” · “Formă de sacoșă dreptunghiulară, cu două mânere” · “Mânere din chingă textilă roșu închis, prinse cu nituri metalice” · “Dimensiuni: 32 × 30 × 12 cm” · “Se curăță cu o cârpă uscată”

```html
<p>Coșul de cumpărături din gama Casa Livezii este împletit manual din frunze de palmier uscate și are formă de sacoșă dreptunghiulară. Este un accesoriu practic pentru transportul cumpărăturilor, dar și pentru organizarea prin casă.</p>
<p>Coșul are două mânere din chingă textilă roșu închis, prinse cu nituri metalice. Dimensiunile sunt de 32 × 30 × 12 cm, o mărime potrivită pentru cumpărăturile zilnice.</p>
<h3>Întreținere</h3>
<p>Coșul se curăță cu o cârpă uscată, ceea ce face întreținerea simplă și rapidă.</p>
```

#### v2: approved, edited from v1, 2026-11-16T19:40:00.000Z

- **Title** (51): Coș de cumpărături împletit Casa Livezii, cu mânere
- **Short description** (136): Coș de cumpărături împletit manual din frunze de palmier uscate, cu două mânere din chingă textilă roșu închis. Măsoară 32 × 30 × 12 cm.
- **Meta description** (131): Coș de cumpărături împletit manual din frunze de palmier uscate, cu două mânere din chingă roșu închis. Dimensiuni 32 × 30 × 12 cm.
- **Bullets**: “Împletit manual din frunze de palmier uscate” · “Formă de sacoșă dreptunghiulară, cu două mânere” · “Mânere din chingă textilă roșu închis, prinse cu nituri metalice” · “Dimensiuni: 32 × 30 × 12 cm” · “Se curăță cu o cârpă uscată”

```html
<p>Coșul de cumpărături din gama Casa Livezii este împletit manual din frunze de palmier uscate și are formă de sacoșă dreptunghiulară. Este un accesoriu practic pentru transportul cumpărăturilor.</p>
<p>Coșul are două mânere din chingă textilă roșu închis, prinse cu nituri metalice. Dimensiunile sunt de 32 × 30 × 12 cm, o mărime potrivită pentru cumpărăturile zilnice.</p>
<h3>Întreținere</h3>
<p>Coșul se curăță cu o cârpă uscată, ceea ce face întreținerea simplă și rapidă.</p>
```

### Vază de podea din ceramică pictată, 60 cm (approved)

Product data: Vază înaltă de podea din lut ars, de culoare cărămizie, decorată manual cu motive florale albe. Înălțime 60 cm, gură de 18 cm. Interiorul nu este glazurat: potrivită pentru flori uscate sau crengi decorative, nu pentru apă.

#### v1: approved, claude-haiku-5-5, 2504 in / 637 out, 2026-11-16T17:20:00.000Z

- **Title** (53): Vază de podea din ceramică pictată Atelier Lut, 60 cm
- **Short description** (148): Vază înaltă de podea din lut ars, de culoare cărămizie, decorată manual cu motive florale albe. Potrivită pentru flori uscate sau crengi decorative.
- **Meta description** (137): Vază de podea din ceramică pictată manual, 60 cm, din lut ars cu motive florale albe. Potrivită pentru flori uscate și crengi decorative.
- **Bullets**: “Înălțime de 60 cm și gură de 18 cm” · “Din lut ars, de culoare cărămizie” · “Decorată manual cu motive florale albe” · “Interiorul neglazurat, potrivită pentru flori uscate sau crengi decorative” · “Nu este destinată apei”

```html
<p>Vaza de podea din ceramică pictată Atelier Lut are o înălțime de 60 cm și o gură de 18 cm, ceea ce o face potrivită pentru a aduce un accent vertical într-un colț al camerei sau lângă o fereastră.</p>
<p>Este realizată din lut ars, în culoare cărămizie, și decorată manual cu motive florale albe. Fiecare piesă are o pictură proprie, astfel că detaliile pot diferi ușor de la un exemplar la altul.</p>
<h3>Folosire recomandată</h3>
<p>Interiorul vazei nu este glazurat, așa că este potrivită pentru flori uscate sau crengi decorative. Nu este destinată apei, iar aranjamentele cu flori proaspete nu sunt recomandate în acest model.</p>
<p>Datorită înălțimii și a culorii calde, vaza poate completa un spațiu de living, un hol sau o zonă de lectură, adăugând un detaliu decorativ cu aspect lucrat manual.</p>
```

### Coș pentru pâine cu ștergar (approved)

Product data: Coș oval din răchită împletită manual, cu ștergar alb din bumbac care se scoate și se spală la 40 °C. Dimensiuni 30 × 22 × 10 cm. Potrivit pentru pâine, chifle sau fructe.

#### v1: approved, claude-haiku-5-5, 2479 in / 576 out, 2026-11-16T18:00:00.000Z

- **Title** (40): Coș pentru pâine Casa Livezii cu ștergar
- **Short description** (143): Coș oval din răchită împletită manual, cu ștergar alb din bumbac care se scoate și se spală la 40 °C. Potrivit pentru pâine, chifle sau fructe.
- **Meta description** (136): Coș oval din răchită împletită manual, cu ștergar alb din bumbac detașabil, pentru pâine, chifle sau fructe. Dimensiuni 30 × 22 × 10 cm.
- **Bullets**: “Răchită împletită manual” · “Ștergar alb din bumbac, care se scoate din coș” · “Ștergarul se spală la 40 °C” · “Dimensiuni: 30 × 22 × 10 cm” · “Formă ovală, potrivit pentru pâine, chifle sau fructe”

```html
<p>Coșul oval din răchită împletită manual este gândit pentru pâine, chifle sau fructe. Dimensiunile sale sunt de 30 × 22 × 10 cm, iar forma ovală îl face ușor de așezat pe masă sau pe blat.</p>
<p>Căptușeala din ștergar alb este realizată din bumbac și se scoate ușor din coș, astfel că poți să o speli separat. Ștergarul se spală la 40 °C, ceea ce te ajută să menții curat interiorul coșului.</p>
<p>Împletitura din răchită aduce un aspect natural în bucătărie sau în sufragerie și se potrivește cu decorul rustic. Coșul poate fi folosit atât pentru a ține pâinea proaspătă la vedere, cât și pentru a expune fructele.</p>
```

### Pălărie de vară din paie (draft)

Product data: Pălărie de vară cu boruri largi, împletită din paie de hârtie, în culoare naturală. Bandă textilă cu model în zigzag alb-negru. Circumferință interioară 57 cm. Se păstrează pe o suprafață plană, ca să nu se deformeze borurile.

#### v1: draft, claude-haiku-5-5, 2489 in / 900 out, 2026-11-16T18:40:00.000Z

- **Title** (38): Pălărie de vară din paie, Casa Livezii
- **Short description** (132): Pălărie de vară cu boruri largi, împletită din paie de hârtie, în culoare naturală, cu o bandă textilă cu model în zigzag alb-negru.
- **Meta description** (130): Pălărie de vară cu boruri largi, împletită din paie de hârtie, în culoare naturală, cu bandă textilă cu model în zigzag alb-negru.
- **Bullets**: “Boruri largi pentru umbră pe timp de vară” · “Împletită din paie de hârtie” · “Culoare naturală” · “Bandă textilă cu model în zigzag alb-negru” · “Circumferință interioară de 57 cm”

```html
<p>Pălăria de vară din paie are boruri largi, care îți oferă un plus de umbră pe timp de vară. Este împletită din paie de hârtie și are culoarea naturală a materialului.</p>
<p>Banda textilă din jurul pălăriei are un model în zigzag alb-negru, care adaugă un detaliu vizual contrastant. Circumferința interioară este de 57 cm.</p>
```

### Curea neagră din piele naturală (edited)

Product data: Curea din piele naturală neagră, cu cusătură pe margini și cataramă metalică argintie. Lățime 3,5 cm, lungime 115 cm; se poate scurta. Se întreține cu cremă pentru piele.

#### v1: draft, claude-haiku-5-5, 2468 in / 1414 out, 2026-11-16T19:20:00.000Z

- **Title** (53): Curea neagră din piele naturală, Casa Livezii, 3,5 cm
- **Short description** (153): Curea din piele naturală neagră, cu cusătură pe margini și cataramă metalică argintie. Are 3,5 cm lățime și 115 cm lungime, iar lungimea se poate scurta.
- **Meta description** (140): Curea neagră din piele naturală cu cusătură pe margini și cataramă metalică argintie, 3,5 cm lățime și 115 cm lungime, care se poate scurta.
- **Bullets**: “Piele naturală de culoare neagră” · “Cusătură pe margini” · “Cataramă metalică argintie” · “Lățime de 3,5 cm și lungime de 115 cm” · “Lungimea se poate scurta”

```html
<p>Curea neagră din piele naturală de la Casa Livezii are o croială simplă, potrivită pentru lucrurile de zi cu zi. Culoarea neagră se asortează ușor cu îmbrăcăminte de diferite stiluri.</p>
<p>Cusătura de pe margini îi conturează forma, iar catarama metalică argintie se integrează discret în ansamblu.</p>
<p>Are 3,5 cm lățime și 115 cm lungime. Lungimea se poate scurta, astfel încât să o ajustezi la măsura ta.</p>
<p>Pielea naturală se întreține cu cremă pentru piele.</p>
```

#### v2: approved, edited from v1, 2026-11-16T22:20:00.000Z

- **Title** (53): Curea neagră din piele naturală, Casa Livezii, 3,5 cm
- **Short description** (153): Curea din piele naturală neagră, cu cusătură pe margini și cataramă metalică argintie. Are 3,5 cm lățime și 115 cm lungime, iar lungimea se poate scurta.
- **Meta description** (140): Curea neagră din piele naturală cu cusătură pe margini și cataramă metalică argintie, 3,5 cm lățime și 115 cm lungime, care se poate scurta.
- **Bullets**: “Piele naturală de culoare neagră” · “Cusătură pe margini” · “Cataramă metalică argintie” · “Lățime de 3,5 cm și lungime de 115 cm” · “Lungimea se poate scurta”

```html
<p>Cureaua neagră din piele naturală are 3,5 cm lățime și 115 cm lungime. Lungimea se poate scurta, astfel încât să o ajustezi la măsura ta.</p>
<p>Cusătura de pe margini îi conturează forma, iar catarama metalică argintie se integrează discret în ansamblu.</p>
<p>Pielea naturală se întreține cu cremă pentru piele.</p>
```

### Set 2 batiste din bumbac (draft)

Product data: Set de două batiste din bumbac 100%, de 30 × 30 cm: una albă cu dungi colorate pe margine, una albă cu imprimeu floral maro și turcoaz și margine festonată. Se spală la 60 °C.

#### v1: draft, claude-haiku-5-5, 2471 in / 502 out, 2026-11-16T20:00:00.000Z

- **Title** (49): Set 2 batiste din bumbac Casa Livezii, 30 × 30 cm
- **Short description** (145): Set de două batiste din bumbac 100%, de 30 × 30 cm, cu modele diferite: una cu dungi colorate pe margine, una cu imprimeu floral maro și turcoaz.
- **Meta description** (120): Set 2 batiste din bumbac 100%, de 30 × 30 cm, de la Casa Livezii, cu dungi colorate sau imprimeu floral maro și turcoaz.
- **Bullets**: “Două batiste din bumbac 100%” · “Dimensiuni: 30 × 30 cm” · “Un model cu dungi colorate pe margine” · “Un model cu imprimeu floral maro și turcoaz” · “Margine festonată la una dintre batiste” · “Se spală la 60 °C”

```html
<p>Setul conține două batiste din bumbac 100%, fiecare de 30 × 30 cm. Au o culoare de bază albă, dar modelele diferă, astfel că le poți folosi împreună sau separat.</p>
<h2>Design</h2>
<p>Prima batistă are dungi colorate pe margine, un detaliu discret care îi dă un aspect simplu și curat. A doua are un imprimeu floral în maro și turcoaz și o margine festonată, care adaugă un plus de rafinament.</p>
<h2>Întreținere</h2>
<p>Batistele se spală la 60 °C.</p>
```

### Pămătuf de ras cu mâner negru (none)

Product data: Pămătuf de ras cu fire sintetice moi și mâner negru din rășină. Înălțime 11 cm. Se clătește după folosire și se lasă la uscat cu firele în jos.

No description (on purpose).
