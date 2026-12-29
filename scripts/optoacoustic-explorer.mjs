import { gaussianResponse, matchedModel } from "./optoacoustic-model.mjs";

const form = document.getElementById("model-controls");
const error = document.getElementById("model-error");
const results = document.getElementById("model-results");
const ns = "http://www.w3.org/2000/svg";
const colors = ["#9de5d9", "#ffca96", "#b3baff"];

function node(name, attrs, text) {
    const el = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
}

function plot(id, series, xLabel, yLabel, marker) {
    const svg = document.getElementById(id);
    svg.replaceChildren();
    const allX = series.flatMap(item => item.points.map(p => p[0]));
    const allY = series.flatMap(item => item.points.map(p => p[1]));
    const xmin = Math.min(...allX), xmax = Math.max(...allX);
    let ymin = Math.min(0, ...allY), ymax = Math.max(0, ...allY);
    const padding = (ymax - ymin || 1) * 0.1;
    ymin -= padding; ymax += padding;
    const x = value => 76 + 640 * (value - xmin) / (xmax - xmin);
    const y = value => 240 - 190 * (value - ymin) / (ymax - ymin);
    svg.append(node("rect", { x: 0, y: 0, width: 750, height: 300, fill: "#0a1926" }));
    for (let i = 0; i <= 4; i++) {
        const xv = xmin + (xmax - xmin) * i / 4;
        const yv = ymin + (ymax - ymin) * i / 4;
        svg.append(node("line", { x1: 76, x2: 716, y1: y(yv), y2: y(yv), stroke: "#354d5e" }));
        svg.append(node("text", { x: 68, y: y(yv) + 4, "text-anchor": "end", fill: "#c4d4de", "font-size": 11 }, yv.toPrecision(3)));
        svg.append(node("text", { x: x(xv), y: 257, "text-anchor": "middle", fill: "#c4d4de", "font-size": 11 }, xv.toPrecision(3)));
    }
    if (marker !== undefined && marker >= xmin && marker <= xmax) {
        svg.append(node("line", { x1: x(marker), x2: x(marker), y1: 50, y2: 240, stroke: "#ff9393", "stroke-dasharray": "5 4" }));
    }
    series.forEach((item, index) => {
        const points = item.points.map(p => `${x(p[0])},${y(p[1])}`).join(" ");
        svg.append(node("polyline", { points, fill: "none", stroke: colors[index], "stroke-width": 2.5 }));
        svg.append(node("text", { x: 80 + index * 205, y: 25, fill: colors[index], "font-size": 12 }, item.name));
    });
    svg.append(node("text", { x: 400, y: 288, "text-anchor": "middle", fill: "#e6eef1", "font-size": 12 }, xLabel));
    svg.append(node("text", { x: 12, y: 42, fill: "#e6eef1", "font-size": 12 }, yLabel));
}

function samples(start, end, n, fn) {
    return Array.from({ length: n }, (_, i) => {
        const x = start + (end - start) * i / (n - 1);
        return [x, fn(x)];
    });
}

function update() {
    error.textContent = "";
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const delta = Number(data.delta), beta = Number(data.beta), radius = Number(data.radius);
    const tau = Number(data.tau), lower = Number(data.lower), upper = Number(data.upper);
    if (![delta, beta, radius, tau, lower, upper].every(Number.isFinite) || lower >= upper) {
        error.textContent = "The band minimum must be smaller than its maximum, and all values must be finite.";
        results.hidden = true;
        return;
    }
    const q = Math.PI ** -1.5;
    const model = matchedModel(beta, radius, tau, lower, upper);
    const lengths = samples(0.2, 2, 101, d => Math.abs(gaussianResponse(d, beta, radius, tau)));
    const best = lengths.reduce((a, b) => b[1] > a[1] ? b : a);
    const value = gaussianResponse(delta, beta, radius, tau);
    const baselineAtDetector = model.response(model.baseline, radius);
    document.getElementById("model-summary").textContent =
        `L = ${Math.sqrt(delta * delta + 4 * beta).toFixed(4)}; K = ${value.toExponential(5)}; ` +
        `grid maximum |K| = ${best[1].toExponential(5)} at Δ = ${best[0].toFixed(3)} ` +
        `(101 samples, including endpoints).`;
    document.getElementById("match-summary").textContent =
        `For E = 1, ||W|| = ${model.norm.toExponential(5)} and the matched detector response equals this bound. ` +
        `The band-limited Gaussian comparison gives ${baselineAtDetector.toExponential(5)}.`;
    const end = Math.max(3, radius + tau + 0.5);
    plot("plot-spectrum", [
        { name: "source PΔ(s)", points: samples(0, 3, 151, s => q * Math.exp(-(Math.PI ** 2) * delta ** 2 * s ** 2)) },
        { name: "thermal filter", points: samples(0, 3, 151, s => Math.exp(-4 * Math.PI ** 2 * beta * s ** 2)) }
    ], "spatial frequency s", "value");
    plot("plot-width", [{ name: "|K|, sampled", points: lengths }], "source width Δ", "|K|", delta);
    plot("plot-match", [
        { name: "matched P*(s)", points: samples(lower, upper, 151, model.matched) },
        { name: "detector weight W(s)", points: samples(lower, upper, 151, model.weight) },
        { name: "baseline P(s)", points: samples(lower, upper, 151, model.baseline) }
    ], "band-limited frequency s", "spectral value");
    plot("plot-detector", [
        { name: "matched response", points: samples(0, end, 101, r => model.response(model.matched, r)) },
        { name: "baseline response", points: samples(0, end, 101, r => model.response(model.baseline, r)) }
    ], "observation radius r", "K", radius);
    plot("plot-radius", [
        { name: "current τ", points: samples(0, end, 101, r => gaussianResponse(delta, beta, r, tau)) },
        { name: "τ = 0", points: samples(0, end, 101, r => gaussianResponse(delta, beta, r, 0)) }
    ], "observation radius r", "K", tau);
    results.hidden = false;
}

form.addEventListener("input", () => {
    results.hidden = true;
    error.textContent = "";
});
form.addEventListener("submit", event => {
    event.preventDefault();
    try {
        update();
    } catch (exception) {
        results.hidden = true;
        error.textContent = `Unable to calculate the graphs: ${exception.message}`;
    }
});
form.requestSubmit();
