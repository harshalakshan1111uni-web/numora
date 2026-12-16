/**
 * Numora — Financial Calculation Module
 * Pure functions for Loan/EMI amortization and Compound Growth projections.
 * No DOM dependencies.
 */
(function (global) {
  "use strict";

  const CURRENCIES = {
    LKR: { code: "LKR", symbol: "LKR", prefix: "LKR " },
    USD: { code: "USD", symbol: "$", prefix: "$" },
    EUR: { code: "EUR", symbol: "€", prefix: "€" },
    GBP: { code: "GBP", symbol: "£", prefix: "£" }
  };

  function makeErr(key, message, params) {
    return { key, message, params: params || {} };
  }

  /**
   * Validates and calculates Loan EMI and full monthly amortization schedule.
   * Handles 0% interest cleanly via EMI = P / n.
   *
   * @param {Object} params
   * @param {number} params.principal
   * @param {number} params.annualRate
   * @param {number} params.tenureValue
   * @param {"years"|"months"} params.tenureUnit
   * @returns {{ ok: boolean, errors?: Object, data?: Object }}
   */
  function calculateEMI(params) {
    const errors = {};
    const principal = Number(params.principal);
    const annualRate = Number(params.annualRate);
    const tenureValue = Number(params.tenureValue);
    const tenureUnit = params.tenureUnit === "months" ? "months" : "years";

    if (!Number.isFinite(principal) || principal <= 0) {
      errors.principal = makeErr(
        "err_emi_principal",
        "Enter a principal loan amount greater than 0."
      );
    }

    if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 200) {
      errors.rate = makeErr(
        "err_emi_rate",
        "Enter an annual interest rate between 0% and 200%."
      );
    }

    let totalMonths = 0;
    if (!Number.isFinite(tenureValue) || tenureValue <= 0) {
      errors.tenure = makeErr(
        "err_emi_tenure_pos",
        "Enter a loan tenure greater than 0."
      );
    } else if (tenureUnit === "months") {
      if (!Number.isInteger(tenureValue)) {
        errors.tenure = makeErr(
          "err_emi_tenure_int",
          "When using Months, please enter a whole number of months (e.g., 24 or 60)."
        );
      } else {
        totalMonths = tenureValue;
      }
    } else {
      totalMonths = Math.round(tenureValue * 12);
      if (totalMonths < 1) {
        errors.tenure = makeErr(
          "err_emi_tenure_min",
          "Tenure in years must equal at least 1 month."
        );
      }
    }

    if (!errors.tenure && totalMonths > 1200) {
      errors.tenure = makeErr(
        "err_emi_tenure_max",
        "Maximum supported loan tenure is 1,200 months (100 years)."
      );
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const monthlyRate = annualRate === 0 ? 0 : annualRate / 12 / 100;
    let emi;

    if (monthlyRate === 0) {
      emi = principal / totalMonths;
    } else {
      const compoundFactor = Math.pow(1 + monthlyRate, totalMonths);
      emi = (principal * monthlyRate * compoundFactor) / (compoundFactor - 1);
    }

    if (!Number.isFinite(emi)) {
      return {
        ok: false,
        errors: {
          form: makeErr(
            "err_emi_overflow",
            "The entered combination produces an out-of-range calculation. Please lower the rate or tenure."
          )
        }
      };
    }

    const schedule = [];
    let balance = principal;
    let totalInterest = 0;
    let totalPayable = 0;

    for (let month = 1; month <= totalMonths; month++) {
      const interestComponent = monthlyRate === 0 ? 0 : balance * monthlyRate;
      let principalComponent;
      let payment;
      let endingBalance;

      if (month < totalMonths) {
        principalComponent = emi - interestComponent;
        payment = emi;
        endingBalance = Math.max(0, balance - principalComponent);
      } else {
        // Settle residual floating-point remainder cleanly on the final payment
        principalComponent = balance;
        payment = principalComponent + interestComponent;
        endingBalance = 0;
      }

      totalInterest += interestComponent;
      totalPayable += payment;
      balance = endingBalance;

      schedule.push({
        month,
        payment,
        principalComponent,
        interestComponent,
        remainingBalance: endingBalance
      });
    }

    return {
      ok: true,
      data: {
        principal,
        annualRate,
        monthlyRate,
        totalMonths,
        emi,
        totalInterest,
        totalPayable,
        schedule
      }
    };
  }

  /**
   * Validates and simulates compound growth with recurring contributions.
   * Uses the effective monthly compounding rate equivalent to the chosen
   * compounding frequency so fractional years and mixed schedules stay accurate.
   *
   * @param {Object} params
   * @param {number} params.principal
   * @param {number} params.contribution
   * @param {"monthly"|"yearly"} params.contribFreq
   * @param {number} params.annualRate
   * @param {number} params.years
   * @param {number} params.compoundingFreq - 12 | 4 | 1
   * @returns {{ ok: boolean, errors?: Object, data?: Object }}
   */
  function calculateCompoundGrowth(params) {
    const errors = {};
    const principal = Number(params.principal);
    const contribution = Number(params.contribution);
    const contribFreq = params.contribFreq === "yearly" ? "yearly" : "monthly";
    const annualRate = Number(params.annualRate);
    const years = Number(params.years);
    const compoundingFreq = [1, 4, 12].includes(Number(params.compoundingFreq))
      ? Number(params.compoundingFreq)
      : 12;

    if (!Number.isFinite(principal) || principal < 0) {
      errors.principal = makeErr(
        "err_cmp_principal",
        "Initial principal must be 0 or greater."
      );
    }

    if (!Number.isFinite(contribution) || contribution < 0) {
      errors.contribution = makeErr(
        "err_cmp_contrib",
        "Recurring contribution must be 0 or greater."
      );
    }

    if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 200) {
      errors.rate = makeErr(
        "err_cmp_rate",
        "Expected annual return must be between 0% and 200%."
      );
    }

    if (!Number.isFinite(years) || years <= 0 || years > 100) {
      errors.years = makeErr(
        "err_cmp_years",
        "Time period must be greater than 0 and at most 100 years."
      );
    }

    const totalMonths = Number.isFinite(years) ? Math.round(years * 12) : 0;
    if (!errors.years && totalMonths < 1) {
      errors.years = makeErr(
        "err_cmp_min_month",
        "Time period must represent at least 1 month (e.g., 0.1 years or higher)."
      );
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const nominalRate = annualRate / 100;
    const effectiveMonthlyRate =
      nominalRate === 0
        ? 0
        : Math.pow(1 + nominalRate / compoundingFreq, compoundingFreq / 12) - 1;

    let balance = principal;
    let totalContributions = principal;
    let totalInterest = 0;

    const yearlyRows = [];
    const totalPeriods = Math.ceil(totalMonths / 12);
    let globalMonth = 0;

    for (let periodIdx = 1; periodIdx <= totalPeriods; periodIdx++) {
      const monthsRemaining = totalMonths - (periodIdx - 1) * 12;
      const monthsInPeriod = Math.min(12, monthsRemaining);

      const startingBalance = balance;
      let periodContrib = 0;
      let periodInterest = 0;

      for (let m = 1; m <= monthsInPeriod; m++) {
        globalMonth += 1;
        const monthInterest = balance * effectiveMonthlyRate;
        balance += monthInterest;
        periodInterest += monthInterest;
        totalInterest += monthInterest;

        const shouldContribute =
          contribFreq === "monthly" ||
          (contribFreq === "yearly" && globalMonth % 12 === 0);

        if (shouldContribute && contribution > 0) {
          balance += contribution;
          periodContrib += contribution;
          totalContributions += contribution;
        }
      }

      const label =
        monthsInPeriod === 12
          ? `Year ${periodIdx}`
          : `Year ${periodIdx} (${monthsInPeriod} mo${monthsInPeriod > 1 ? "s" : ""})`;

      yearlyRows.push({
        period: periodIdx,
        monthsInPeriod,
        label,
        startingBalance,
        contributionsAdded: periodContrib,
        interestEarned: periodInterest,
        endingBalance: balance,
        cumulativeContributions: totalContributions,
        cumulativeInterest: totalInterest
      });
    }

    if (!Number.isFinite(balance)) {
      return {
        ok: false,
        errors: {
          form: makeErr(
            "err_cmp_overflow",
            "The entered values exceed standard numeric limits. Try reducing the return rate or duration."
          )
        }
      };
    }

    return {
      ok: true,
      data: {
        principal,
        contribution,
        contribFreq,
        annualRate,
        years,
        totalMonths,
        compoundingFreq,
        futureValue: balance,
        totalContributions,
        totalInterest,
        yearlyRows
      }
    };
  }

  global.Numora = global.Numora || {};
  global.Numora.Finance = {
    CURRENCIES,
    calculateEMI,
    calculateCompoundGrowth
  };
  global.ISMF = global.Numora;
})(window);
