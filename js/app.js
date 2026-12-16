/**
 * Numora — Application Controller, Language Switcher & Event Wiring
 *
 * MODULAR ARCHITECTURE:
 * - js/translations.js -> Numora.Translations & Numora.I18n (EN / SI / TA strings)
 * - js/finance.js      -> Numora.Finance (pure EMI & Compound Growth math)
 * - js/stats.js        -> Numora.Stats (pure descriptive stats & sample size math)
 * - js/ui.js           -> Numora.UI (formatting, validation, clipboard & SVG charts)
 * - js/app.js          -> Controller wiring forms, tabs, i18n, and modal together
 */
(function (global) {
  "use strict";

  const STORAGE_LANG_KEY = "numora_lang";

  /**
   * Monetization & Contact Integration Config
   * Replace placeholder URLs with your live Gumroad / Lemon Squeezy / Formspree links.
   */
  const APP_CONFIG = {
    formspreeEndpoint: "", // e.g., "https://formspree.io/f/yourFormId"
    templates: {
      "loan-tracker": {
        badgeKey: "tpl1_badge",
        titleKey: "tpl1_title",
        priceKey: "tpl1_price",
        descKey: "tpl1_desc",
        featureKeys: ["tpl1_f1", "tpl1_f2", "tpl1_f3"],
        checkoutUrl: "https://gumroad.com/"
      },
      "wealth-planner": {
        badgeKey: "tpl2_badge",
        titleKey: "tpl2_title",
        priceKey: "tpl2_price",
        descKey: "tpl2_desc",
        featureKeys: ["tpl2_f1", "tpl2_f2", "tpl2_f3"],
        checkoutUrl: "https://gumroad.com/"
      },
      "stats-workbook": {
        badgeKey: "tpl3_badge",
        titleKey: "tpl3_title",
        priceKey: "tpl3_price",
        descKey: "tpl3_desc",
        featureKeys: ["tpl3_f1", "tpl3_f2", "tpl3_f3"],
        checkoutUrl: "https://gumroad.com/"
      }
    }
  };

  const VALID_TABS = [
    "loan-emi",
    "compound-goal",
    "stats-calculator",
    "notes-templates"
  ];

  const SUBSECTION_TO_TAB = {
    "formulas-section": "notes-templates",
    "templates-section": "notes-templates",
    "contact-section": "notes-templates"
  };

  document.addEventListener("DOMContentLoaded", function () {
    const { Finance, Stats, UI, I18n } = global.Numora;

    function t(key, params) {
      return I18n.t(key, params);
    }

    function translateError(err) {
      if (!err) return "";
      if (typeof err === "string") return err;
      return err.key ? t(err.key, err.params) : err.message || "";
    }

    // Set dynamic copyright year
    const yearEl = document.getElementById("current-year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    // =========================================================================
    // 1. Navigation & Tab Switching
    // =========================================================================
    const navToggle = document.getElementById("nav-toggle");
    const primaryNav = document.getElementById("primary-nav");
    const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
    const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));

    function closeMobileMenu() {
      if (!navToggle || !primaryNav) return;
      primaryNav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    }

    if (navToggle && primaryNav) {
      navToggle.addEventListener("click", function () {
        const isOpen = primaryNav.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
      });
    }

    function activateTab(tabId, options = {}) {
      const targetTab = VALID_TABS.includes(tabId) ? tabId : "loan-emi";
      const { updateHash = true, scrollTargetId = null, focusTab = false } = options;

      tabButtons.forEach((btn) => {
        const isSelected = btn.dataset.tab === targetTab;
        btn.classList.toggle("is-active", isSelected);
        btn.setAttribute("aria-selected", String(isSelected));
        btn.setAttribute("tabindex", isSelected ? "0" : "-1");
        if (isSelected && focusTab) {
          btn.focus();
        }
      });

      tabPanels.forEach((panel) => {
        const isActive = panel.id === `panel-${targetTab}`;
        panel.classList.toggle("is-active", isActive);
        panel.hidden = !isActive;
      });

      if (updateHash) {
        const desiredHash = scrollTargetId ? `#${scrollTargetId}` : `#${targetTab}`;
        if (window.location.hash !== desiredHash) {
          history.replaceState(null, "", desiredHash);
        }
      }

      closeMobileMenu();

      if (scrollTargetId) {
        const targetEl = document.getElementById(scrollTargetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }

    tabButtons.forEach((btn, idx) => {
      btn.addEventListener("click", function () {
        activateTab(btn.dataset.tab);
      });

      btn.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const dir = e.key === "ArrowRight" ? 1 : -1;
          const nextIdx = (idx + dir + tabButtons.length) % tabButtons.length;
          activateTab(tabButtons[nextIdx].dataset.tab, { focusTab: true });
        }
      });
    });

    document.querySelectorAll("[data-tab-target]").forEach((link) => {
      link.addEventListener("click", function (e) {
        e.preventDefault();
        const tabId = link.getAttribute("data-tab-target");
        const scrollId = link.getAttribute("data-scroll-target");
        activateTab(tabId, { scrollTargetId: scrollId || null });
      });
    });

    function syncTabFromHash() {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) {
        activateTab("loan-emi", { updateHash: false });
        return;
      }
      if (VALID_TABS.includes(hash)) {
        activateTab(hash, { updateHash: false });
      } else if (SUBSECTION_TO_TAB[hash]) {
        activateTab(SUBSECTION_TO_TAB[hash], {
          updateHash: false,
          scrollTargetId: hash
        });
      }
    }

    window.addEventListener("hashchange", syncTabFromHash);
    syncTabFromHash();

    // =========================================================================
    // 2. Tool A: Loan / EMI & Amortization Calculator
    // =========================================================================
    const emiState = {
      tenureUnit: "years",
      scheduleView: "first12",
      tableExpanded: true,
      lastResult: null,
      currency: "LKR"
    };

    const emiForm = document.getElementById("emi-form");
    const emiCurrencyEl = document.getElementById("emi-currency");
    const emiPrincipalEl = document.getElementById("emi-principal");
    const emiRateEl = document.getElementById("emi-rate");
    const emiTenureEl = document.getElementById("emi-tenure");
    const emiTenureUnitLabel = document.getElementById("emi-tenure-unit-label");
    const emiMonthsPreview = document.getElementById("emi-months-preview");
    const emiPrincipalErr = document.getElementById("emi-principal-error");
    const emiRateErr = document.getElementById("emi-rate-error");
    const emiTenureErr = document.getElementById("emi-tenure-error");
    const emiFormBanner = document.getElementById("emi-form-error");
    const emiUnitBtns = Array.from(document.querySelectorAll("[data-tenure-unit]"));
    const emiResetBtn = document.getElementById("emi-reset-btn");
    const emiCopyBtn = document.getElementById("emi-copy-btn");

    const emiView12Btn = document.getElementById("emi-view-12");
    const emiViewFullBtn = document.getElementById("emi-view-full");
    const emiToggleTableBtn = document.getElementById("emi-toggle-table");
    const emiTableWrap = document.getElementById("emi-table-wrap");
    const emiScheduleBody = document.getElementById("emi-schedule-body");
    const emiScheduleSubtitle = document.getElementById("emi-schedule-subtitle");

    function updateCurrencyLabels(scope, code) {
      const meta = Finance.CURRENCIES[code] || Finance.CURRENCIES.LKR;
      document.querySelectorAll(`[data-currency-symbol="${scope}"]`).forEach((el) => {
        el.textContent = meta.symbol;
      });
    }

    function updateTenurePreview() {
      const val = Number(emiTenureEl.value);
      if (!Number.isFinite(val) || val <= 0) {
        emiMonthsPreview.textContent = "—";
        return;
      }
      const months = emiState.tenureUnit === "years" ? Math.round(val * 12) : Math.round(val);
      emiMonthsPreview.textContent = String(months);
    }

    function renderEmiSchedule() {
      const data = emiState.lastResult;
      if (!data) {
        emiScheduleBody.innerHTML = "";
        emiScheduleSubtitle.textContent = t("emi_schedule_empty");
        return;
      }

      const totalRows = data.schedule.length;
      const rows =
        emiState.scheduleView === "first12"
          ? data.schedule.slice(0, 12)
          : data.schedule;

      const c = emiState.currency;
      const fragment = document.createDocumentFragment();

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${t("month_row_label", { m: r.month })}</td>
          <td>${UI.formatCurrency(r.payment, c)}</td>
          <td>${UI.formatCurrency(r.principalComponent, c)}</td>
          <td>${UI.formatCurrency(r.interestComponent, c)}</td>
          <td>${UI.formatCurrency(r.remainingBalance, c)}</td>
        `;
        fragment.appendChild(tr);
      }

      emiScheduleBody.innerHTML = "";
      emiScheduleBody.appendChild(fragment);

      if (emiState.scheduleView === "first12" && totalRows > 12) {
        emiScheduleSubtitle.textContent = t("emi_schedule_showing_12", { total: totalRows });
      } else {
        emiScheduleSubtitle.textContent = t("emi_schedule_showing_all", { total: totalRows });
      }
    }

    function clearEmiResults() {
      emiState.lastResult = null;
      document.getElementById("emi-result-monthly").textContent = "—";
      document.getElementById("emi-result-interest").textContent = "—";
      document.getElementById("emi-result-total").textContent = "—";
      document.getElementById("emi-result-months-sub").textContent = t("waiting_input");
      document.getElementById("emi-result-interest-pct").textContent = "—";
      document.getElementById("emi-legend-principal").textContent = "—";
      document.getElementById("emi-legend-interest").textContent = "—";
      document.getElementById("emi-legend-principal-pct").textContent = "—";
      document.getElementById("emi-legend-interest-pct").textContent = "—";
      document.getElementById("emi-rate-note").textContent = "";
      renderEmiSchedule();
    }

    function runEmiCalculation() {
      emiState.currency = emiCurrencyEl.value;
      updateCurrencyLabels("emi", emiState.currency);
      updateTenurePreview();
      emiTenureUnitLabel.textContent =
        emiState.tenureUnit === "years" ? t("unit_years") : t("unit_months");

      UI.setFieldError(emiPrincipalEl, emiPrincipalErr, "");
      UI.setFieldError(emiRateEl, emiRateErr, "");
      UI.setFieldError(emiTenureEl, emiTenureErr, "");
      UI.clearBanner(emiFormBanner);

      const res = Finance.calculateEMI({
        principal: emiPrincipalEl.value,
        annualRate: emiRateEl.value,
        tenureValue: emiTenureEl.value,
        tenureUnit: emiState.tenureUnit
      });

      if (!res.ok) {
        if (res.errors.principal) UI.setFieldError(emiPrincipalEl, emiPrincipalErr, translateError(res.errors.principal));
        if (res.errors.rate) UI.setFieldError(emiRateEl, emiRateErr, translateError(res.errors.rate));
        if (res.errors.tenure) UI.setFieldError(emiTenureEl, emiTenureErr, translateError(res.errors.tenure));
        if (res.errors.form) UI.showBanner(emiFormBanner, translateError(res.errors.form));
        clearEmiResults();
        return;
      }

      const d = res.data;
      const c = emiState.currency;
      emiState.lastResult = d;

      const principalPct = d.totalPayable > 0 ? (d.principal / d.totalPayable) * 100 : 100;
      const interestPct = Math.max(0, 100 - principalPct);
      const unitWord =
        d.totalMonths === 1 ? t("emi_installment_singular") : t("emi_installment_plural");

      document.getElementById("emi-result-monthly").textContent = UI.formatCurrency(d.emi, c);
      document.getElementById("emi-result-months-sub").textContent = t("emi_months_sub", {
        n: d.totalMonths,
        unit: unitWord
      });
      document.getElementById("emi-result-interest").textContent = UI.formatCurrency(d.totalInterest, c);
      document.getElementById("emi-result-interest-pct").textContent = t("emi_interest_pct_sub", {
        pct: interestPct.toFixed(1)
      });
      document.getElementById("emi-result-total").textContent = UI.formatCurrency(d.totalPayable, c);

      document.getElementById("emi-legend-principal").textContent = UI.formatCurrency(d.principal, c);
      document.getElementById("emi-legend-interest").textContent = UI.formatCurrency(d.totalInterest, c);
      document.getElementById("emi-legend-principal-pct").textContent = `${principalPct.toFixed(1)}%`;
      document.getElementById("emi-legend-interest-pct").textContent = `${interestPct.toFixed(1)}%`;

      document.getElementById("emi-bar-principal").style.width = `${principalPct.toFixed(2)}%`;
      document.getElementById("emi-bar-interest").style.width = `${interestPct.toFixed(2)}%`;
      document.getElementById("emi-rate-note").textContent =
        d.annualRate === 0
          ? t("emi_rate_zero_note")
          : t("emi_rate_monthly_note", { rate: (d.monthlyRate * 100).toFixed(4) });

      UI.renderPrincipalInterestDonut(
        document.getElementById("emi-donut-container"),
        d.principal,
        d.totalInterest,
        t("emi_legend_principal").split(" ")[0]
      );

      renderEmiSchedule();
    }

    emiUnitBtns.forEach((btn) => {
      btn.addEventListener("click", function () {
        const nextUnit = btn.dataset.tenureUnit;
        if (nextUnit === emiState.tenureUnit) return;

        const currentVal = Number(emiTenureEl.value);
        if (Number.isFinite(currentVal) && currentVal > 0) {
          if (nextUnit === "months") {
            emiTenureEl.value = String(Math.round(currentVal * 12));
            emiTenureEl.step = "1";
          } else {
            const yrs = Number((currentVal / 12).toFixed(2));
            emiTenureEl.value = String(yrs);
            emiTenureEl.step = "any";
          }
        }

        emiState.tenureUnit = nextUnit;
        emiUnitBtns.forEach((b) => {
          const active = b.dataset.tenureUnit === nextUnit;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });

        runEmiCalculation();
      });
    });

    emiForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runEmiCalculation();
    });

    [emiCurrencyEl, emiPrincipalEl, emiRateEl, emiTenureEl].forEach((el) => {
      el.addEventListener("input", runEmiCalculation);
      el.addEventListener("change", runEmiCalculation);
    });

    emiResetBtn.addEventListener("click", function () {
      emiCurrencyEl.value = "LKR";
      emiPrincipalEl.value = "1500000";
      emiRateEl.value = "11.5";
      emiState.tenureUnit = "years";
      emiTenureEl.value = "5";
      emiTenureEl.step = "any";
      emiUnitBtns.forEach((b) => {
        const active = b.dataset.tenureUnit === "years";
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      runEmiCalculation();
    });

    emiCopyBtn.addEventListener("click", function () {
      const d = emiState.lastResult;
      if (!d) return;
      const c = emiState.currency;
      const summary = [
        `${t("brand_name")} — ${t("emi_title")}`,
        `${t("emi_principal_label")}: ${UI.formatCurrency(d.principal, c)}`,
        `${t("emi_rate_label")}: ${d.annualRate}%`,
        `${t("emi_tenure_label")}: ${d.totalMonths} ${t("unit_months")}`,
        `${t("emi_kpi_monthly")}: ${UI.formatCurrency(d.emi, c)}`,
        `${t("emi_kpi_interest")}: ${UI.formatCurrency(d.totalInterest, c)}`,
        `${t("emi_kpi_total")}: ${UI.formatCurrency(d.totalPayable, c)}`
      ].join("\n");
      UI.copyTextWithFeedback(emiCopyBtn, summary, t("btn_copied"), () => t("btn_copy_summary"));
    });

    emiView12Btn.addEventListener("click", function () {
      emiState.scheduleView = "first12";
      emiView12Btn.classList.add("is-active");
      emiView12Btn.setAttribute("aria-pressed", "true");
      emiViewFullBtn.classList.remove("is-active");
      emiViewFullBtn.setAttribute("aria-pressed", "false");
      renderEmiSchedule();
    });

    emiViewFullBtn.addEventListener("click", function () {
      emiState.scheduleView = "full";
      emiViewFullBtn.classList.add("is-active");
      emiViewFullBtn.setAttribute("aria-pressed", "true");
      emiView12Btn.classList.remove("is-active");
      emiView12Btn.setAttribute("aria-pressed", "false");
      renderEmiSchedule();
    });

    emiToggleTableBtn.addEventListener("click", function () {
      emiState.tableExpanded = !emiState.tableExpanded;
      emiTableWrap.hidden = !emiState.tableExpanded;
      emiToggleTableBtn.setAttribute("aria-expanded", String(emiState.tableExpanded));
      emiToggleTableBtn.textContent = emiState.tableExpanded
        ? t("emi_collapse_table")
        : t("emi_expand_table");
    });

    // =========================================================================
    // 3. Tool B: Compound Interest & Savings Goal Calculator
    // =========================================================================
    const cmpState = {
      lastResult: null,
      currency: "LKR"
    };

    const cmpForm = document.getElementById("compound-form");
    const cmpCurrencyEl = document.getElementById("cmp-currency");
    const cmpPrincipalEl = document.getElementById("cmp-principal");
    const cmpContributionEl = document.getElementById("cmp-contribution");
    const cmpContribFreqEl = document.getElementById("cmp-contrib-freq");
    const cmpRateEl = document.getElementById("cmp-rate");
    const cmpYearsEl = document.getElementById("cmp-years");
    const cmpCompoundingEl = document.getElementById("cmp-compounding");

    const cmpPrincipalErr = document.getElementById("cmp-principal-error");
    const cmpContributionErr = document.getElementById("cmp-contribution-error");
    const cmpRateErr = document.getElementById("cmp-rate-error");
    const cmpYearsErr = document.getElementById("cmp-years-error");
    const cmpFormBanner = document.getElementById("cmp-form-error");
    const cmpScheduleBody = document.getElementById("cmp-schedule-body");
    const cmpResetBtn = document.getElementById("cmp-reset-btn");
    const cmpCopyBtn = document.getElementById("cmp-copy-btn");

    function formatPeriodRowLabel(row) {
      return row.monthsInPeriod === 12
        ? t("period_year_label", { y: row.period })
        : t("period_partial_year_label", { y: row.period, m: row.monthsInPeriod });
    }

    function clearCompoundResults() {
      cmpState.lastResult = null;
      document.getElementById("cmp-result-fv").textContent = "—";
      document.getElementById("cmp-result-contrib").textContent = "—";
      document.getElementById("cmp-result-interest").textContent = "—";
      document.getElementById("cmp-result-years-sub").textContent = t("waiting_input");
      document.getElementById("cmp-result-growth-sub").textContent = "—";
      cmpScheduleBody.innerHTML = "";
      document.getElementById("cmp-chart-container").innerHTML = "";
    }

    function runCompoundCalculation() {
      cmpState.currency = cmpCurrencyEl.value;
      updateCurrencyLabels("cmp", cmpState.currency);

      UI.setFieldError(cmpPrincipalEl, cmpPrincipalErr, "");
      UI.setFieldError(cmpContributionEl, cmpContributionErr, "");
      UI.setFieldError(cmpRateEl, cmpRateErr, "");
      UI.setFieldError(cmpYearsEl, cmpYearsErr, "");
      UI.clearBanner(cmpFormBanner);

      const res = Finance.calculateCompoundGrowth({
        principal: cmpPrincipalEl.value,
        contribution: cmpContributionEl.value,
        contribFreq: cmpContribFreqEl.value,
        annualRate: cmpRateEl.value,
        years: cmpYearsEl.value,
        compoundingFreq: cmpCompoundingEl.value
      });

      if (!res.ok) {
        if (res.errors.principal) UI.setFieldError(cmpPrincipalEl, cmpPrincipalErr, translateError(res.errors.principal));
        if (res.errors.contribution) UI.setFieldError(cmpContributionEl, cmpContributionErr, translateError(res.errors.contribution));
        if (res.errors.rate) UI.setFieldError(cmpRateEl, cmpRateErr, translateError(res.errors.rate));
        if (res.errors.years) UI.setFieldError(cmpYearsEl, cmpYearsErr, translateError(res.errors.years));
        if (res.errors.form) UI.showBanner(cmpFormBanner, translateError(res.errors.form));
        clearCompoundResults();
        return;
      }

      const d = res.data;
      const c = cmpState.currency;
      cmpState.lastResult = d;

      const interestSharePct = d.futureValue > 0 ? (d.totalInterest / d.futureValue) * 100 : 0;
      const yearWord = d.years === 1 ? t("year_singular") : t("year_plural");
      const freqWord = d.contribFreq === "yearly" ? t("freq_yearly") : t("freq_monthly");

      document.getElementById("cmp-result-fv").textContent = UI.formatCurrency(d.futureValue, c);
      document.getElementById("cmp-result-years-sub").textContent = t("cmp_years_sub", {
        years: UI.formatNumber(d.years, 2),
        unit: yearWord,
        months: d.totalMonths
      });
      document.getElementById("cmp-result-contrib").textContent = UI.formatCurrency(d.totalContributions, c);
      document.getElementById("cmp-result-contrib-sub").textContent = t("cmp_contrib_sub", {
        initial: UI.formatCurrency(d.principal, c),
        freq: freqWord
      });
      document.getElementById("cmp-result-interest").textContent = UI.formatCurrency(d.totalInterest, c);
      document.getElementById("cmp-result-growth-sub").textContent = t("cmp_growth_sub", {
        pct: interestSharePct.toFixed(1)
      });

      UI.renderCompoundGrowthChart(
        document.getElementById("cmp-chart-container"),
        d.yearlyRows,
        c,
        {
          contrib: t("cmp_legend_contrib"),
          interest: t("cmp_legend_interest"),
          total: t("cmp_kpi_fv"),
          formatPeriod: formatPeriodRowLabel
        }
      );

      const fragment = document.createDocumentFragment();
      for (let i = 0; i < d.yearlyRows.length; i++) {
        const r = d.yearlyRows[i];
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${formatPeriodRowLabel(r)}</td>
          <td>${UI.formatCurrency(r.startingBalance, c)}</td>
          <td>${UI.formatCurrency(r.contributionsAdded, c)}</td>
          <td>${UI.formatCurrency(r.interestEarned, c)}</td>
          <td>${UI.formatCurrency(r.endingBalance, c)}</td>
        `;
        fragment.appendChild(tr);
      }
      cmpScheduleBody.innerHTML = "";
      cmpScheduleBody.appendChild(fragment);
    }

    cmpForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runCompoundCalculation();
    });

    [
      cmpCurrencyEl,
      cmpPrincipalEl,
      cmpContributionEl,
      cmpContribFreqEl,
      cmpRateEl,
      cmpYearsEl,
      cmpCompoundingEl
    ].forEach((el) => {
      el.addEventListener("input", runCompoundCalculation);
      el.addEventListener("change", runCompoundCalculation);
    });

    cmpResetBtn.addEventListener("click", function () {
      cmpCurrencyEl.value = "LKR";
      cmpPrincipalEl.value = "100000";
      cmpContributionEl.value = "15000";
      cmpContribFreqEl.value = "monthly";
      cmpRateEl.value = "9.5";
      cmpYearsEl.value = "10";
      cmpCompoundingEl.value = "12";
      runCompoundCalculation();
    });

    cmpCopyBtn.addEventListener("click", function () {
      const d = cmpState.lastResult;
      if (!d) return;
      const c = cmpState.currency;
      const freqWord = d.contribFreq === "yearly" ? t("freq_yearly") : t("freq_monthly");
      const summary = [
        `${t("brand_name")} — ${t("cmp_title")}`,
        `${t("cmp_principal_label")}: ${UI.formatCurrency(d.principal, c)}`,
        `${t("cmp_contrib_label")}: ${UI.formatCurrency(d.contribution, c)} (${freqWord})`,
        `${t("cmp_rate_label")}: ${d.annualRate}% | ${t("cmp_years_label")}: ${d.years}`,
        `${t("cmp_kpi_fv")}: ${UI.formatCurrency(d.futureValue, c)}`,
        `${t("cmp_kpi_contrib")}: ${UI.formatCurrency(d.totalContributions, c)}`,
        `${t("cmp_kpi_interest")}: ${UI.formatCurrency(d.totalInterest, c)}`
      ].join("\n");
      UI.copyTextWithFeedback(cmpCopyBtn, summary, t("btn_copied"), () => t("btn_copy_summary"));
    });

    // =========================================================================
    // 4. Tool C: Statistics Quick Calculator
    // =========================================================================
    const statsState = {
      lastDesc: null
    };

    const statsDescForm = document.getElementById("stats-desc-form");
    const statsRawInput = document.getElementById("stats-raw-input");
    const statsRawErr = document.getElementById("stats-raw-error");
    const statsSampleBtn = document.getElementById("stats-sample-btn");
    const statsClearBtn = document.getElementById("stats-clear-btn");
    const statsCopyBtn = document.getElementById("stats-copy-btn");

    const SAMPLE_DATASETS = [
      "12, 15, 18, 20, 22, 25, 28, 30",
      "64.5, 68.0, 71.2, 72.5, 75.0, 79.8, 82.1, 85.4, 88.0",
      "105 112 98 124 118 109 115 120 102 110"
    ];
    let sampleDatasetIndex = 0;

    function clearStatsOutputs() {
      statsState.lastDesc = null;
      const ids = [
        "stat-n",
        "stat-mean",
        "stat-median",
        "stat-min",
        "stat-max",
        "stat-range",
        "stat-sample-var",
        "stat-pop-var",
        "stat-sample-sd",
        "stat-pop-sd"
      ];
      ids.forEach((id) => {
        document.getElementById(id).textContent = "—";
      });
      document.getElementById("stat-sorted-list").textContent = "—";
    }

    function runDescriptiveStats() {
      UI.setFieldError(statsRawInput, statsRawErr, "");
      const res = Stats.calculateDescriptiveStats(statsRawInput.value);

      if (!res.ok) {
        UI.setFieldError(statsRawInput, statsRawErr, translateError(res.errorObj || res.error));
        clearStatsOutputs();
        return;
      }

      const d = res.data;
      statsState.lastDesc = d;

      document.getElementById("stat-n").textContent = String(d.n);
      document.getElementById("stat-mean").textContent = UI.formatNumber(d.mean, 4);
      document.getElementById("stat-median").textContent = UI.formatNumber(d.median, 4);
      document.getElementById("stat-min").textContent = UI.formatNumber(d.min, 4);
      document.getElementById("stat-max").textContent = UI.formatNumber(d.max, 4);
      document.getElementById("stat-range").textContent = UI.formatNumber(d.range, 4);
      document.getElementById("stat-sample-var").textContent = UI.formatNumber(d.sampleVariance, 4);
      document.getElementById("stat-pop-var").textContent = UI.formatNumber(d.popVariance, 4);
      document.getElementById("stat-sample-sd").textContent = UI.formatNumber(d.sampleStdDev, 4);
      document.getElementById("stat-pop-sd").textContent = UI.formatNumber(d.popStdDev, 4);

      const previewSlice = d.sorted.slice(0, 30).map((v) => UI.formatNumber(v, 4)).join(", ");
      const more = d.sorted.length > 30 ? `, … (+${d.sorted.length - 30})` : "";
      document.getElementById("stat-sorted-list").textContent = previewSlice + more;
    }

    statsDescForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runDescriptiveStats();
    });

    statsRawInput.addEventListener("input", runDescriptiveStats);

    statsSampleBtn.addEventListener("click", function () {
      sampleDatasetIndex = (sampleDatasetIndex + 1) % SAMPLE_DATASETS.length;
      statsRawInput.value = SAMPLE_DATASETS[sampleDatasetIndex];
      runDescriptiveStats();
    });

    statsClearBtn.addEventListener("click", function () {
      statsRawInput.value = "";
      UI.setFieldError(statsRawInput, statsRawErr, "");
      clearStatsOutputs();
      statsRawInput.focus();
    });

    statsCopyBtn.addEventListener("click", function () {
      const d = statsState.lastDesc;
      if (!d) return;
      const summary = [
        `${t("brand_name")} — ${t("stats_m1_title")}`,
        `${t("stat_n")}: ${d.n}`,
        `${t("stat_mean")}: ${UI.formatNumber(d.mean, 4)}`,
        `${t("stat_median")}: ${UI.formatNumber(d.median, 4)}`,
        `${t("stat_min")} / ${t("stat_max")} / ${t("stat_range")}: ${UI.formatNumber(d.min, 4)} / ${UI.formatNumber(d.max, 4)} / ${UI.formatNumber(d.range, 4)}`,
        `${t("stat_sample_var")}: ${UI.formatNumber(d.sampleVariance, 4)} | ${t("stat_sample_sd")}: ${UI.formatNumber(d.sampleStdDev, 4)}`,
        `${t("stat_pop_var")}: ${UI.formatNumber(d.popVariance, 4)} | ${t("stat_pop_sd")}: ${UI.formatNumber(d.popStdDev, 4)}`
      ].join("\n");
      UI.copyTextWithFeedback(statsCopyBtn, summary, t("btn_copied"), () => t("btn_copy_results"));
    });

    // Mode 2: Sample Size Estimator
    const ssForm = document.getElementById("stats-sample-size-form");
    const ssConfidenceEl = document.getElementById("ss-confidence");
    const ssSigmaEl = document.getElementById("ss-sigma");
    const ssMarginEl = document.getElementById("ss-margin");
    const ssSigmaErr = document.getElementById("ss-sigma-error");
    const ssMarginErr = document.getElementById("ss-margin-error");
    const ssResetBtn = document.getElementById("ss-reset-btn");

    function runSampleSizeEstimate() {
      UI.setFieldError(ssSigmaEl, ssSigmaErr, "");
      UI.setFieldError(ssMarginEl, ssMarginErr, "");

      const res = Stats.estimateSampleSize({
        zScore: ssConfidenceEl.value,
        sigma: ssSigmaEl.value,
        marginOfError: ssMarginEl.value
      });

      if (!res.ok) {
        if (res.errors.sigma) UI.setFieldError(ssSigmaEl, ssSigmaErr, translateError(res.errors.sigma));
        if (res.errors.margin) UI.setFieldError(ssMarginEl, ssMarginErr, translateError(res.errors.margin));
        document.getElementById("ss-required").textContent = "—";
        document.getElementById("ss-exact").textContent = "—";
        return;
      }

      const d = res.data;
      const selectedOpt = ssConfidenceEl.options[ssConfidenceEl.selectedIndex];
      const confLabel = selectedOpt ? selectedOpt.dataset.label : "95%";

      document.getElementById("ss-required").textContent = t("ss_units_text", {
        n: UI.formatNumber(d.requiredN, 0)
      });
      document.getElementById("ss-exact").textContent = UI.formatNumber(d.exactN, 4);
      document.getElementById("ss-explanation").textContent = t("ss_explanation_dynamic", {
        conf: confLabel,
        z: d.zScore,
        sigma: d.sigma,
        margin: d.marginOfError,
        exact: UI.formatNumber(d.exactN, 2),
        n: d.requiredN
      });
    }

    ssForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runSampleSizeEstimate();
    });

    [ssConfidenceEl, ssSigmaEl, ssMarginEl].forEach((el) => {
      el.addEventListener("input", runSampleSizeEstimate);
      el.addEventListener("change", runSampleSizeEstimate);
    });

    ssResetBtn.addEventListener("click", function () {
      ssConfidenceEl.value = "1.96";
      ssSigmaEl.value = "15";
      ssMarginEl.value = "3";
      runSampleSizeEstimate();
    });

    // =========================================================================
    // 5. Tool D: Template Modal & Contact Form
    // =========================================================================
    const modalBackdrop = document.getElementById("template-modal");
    const modalBadge = document.getElementById("modal-badge");
    const modalTitle = document.getElementById("modal-title");
    const modalDesc = document.getElementById("modal-description");
    const modalPrice = document.getElementById("modal-price");
    const modalFeatures = document.getElementById("modal-features");
    const modalConfigHint = document.getElementById("modal-config-hint");
    const modalCloseBtn = document.getElementById("modal-close-btn");
    const modalRequestBtn = document.getElementById("modal-request-btn");
    const modalCheckoutBtn = document.getElementById("modal-checkout-btn");

    let activeTemplateId = null;
    let lastFocusedBeforeModal = null;

    function renderModalContent(templateId) {
      const tpl = APP_CONFIG.templates[templateId];
      if (!tpl) return;
      modalBadge.textContent = t(tpl.badgeKey);
      modalTitle.textContent = t(tpl.titleKey);
      modalDesc.textContent = t(tpl.descKey);
      modalPrice.textContent = t(tpl.priceKey);
      modalFeatures.innerHTML = tpl.featureKeys
        .map((fKey) => `<li>${t(fKey)}</li>`)
        .join("");
      modalCheckoutBtn.href = tpl.checkoutUrl || "#";
      modalConfigHint.textContent = t("modal_config_hint");
    }

    function openTemplateModal(templateId) {
      if (!APP_CONFIG.templates[templateId] || !modalBackdrop) return;
      lastFocusedBeforeModal = document.activeElement;
      activeTemplateId = templateId;
      renderModalContent(templateId);
      modalBackdrop.hidden = false;
      modalCloseBtn.focus();
    }

    function closeTemplateModal() {
      if (!modalBackdrop) return;
      modalBackdrop.hidden = true;
      activeTemplateId = null;
      if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
        lastFocusedBeforeModal.focus();
      }
    }

    document.querySelectorAll(".template-action-btn").forEach((btn) => {
      btn.addEventListener("click", function () {
        openTemplateModal(btn.dataset.templateId);
      });
    });

    modalCloseBtn.addEventListener("click", closeTemplateModal);
    modalBackdrop.addEventListener("click", function (e) {
      if (e.target === modalBackdrop) {
        closeTemplateModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modalBackdrop.hidden) {
        closeTemplateModal();
      }
    });

    modalRequestBtn.addEventListener("click", function (e) {
      e.preventDefault();
      const tpl = activeTemplateId ? APP_CONFIG.templates[activeTemplateId] : null;
      const titleText = tpl ? t(tpl.titleKey) : "";
      closeTemplateModal();

      const serviceSelect = document.getElementById("contact-service");
      const messageBox = document.getElementById("contact-message");
      if (serviceSelect) serviceSelect.value = "Template Request";
      if (messageBox && titleText) {
        messageBox.value = t("modal_prefill_msg", { title: titleText });
      }
      const contactSection = document.getElementById("contact-section");
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      if (document.getElementById("contact-name")) {
        document.getElementById("contact-name").focus();
      }
    });

    // Contact Inquiry Form Validation & Submission
    const contactForm = document.getElementById("contact-form");
    const contactName = document.getElementById("contact-name");
    const contactEmail = document.getElementById("contact-email");
    const contactService = document.getElementById("contact-service");
    const contactMessage = document.getElementById("contact-message");
    const contactNameErr = document.getElementById("contact-name-error");
    const contactEmailErr = document.getElementById("contact-email-error");
    const contactMsgErr = document.getElementById("contact-message-error");
    const contactSuccess = document.getElementById("contact-success");
    const contactResetBtn = document.getElementById("contact-reset-btn");

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    contactForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      UI.clearBanner(contactSuccess);

      const nameVal = contactName.value.trim();
      const emailVal = contactEmail.value.trim();
      const messageVal = contactMessage.value.trim();
      let valid = true;

      if (nameVal.length < 2) {
        UI.setFieldError(contactName, contactNameErr, t("err_contact_name"));
        valid = false;
      } else {
        UI.setFieldError(contactName, contactNameErr, "");
      }

      if (!EMAIL_REGEX.test(emailVal)) {
        UI.setFieldError(contactEmail, contactEmailErr, t("err_contact_email"));
        valid = false;
      } else {
        UI.setFieldError(contactEmail, contactEmailErr, "");
      }

      if (messageVal.length < 10) {
        UI.setFieldError(contactMessage, contactMsgErr, t("err_contact_msg"));
        valid = false;
      } else {
        UI.setFieldError(contactMessage, contactMsgErr, "");
      }

      if (!valid) return;

      const selectedServiceText =
        contactService.options[contactService.selectedIndex]?.textContent || contactService.value;

      if (APP_CONFIG.formspreeEndpoint) {
        try {
          const response = await fetch(APP_CONFIG.formspreeEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              name: nameVal,
              email: emailVal,
              service: contactService.value,
              message: messageVal
            })
          });
          if (!response.ok) throw new Error("Network error");
          contactSuccess.textContent = t("contact_sent_live", {
            name: nameVal,
            service: selectedServiceText
          });
          contactSuccess.hidden = false;
          contactForm.reset();
        } catch (err) {
          contactSuccess.textContent = t("contact_sent_error");
          contactSuccess.hidden = false;
        }
        return;
      }

      contactSuccess.textContent = t("contact_sent_preview", {
        name: nameVal,
        email: emailVal,
        service: selectedServiceText
      });
      contactSuccess.hidden = false;
    });

    contactResetBtn.addEventListener("click", function () {
      UI.setFieldError(contactName, contactNameErr, "");
      UI.setFieldError(contactEmail, contactEmailErr, "");
      UI.setFieldError(contactMessage, contactMsgErr, "");
      UI.clearBanner(contactSuccess);
    });

    // =========================================================================
    // 6. Multi-Language Switcher (English | සිංහල | தமிழ்)
    // =========================================================================
    const langButtons = Array.from(document.querySelectorAll(".lang-btn"));

    function applyTranslations(langCode) {
      const activeLang = I18n.setLanguage(langCode);
      document.documentElement.lang = activeLang;
      document.title = t("meta_title");

      try {
        localStorage.setItem(STORAGE_LANG_KEY, activeLang);
      } catch (err) {
        // Ignore storage errors in restricted environments
      }

      langButtons.forEach((btn) => {
        const isCurrent = btn.dataset.lang === activeLang;
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-pressed", String(isCurrent));
      });

      document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (key) {
          el.textContent = t(key);
        }
      });

      document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        if (key) {
          el.setAttribute("placeholder", t(key));
        }
      });

      document.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
        const key = el.getAttribute("data-i18n-aria-label");
        if (key) {
          el.setAttribute("aria-label", t(key));
        }
      });

      // Keep dynamic toggle label aligned with current collapse state
      emiToggleTableBtn.textContent = emiState.tableExpanded
        ? t("emi_collapse_table")
        : t("emi_expand_table");

      // Re-render all calculator outputs & dynamic error messages in new language
      runEmiCalculation();
      runCompoundCalculation();
      runDescriptiveStats();
      runSampleSizeEstimate();

      if (activeTemplateId && !modalBackdrop.hidden) {
        renderModalContent(activeTemplateId);
      }
    }

    langButtons.forEach((btn) => {
      btn.addEventListener("click", function () {
        applyTranslations(btn.dataset.lang);
      });
    });

    // Initialize saved or default language and compute initial values
    let initialLang = "en";
    try {
      const savedLang = localStorage.getItem(STORAGE_LANG_KEY);
      if (savedLang && I18n.getSupportedLanguages().includes(savedLang)) {
        initialLang = savedLang;
      }
    } catch (err) {
      initialLang = "en";
    }

    applyTranslations(initialLang);
  });
})(window);
