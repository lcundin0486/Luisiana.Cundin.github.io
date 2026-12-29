import test from "node:test";
import assert from "node:assert/strict";
import { sinc, integrate, gaussianResponse, detectorWeight, matchedModel } from "../scripts/optoacoustic-model.mjs";

test("Gaussian forward integral reproduces independent reference values and origin limit", () => {
    for (const [delta, expected] of [[Math.sqrt(.03), -.0015631749449], [Math.sqrt(.24), -.0019724232824], [Math.sqrt(.99), -.0016367669399]]) {
        assert.ok(Math.abs(gaussianResponse(delta, .0025, 1, 2) - expected) < 1e-8);
    }
    assert.ok(Math.abs(gaussianResponse(.6, .05, 0, 1) - gaussianResponse(.6, .05, 1e-7, 1)) < 1e-12);
    assert.ok(gaussianResponse(.6, .05, 2, 0) > 0);
    assert.equal(sinc(0), 1);
});

test("Gaussian forward integral agrees with an independent Dawson closed-form calculation", () => {
    const dawson = x => {
        const n = 200000;
        let sum = 0;
        for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n;
            sum += Math.exp(-x * x * (1 - u * u));
        }
        return x * sum / n;
    };
    for (const [delta, beta, radius, tau] of [
        [.6, .05, 1, 0],
        [.6, .05, 1, 2],
        [.2, .0025, 1, 2],
        [2, .2, 3, 3],
        [.2, .0025, .2, 3],
    ]) {
        const length = Math.sqrt(delta * delta + 4 * beta);
        const exact = (dawson((radius + tau) / length) + dawson((radius - tau) / length)) /
            (4 * Math.PI ** 3.5 * radius * length);
        assert.ok(Math.abs(gaussianResponse(delta, beta, radius, tau) - exact) < 1e-8);
    }
});

test("matched and comparison sources have unit norm, and matched response attains the bound", () => {
    const model = matchedModel(.05, 1, 2, .2, 2);
    const inner = (f, g) => integrate(s => f(s) * g(s) * 4 * Math.PI * s * s, .2, 2);
    assert.ok(Math.abs(inner(model.matched, model.matched) - 1) < 1e-12);
    assert.ok(Math.abs(inner(model.baseline, model.baseline) - 1) < 1e-12);
    assert.ok(Math.abs(model.response(model.matched, 1) - model.norm) < 1e-12);
    assert.ok(Math.abs(model.response(model.baseline, 1)) <= model.norm + 1e-12);
});

test("invalid bands and invalid quadrature are rejected", () => {
    assert.throws(() => matchedModel(.05, 1, 2, 1, .2), RangeError);
    assert.throws(() => detectorWeight(0, .05, 1, 2), RangeError);
    assert.throws(() => integrate(x => x, 0, 1, 3), RangeError);
});
