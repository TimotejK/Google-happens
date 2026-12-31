# Gugl se zgodi: Slovenija 2026 — Spletna igra za tablico

Statična spletna različica družabne igre **Gugl se zgodi** (osnovane na pravilih *Shit Happens*), zasnovana za **tablico na sredini mize**, okoli katere sedijo igralci (2–8 igralcev). Pripravljena je za neposredno gostovanje na **GitHub Pages** brez zalednega strežnika ali zunanjih odvisnosti.

## Kaj ponuja

- **Krožna postavitev igralcev okoli kupčka:** vsak igralec vidi svojo urejeno lestvico od **#1** (levo) do **#100** (desno).
- **Način mize (obrnjeno k robu):** lestvice in aktivna karta na sredini se samodejno zasukajo proti igralcu na vrsti — preklopiš lahko kadarkoli s klikom na gumb **🧭 Način mize** (za igranje na prenosniku ali TV-ju).
- **Tapni kupček & ugibaj:** na sredini klikneš kupček → prikaže se iskalni termin z unikatno SVG ilustracijo (rang ostane skrit: `#???`). Nato igralec na vrsti klikne enega izmed žarečih gumbov **`+`** v svoji lestvici.
- **Pravilo kraje (Naprej):** če igralec zgreši, rang ostane skrit in lahko naslednji igralec v smeri urinega kazalca poskusi isto karto umestiti v svojo lestvico (ali pritisne **Naprej →**).
- **Povečani pregled lestvice:** klik na katero koli lestvico odpre celoten galerijo kart tega igralca (s polnimi opisi, rangi in SVG grafikami) ter možnostjo vstavljanja neposredno iz povečanega pogleda!
- **Animacije & zvok:** 3D obračanje kart, leteče karte ob deljenju in pravilnem odgovoru, konfeti ob zmagi ter sintetizirani zvočni učinki (Web Audio API, brez dodatnih datotek).

## Lokalni zagon

Ker so vsi podatki in 100 SVG ilustracij zapakirani v `data.js`, stran deluje celo brez strežnika:

```bash
open index.html
```

ali s kratkim lokalnim strežnikom:

```bash
cd "Gugl-Se-Zgodi-2026-Web"
python3 -m http.server 8000
# Odpri http://localhost:8000
```

## Gostovanje na GitHub Pages

1. Naloži vsebino mape `Gugl-Se-Zgodi-2026-Web` v svoj GitHub repozitorij (datoteka `.nojekyll` je že priložena).
2. V repozitoriju odpri **Settings → Pages**.
3. Pod **Build and deployment** izberi **Deploy from a branch**, nato `main` in `/` (ali ustrezno mapo).
4. Čez minuto bo igra na voljo na `https://<tvoje-ime>.github.io/<repo>/`.

## Posodobitev podatkov iz CSV

Igra uporablja enak seznam Top 100 slovenskih iskanj in enake SVG ilustracije kot print & play različica v `../Gugl-Se-Zgodi-2026/`. Če urediš `top_100_slo_google_2026.csv`, osveži `data.js` z:

```bash
python3 build_data.py
```
