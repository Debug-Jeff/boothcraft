# BoothCraft — 3D Modular Space & Studio Planner

A browser-based dual-viewport 3D CAD massing & PBR space planner for designing small modular spaces—container cafés, makerspace fabrication pods, campus exhibition pavilions, and small-plot studios.

## What Works Live
- **Interactive CAD Sculpting (Left Viewport):** Extrude, setback, split, inset, or carve any exposed face directly in 3D with floor-height snapping and full undo/redo (`Ctrl+Z` / `Ctrl+Y`).
- **Real-Time PBR Preview (Right Viewport):** Synchronized WebGPU (with automatic WebGL2 fallback) material visualizer with Limestone/Plaster, Brick Loft, and Timber/Travertine finishes + Daylight, Golden Hour, and Twilight HDRI lighting.
- **Modular Space Presets:** One-click starter layouts for *Container Café*, *Makerspace Pod*, *Expo Pavilion*, and *Courtyard Studio*.
- **Space Spec & Rough Build Estimator:** Live footprint, gross floor area, exterior facade area, volume, and planning cost range with **KES / USD** toggle.
- **Export & Local Persistence:** Download a live PNG viewport snapshot, export/import `.json` layout files, and automatic `localStorage` persistence.

## Tech Stack
React 19 · TypeScript · Vite · Three.js (WebGPU / TSL / WebGL2)

## Run Locally
```bash
npm install
npm run dev
```

## Deploy (Free Tier — Zero Backend)
Deploy directly to **Vercel** or **Cloudflare Pages** (`npm run build`, output directory `dist`).

## License & Credits
MIT License. See [LICENSE](./LICENSE). Built on top of an MIT-licensed Three.js procedural building/massing kernel (original copyright retained in `LICENSE`).
