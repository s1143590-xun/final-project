# Taiwan Hybrid vs. EV Carbon & Cost Comparator

An interactive bilingual (Traditional Chinese / English) web application that compares real-world lifecycle carbon emissions (LCA) and Total Cost of Ownership (TCO) across internal combustion (ICE), hybrid (HEV / e:HEV / e-POWER), and battery electric vehicles (BEV) under Taiwan's 2026 electricity grid mix (`0.467 kg CO₂e/kWh`).

## Key Features

- **Personalized Carbon & Energy Calculator**: Adjust annual mileage, ownership horizon, city/highway ratio, charging mix, Taipower EV Time-of-Use (TOU) off-peak scheduling, and Taiwan real-world load modifiers (summer A/C, mountain grades, full passenger load).
- **Full Total Cost of Ownership (TCO)**: Breaks down vehicle depreciation, fuel/electricity costs, annual license & fuel taxes, and maintenance across ICE, HEV, and BEV.
- **Custom Vehicle Input**: Add any custom ICE, HEV, or BEV model with automatic or manual efficiency & battery parameters.
- **7 Taiwan Mainstream Models + 4 Powertrain Topologies**: Interactive energy-flow diagrams for Nissan e-POWER (series), Toyota 5th-Gen THS (power-split), Honda e:HEV (direct-drive clutch), and pure BEV, with step-by-step playback, loss annotations, and side-by-side 2-way comparison.
- **0–200,000 km Lifecycle Carbon Break-Even Curve**: Interactive Chart.js curve with hover scrubber, battery carbon-debt payback tracker, and 2030 clean-grid sensitivity controls.
- **Interactive Literacy & Decision Tools**: 3-question carbon myth quiz, EV greenwashing ad-claim detector, Taiwan 5-brand showroom locator, multi-turn car buying advisor, high-DPI PNG diagnosis report export, and shareable URL state.
- **Bilingual & Presentation-Ready**: Full Traditional Chinese (`index.html`, `slides.html`) and English (`index-en.html`, `slides-en.html`) editions, plus dark gallery and high-contrast light projection modes.

## Project Structure

```text
├── index.html          # Main application (Traditional Chinese)
├── index-en.html       # Main application (English)
├── slides.html         # Interactive keynote deck (Traditional Chinese)
├── slides-en.html      # Interactive keynote deck (English)
├── css/
│   └── style.css       # Styles & responsive layout
├── js/
│   ├── data.js         # Official Taiwan emission factors & vehicle specs
│   ├── calculator.js   # Harmonic mean efficiency, LCA & TCO engine
│   ├── app.js          # UI interactions, charts, advisor & PNG export
│   └── liquid-glass.js # Optical refraction glass effect
└── assets/
    ├── sf-symbols.svg
    └── cars/           # Vehicle studio visuals
```

## Running Locally

No build step or backend is required—pure HTML, CSS, and vanilla JavaScript (with Chart.js loaded via CDN):

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html` (or `/index-en.html`).

## Deploying to GitHub Pages

1. Push the contents of this folder to a GitHub repository.
2. Go to **Settings → Pages → Build and deployment**.
3. Select **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.

## Data Sources & Image Credits

- **Taiwan Power Company (Taipower)**: Grid electricity emission factor (`0.467 kg CO₂e/kWh` 2026 baseline) and EV Time-of-Use tariff structure.
- **Ministry of Environment (MOENV, Taiwan)**: Motor gasoline emission factor (`2.263 kg CO₂e/L`).
- **Bureau of Energy (MOEA, Taiwan)**: Vehicle Fuel Economy Guide city/highway efficiency ratings.
- **IEA / ICCT**: Traction battery cradle-to-gate manufacturing carbon footprint (`75–90 kg CO₂e/kWh`).
- **Luxgen n7 photo**: Adapted from Wikimedia Commons (`File:Luxgen_n7_007.jpg`, CC0 Public Domain).
