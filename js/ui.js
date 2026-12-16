/**
 * Numora — UI Rendering, Formatting & SVG Chart Helpers
 */
(function (global) {
  "use strict";

  const numberFormatter2 = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function getCurrencyMeta(code) {
    const currencies = global.Numora && global.Numora.Finance ? global.Numora.Finance.CURRENCIES : {};
    return currencies[code] || { code: "LKR", symbol: "LKR", prefix: "LKR " };
  }

  function formatCurrency(value, currencyCode) {
    if (!Number.isFinite(value)) return "—";
    const meta = getCurrencyMeta(currencyCode);
    const absFormatted = numberFormatter2.format(Math.abs(value));
    return value < 0 ? `-${meta.prefix}${absFormatted}` : `${meta.prefix}${absFormatted}`;
  }

  function formatNumber(value, maxDecimals = 4) {
    if (!Number.isFinite(value)) return "—";
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: maxDecimals
    }).format(value);
  }

  function formatCompactValue(value, currencyCode) {
    if (!Number.isFinite(value)) return "0";
    const meta = getCurrencyMeta(currencyCode);
    const prefix = meta.symbol === "LKR" ? "" : meta.symbol;
    const abs = Math.abs(value);
    if (abs >= 1e9) return `${prefix}${(value / 1e9).toFixed(1)}B`;
    if (abs >= 1e6) return `${prefix}${(value / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${prefix}${(value / 1e3).toFixed(0)}k`;
    return `${prefix}${Math.round(value)}`;
  }

  function setFieldError(inputEl, errorEl, message) {
    if (!inputEl || !errorEl) return;
    if (message) {
      inputEl.classList.add("is-invalid");
      inputEl.setAttribute("aria-invalid", "true");
      errorEl.textContent = message;
    } else {
      inputEl.classList.remove("is-invalid");
      inputEl.removeAttribute("aria-invalid");
      errorEl.textContent = "";
    }
  }

  function clearBanner(bannerEl) {
    if (!bannerEl) return;
    bannerEl.hidden = true;
    bannerEl.textContent = "";
  }

  function showBanner(bannerEl, message) {
    if (!bannerEl) return;
    bannerEl.textContent = message;
    bannerEl.hidden = false;
  }

  async function copyTextWithFeedback(buttonEl, text, copiedLabel, getRestoreLabel) {
    if (!buttonEl || !text) return;
    let copied = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (err) {
        copied = false;
      }
    }

    if (!copied) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand("copy");
      } catch (err) {
        copied = false;
      }
      document.body.removeChild(textarea);
    }

    if (copied) {
      buttonEl.textContent = copiedLabel || "Copied!";
      buttonEl.classList.add("is-copied");
      clearTimeout(buttonEl._copyTimer);
      buttonEl._copyTimer = setTimeout(() => {
        buttonEl.textContent =
          typeof getRestoreLabel === "function" ? getRestoreLabel() : getRestoreLabel || "Copy Summary";
        buttonEl.classList.remove("is-copied");
      }, 2000);
    }
  }

  /**
   * Renders an accessible SVG Donut chart comparing Principal vs. Total Interest.
   */
  function renderPrincipalInterestDonut(container, principal, totalInterest, centerLabel) {
    if (!container) return;
    const total = principal + totalInterest;
    const principalShare = total > 0 ? principal / total : 1;
    const interestShare = total > 0 ? totalInterest / total : 0;

    const size = 152;
    const stroke = 20;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;

    const principalArc = circumference * principalShare;
    const interestArc = circumference * interestShare;
    const principalPct = Math.round(principalShare * 100);
    const labelText = centerLabel || "Principal";

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${labelText} ${principalPct}%">
        <circle
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          fill="none"
          stroke="#e2e8f0"
          stroke-width="${stroke}"
        />
        ${
          interestArc > 0.01
            ? `<circle
                cx="${size / 2}"
                cy="${size / 2}"
                r="${radius}"
                fill="none"
                stroke="#d97706"
                stroke-width="${stroke}"
                stroke-dasharray="${circumference}"
                stroke-dashoffset="0"
                transform="rotate(-90 ${size / 2} ${size / 2})"
              />`
            : ""
        }
        <circle
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          fill="none"
          stroke="#0f766e"
          stroke-width="${stroke}"
          stroke-dasharray="${principalArc} ${circumference}"
          stroke-dashoffset="0"
          transform="rotate(-90 ${size / 2} ${size / 2})"
        />
        <text x="50%" y="47%" text-anchor="middle" font-size="20" font-weight="700" fill="#0f172a">
          ${principalPct}%
        </text>
        <text x="50%" y="62%" text-anchor="middle" font-size="10.5" font-weight="600" fill="#64748b">
          ${labelText}
        </text>
      </svg>
    `;
  }

  /**
   * Renders a responsive SVG stacked bar chart for Compound Growth over time.
   */
  function renderCompoundGrowthChart(container, yearlyRows, currencyCode, i18nLabels) {
    if (!container) return;
    if (!yearlyRows || yearlyRows.length === 0) {
      container.innerHTML = "";
      return;
    }

    const labels = i18nLabels || {
      contrib: "Contributions",
      interest: "Interest",
      total: "Total",
      formatPeriod: (row) => row.label
    };

    const width = 640;
    const height = 250;
    const padLeft = 58;
    const padRight = 16;
    const padTop = 18;
    const padBottom = 34;

    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(
      1,
      ...yearlyRows.map((row) => row.endingBalance)
    );

    const tickCount = 4;
    let gridSvg = "";
    for (let i = 0; i <= tickCount; i++) {
      const ratio = i / tickCount;
      const y = padTop + plotH - ratio * plotH;
      const tickVal = maxVal * ratio;
      gridSvg += `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3 3" />
        <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#64748b">
          ${formatCompactValue(tickVal, currencyCode)}
        </text>
      `;
    }

    const count = yearlyRows.length;
    const slotW = plotW / count;
    const barW = Math.max(4, Math.min(34, slotW * 0.66));
    const labelEvery = count > 24 ? 5 : count > 14 ? 2 : 1;

    let barsSvg = "";
    for (let i = 0; i < count; i++) {
      const row = yearlyRows[i];
      const contribH = (row.cumulativeContributions / maxVal) * plotH;
      const interestH = (row.cumulativeInterest / maxVal) * plotH;
      const x = padLeft + i * slotW + (slotW - barW) / 2;

      const contribY = padTop + plotH - contribH;
      const interestY = contribY - interestH;

      const periodName = labels.formatPeriod(row);
      const tooltip = `${periodName} | ${labels.contrib}: ${formatCurrency(row.cumulativeContributions, currencyCode)} | ${labels.interest}: ${formatCurrency(row.cumulativeInterest, currencyCode)} | ${labels.total}: ${formatCurrency(row.endingBalance, currencyCode)}`;

      barsSvg += `
        <g>
          <title>${tooltip}</title>
          <rect x="${x.toFixed(1)}" y="${contribY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, contribH).toFixed(1)}" fill="#0f766e" rx="1.5" />
          ${
            interestH > 0.5
              ? `<rect x="${x.toFixed(1)}" y="${interestY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, interestH).toFixed(1)}" fill="#d97706" rx="1.5" />`
              : ""
          }
        </g>
      `;

      const showLabel = i === 0 || i === count - 1 || (i + 1) % labelEvery === 0;
      if (showLabel) {
        const shortLabel = row.monthsInPeriod && row.monthsInPeriod < 12 ? `${row.period}*` : `Y${row.period}`;
        barsSvg += `
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="11" fill="#475569">
            ${shortLabel}
          </text>
        `;
      }
    }

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Compound growth stacked bar chart">
        ${gridSvg}
        <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="#cbd5e1" />
        ${barsSvg}
      </svg>
    `;
  }

  global.Numora = global.Numora || {};
  global.Numora.UI = {
    formatCurrency,
    formatNumber,
    setFieldError,
    clearBanner,
    showBanner,
    copyTextWithFeedback,
    renderPrincipalInterestDonut,
    renderCompoundGrowthChart
  };
  global.ISMF = global.Numora;
})(window);
