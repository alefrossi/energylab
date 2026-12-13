# ENERGYLAB – Digitalni blizanac zgrade

Interaktivni inženjerski demo: stambena zgrada P+4 (20 stanova) priključena na daljinsko grijanje.
3D prozirna zgrada, animirani tok vode (stvarna brzina iz hidrauličkog proračuna), radijatori,
kriva grijanja, editor izolacije i prozora, alarmi, ekonomija sanacije. Sve na bosanskom, radi lokalno.

**Web demo:** https://alefrossi.github.io/energylab/

## Pokretanje (Windows)

```bash
npm install
npm run dev      # razvoj: Vite + Electron sa hot-reload
npm start        # build + desktop aplikacija
npm run web      # samo u pregledniku: http://localhost:5173
```

Ako `npm install` ne raspakuje Electron (greška „Electron failed to install correctly“):
`node node_modules/electron/install.js`

## Struktura
- `src/engine/` – proračuni (omotač, radijatori EN 442, Darcy-Weisbach, kriva grijanja, simulacija, alarmi, asistent)
- `src/scene/` – Three.js / React Three Fiber scena (proceduralna zgrada, shader toka)
- `src/ui/` – paneli i kontrole
- `DESIGN.md` – kompletan dizajn dokument i proračunski modeli

Vrijednosti označene **DEMO** (cijene, stepen-dani, primarna kriva Toplana…) treba zamijeniti stvarnim podacima Toplana Sarajevo.
