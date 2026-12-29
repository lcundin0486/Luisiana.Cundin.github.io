import { skinOpticalData } from "./skin-optical-data.mjs";

const UNIT_FACTORS = { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9, THz: 1e12, PHz: 1e15 };
const NUMBER_PATTERN = /^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function frequencyInHz(value, unit) {
    const text = String(value).trim();
    if (!NUMBER_PATTERN.test(text) || !Object.hasOwn(UNIT_FACTORS, unit)) return null;
    const frequency = Number(text) * UNIT_FACTORS[unit];
    return Number.isFinite(frequency) && frequency > 0 ? frequency : null;
}

export function lookupSkinOptics(frequency) {
    if (!Number.isFinite(frequency) || frequency <= 0) return null;
    const logFrequency = Math.log10(frequency);
    const first = skinOpticalData[0];
    const last = skinOpticalData[skinOpticalData.length - 1];
    if (frequency < 10 ** first[0] || frequency > 10 ** last[0]) return null;

    let low = 0;
    let high = skinOpticalData.length - 1;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (skinOpticalData[mid][0] < logFrequency) low = mid + 1;
        else high = mid;
    }

    const upper = skinOpticalData[low];
    if (Math.abs(upper[0] - logFrequency) < 1e-12) {
        return { n: upper[1], k: 10 ** upper[2], logK: upper[2], exact: true, lower: upper[0], upper: upper[0] };
    }
    const lower = skinOpticalData[low - 1];
    if (Math.abs(lower[0] - logFrequency) < 1e-12) {
        return { n: lower[1], k: 10 ** lower[2], logK: lower[2], exact: true, lower: lower[0], upper: lower[0] };
    }
    const weight = (logFrequency - lower[0]) / (upper[0] - lower[0]);
    const n = lower[1] + weight * (upper[1] - lower[1]);
    const logK = lower[2] + weight * (upper[2] - lower[2]);
    return { n, k: 10 ** logK, logK, exact: false, lower: lower[0], upper: upper[0] };
}

if (typeof document !== "undefined") {
    const form = document.getElementById("skin-lookup-form");
    const frequencyInput = document.getElementById("skin-frequency");
    const unitInput = document.getElementById("skin-frequency-unit");
    const error = document.getElementById("skin-lookup-error");
    const result = document.getElementById("skin-lookup-result");
    const status = document.getElementById("skin-lookup-status");
    const detail = document.getElementById("skin-lookup-detail");
    const clear = () => {
        error.hidden = true;
        result.hidden = true;
        frequencyInput.removeAttribute("aria-invalid");
    };
    form.addEventListener("input", clear);
    form.addEventListener("change", clear);
    form.addEventListener("submit", event => {
        event.preventDefault();
        clear();
        const frequency = frequencyInHz(frequencyInput.value, unitInput.value);
        if (frequency === null) {
            error.textContent = "Enter a valid positive frequency, such as 1 or 1e-3.";
            error.hidden = false;
            frequencyInput.setAttribute("aria-invalid", "true");
            return;
        }
        const values = lookupSkinOptics(frequency);
        if (values === null) {
            error.textContent = "Frequency is outside the tabulated range of 10 Hz to 1e17 Hz. No extrapolation is provided.";
            error.hidden = false;
            frequencyInput.setAttribute("aria-invalid", "true");
            return;
        }
        status.textContent = `${values.exact ? "Published table entry" : "Interpolated estimate"} · ${frequency.toExponential(5)} Hz`;
        document.getElementById("skin-result-n").textContent = values.n.toFixed(6);
        document.getElementById("skin-result-k").textContent = values.k.toExponential(5);
        detail.textContent = values.exact
            ? `Table log₁₀(f / Hz) = ${values.lower.toFixed(6)}; log₁₀(k) = ${values.logK.toFixed(6)}.`
            : `Interpolated between table log₁₀(f / Hz) = ${values.lower.toFixed(6)} and ${values.upper.toFixed(6)}.`;
        result.hidden = false;
    });
}
