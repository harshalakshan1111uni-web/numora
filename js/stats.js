/**
 * Numora — Statistics Calculation Module
 * Pure functions for descriptive statistics and mean sample size estimation.
 * No DOM dependencies.
 */
(function (global) {
  "use strict";

  const NUMERIC_TOKEN_REGEX = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

  function makeErr(key, message, params) {
    return { key, message, params: params || {} };
  }

  /**
   * Parses raw comma-, space-, or newline-separated numeric text.
   * Ignores empty tokens and reports any non-numeric tokens clearly.
   *
   * @param {string} rawText
   * @returns {{ ok: boolean, values?: number[], error?: string, errorObj?: Object }}
   */
  function parseDataset(rawText) {
    if (typeof rawText !== "string" || rawText.trim() === "") {
      const msg = "Please enter at least 2 numbers separated by commas, spaces, or new lines.";
      return {
        ok: false,
        error: msg,
        errorObj: makeErr("err_stats_empty", msg)
      };
    }

    const tokens = rawText
      .trim()
      .split(/[\s,]+/)
      .filter((token) => token.length > 0);

    if (tokens.length === 0) {
      const msg = "Please enter at least 2 numbers separated by commas, spaces, or new lines.";
      return {
        ok: false,
        error: msg,
        errorObj: makeErr("err_stats_empty", msg)
      };
    }

    const values = [];
    const invalidTokens = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!NUMERIC_TOKEN_REGEX.test(token)) {
        invalidTokens.push(token);
        continue;
      }
      const parsed = Number(token);
      if (!Number.isFinite(parsed)) {
        invalidTokens.push(token);
        continue;
      }
      values.push(parsed);
    }

    if (invalidTokens.length > 0) {
      const preview = invalidTokens.slice(0, 4).map((t) => `"${t}"`).join(", ");
      const suffix = invalidTokens.length > 4 ? ` (+${invalidTokens.length - 4})` : "";
      const tokenStr = preview + suffix;
      const msg = `Non-numeric value(s) detected: ${tokenStr}. Enter only valid numbers separated by commas, spaces, or new lines.`;
      return {
        ok: false,
        error: msg,
        errorObj: makeErr("err_stats_invalid", msg, { tokens: tokenStr })
      };
    }

    if (values.length < 2) {
      const msg = `Only ${values.length} valid number entered. Provide at least 2 numbers to compute sample variance (n − 1) and standard deviation.`;
      return {
        ok: false,
        error: msg,
        errorObj: makeErr("err_stats_min_two", msg, { count: values.length })
      };
    }

    return { ok: true, values };
  }

  /**
   * Computes descriptive statistics from raw input text.
   *
   * @param {string} rawText
   * @returns {{ ok: boolean, error?: string, errorObj?: Object, data?: Object }}
   */
  function calculateDescriptiveStats(rawText) {
    const parsed = parseDataset(rawText);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error, errorObj: parsed.errorObj };
    }

    const values = parsed.values;
    const n = values.length;
    const sorted = values.slice().sort((a, b) => a - b);

    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[i];
    }

    const mean = sum / n;
    const min = sorted[0];
    const max = sorted[n - 1];
    const range = max - min;

    const mid = Math.floor(n / 2);
    const median =
      n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

    let sumSquaredDiffs = 0;
    for (let i = 0; i < n; i++) {
      const diff = values[i] - mean;
      sumSquaredDiffs += diff * diff;
    }

    const sampleVariance = sumSquaredDiffs / (n - 1);
    const popVariance = sumSquaredDiffs / n;
    const sampleStdDev = Math.sqrt(sampleVariance);
    const popStdDev = Math.sqrt(popVariance);

    return {
      ok: true,
      data: {
        n,
        sum,
        mean,
        median,
        min,
        max,
        range,
        sampleVariance,
        popVariance,
        sampleStdDev,
        popStdDev,
        sorted
      }
    };
  }

  /**
   * Estimates required sample size for estimating a population mean:
   * n = ((z * sigma) / E)^2, rounded up via Math.ceil.
   *
   * @param {Object} params
   * @param {number} params.zScore
   * @param {number} params.sigma
   * @param {number} params.marginOfError
   * @returns {{ ok: boolean, errors?: Object, data?: Object }}
   */
  function estimateSampleSize(params) {
    const errors = {};
    const zScore = Number(params.zScore);
    const sigma = Number(params.sigma);
    const marginOfError = Number(params.marginOfError);

    if (!Number.isFinite(zScore) || zScore <= 0) {
      errors.confidence = makeErr("err_ss_conf", "Select a valid confidence level.");
    }
    if (!Number.isFinite(sigma) || sigma <= 0) {
      errors.sigma = makeErr(
        "err_ss_sigma",
        "Estimated population standard deviation (σ) must be greater than 0."
      );
    }
    if (!Number.isFinite(marginOfError) || marginOfError <= 0) {
      errors.margin = makeErr(
        "err_ss_margin",
        "Margin of error (E) must be greater than 0."
      );
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const ratio = (zScore * sigma) / marginOfError;
    const exactN = ratio * ratio;
    const requiredN = Math.ceil(exactN);

    if (!Number.isFinite(exactN) || !Number.isFinite(requiredN)) {
      return {
        ok: false,
        errors: {
          margin: makeErr(
            "err_ss_overflow",
            "Result exceeds numeric limits. Increase margin of error or decrease standard deviation."
          )
        }
      };
    }

    return {
      ok: true,
      data: {
        zScore,
        sigma,
        marginOfError,
        exactN,
        requiredN
      }
    };
  }

  global.Numora = global.Numora || {};
  global.Numora.Stats = {
    parseDataset,
    calculateDescriptiveStats,
    estimateSampleSize
  };
  global.ISMF = global.Numora;
})(window);
