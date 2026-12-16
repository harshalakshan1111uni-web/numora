# Numora — Finance, Stats & Study Tools

A fast, client-side quantitative finance, statistics, and study web application built for Industrial Statistics & Mathematical Finance students, quantitative learners, and everyday personal finance calculations—with built-in multi-language support (**English | සිංහල | தமிழ்**).

Built with clean HTML5, CSS3, and modular vanilla JavaScript—no build step, framework, or database required.

## Folder Structure

```text
ismf calc hub/
├── index.html          # Semantic HTML5 markup & 4-tab layout
├── styles.css          # Responsive design system (375px / 768px / 1280px+)
├── js/
│   ├── translations.js # EN / SI / TA translation dictionary & Numora.I18n helper
│   ├── finance.js      # Pure EMI amortization & compound growth calculations
│   ├── stats.js        # Pure descriptive statistics & sample size estimator
│   ├── ui.js           # Formatting, validation helpers, clipboard & SVG charts
│   └── app.js          # Tab routing, language switcher, event wiring & config
└── README.md           # Project guide & deployment instructions
```

## Implemented Tools & Features

1. **Loan / EMI & Amortization (`#loan-emi`)**
   - Uses $EMI = P \cdot \frac{r(1+r)^n}{(1+r)^n - 1}$ where $r = \frac{R}{12 \times 100}$.
   - Handles $0\%$ interest safely using $EMI = P / n$.
   - Settles floating-point remainder on the final installment so the ending balance is always exactly zero.
2. **Compound Interest & Savings Goal (`#compound-goal`)**
   - Simulates monthly periods using the effective monthly rate $r_m = (1 + R/m)^{m/12} - 1$ for Monthly ($m=12$), Quarterly ($m=4$), or Annual ($m=1$) compounding.
   - Supports fractional years (e.g., `2.5` years) and both Monthly and Yearly recurring deposits.
3. **Statistics Quick Calculator (`#stats-calculator`)**
   - **Descriptive Stats:** Parses comma-, space-, or newline-separated datasets, validates non-numeric tokens and `< 2` observation cases, and computes $n$, mean, median, min, max, range, sample variance/SD ($n - 1$), and population variance/SD ($n$).
   - **Sample Size Estimator:** Computes $n = \lceil (z \cdot \sigma / E)^2 \rceil$ for 90%, 95%, and 99% confidence levels.
4. **Notes, Templates & Contact (`#notes-templates`)**
   - Reference formula cards, 3 monetization-ready template cards, and a validated freelance/consulting inquiry form.
5. **Multi-Language Switcher (`English | සිංහල | தமிழ்`)**
   - Live client-side switching with `localStorage` persistence and `js/translations.js` dictionary.

## Expanding the App

- **Add a new language or UI text:** Add matching keys in `js/translations.js` under `TRANSLATIONS` and bind HTML elements with `data-i18n="key"`.
- **Add a new calculator:** Create a pure calculation module in `js/` (like `js/finance.js` or `js/stats.js`), add a tab panel in `index.html`, and wire it in `js/app.js`.
- **Configure store links & contact form:** Edit `APP_CONFIG` in `js/app.js` to add your Gumroad / Lemon Squeezy URLs and `formspreeEndpoint`.

## Running Locally & Deploying

- **Run locally:** Open `index.html` directly in any modern browser, or serve with `npx serve .` or `python -m http.server 8080`.
- **Deploy to GitHub Pages / Netlify / Vercel:** Upload or connect the repository root; no build command is needed (publish directory: `.`).

> **Disclaimer:** All calculators and formulas are provided for educational and informational calculation purposes only and do not constitute regulated financial, investment, tax, or legal advice.
