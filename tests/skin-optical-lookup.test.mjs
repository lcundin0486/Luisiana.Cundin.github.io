import test from "node:test";
import assert from "node:assert/strict";
import { skinOpticalData } from "../scripts/skin-optical-data.mjs";
import { frequencyInHz, lookupSkinOptics } from "../scripts/skin-optical-lookup.mjs";

test("the complete published table is ordered and preserves representative entries", () => {
    assert.equal(skinOpticalData.length, 334);
    assert.ok(skinOpticalData.every((row, i) => i === 0 || row[0] > skinOpticalData[i - 1][0]));
    for (const [logFrequency, n, logK] of [
        [1, 8.939578, -6.714351],
        [10.858590, 3.938295, 0.174631],
        [13.323230, 1.267251, -0.421281],
        [14.517590, 1.401684, -5.877865],
        [17, 1.006096, -4.324606],
    ]) {
        const value = lookupSkinOptics(10 ** logFrequency);
        assert.equal(value.exact, true);
        assert.equal(value.n, n);
        assert.equal(value.logK, logK);
        assert.equal(value.k, 10 ** logK);
    }
});

test("interpolation is linear in log frequency for n and log k", () => {
    const lower = skinOpticalData.find(row => row[0] === 11.967680);
    const upper = skinOpticalData.find(row => row[0] === 12.090910);
    const value = lookupSkinOptics(10 ** ((lower[0] + upper[0]) / 2));
    assert.equal(value.exact, false);
    assert.ok(Math.abs(value.n - (lower[1] + upper[1]) / 2) < 1e-12);
    assert.ok(Math.abs(value.logK - (lower[2] + upper[2]) / 2) < 1e-12);
    assert.ok(Math.abs(value.k - 10 ** value.logK) < 1e-12);
    assert.equal(value.lower, lower[0]);
    assert.equal(value.upper, upper[0]);
});

test("frequency conversion and bounds reject invalid values without extrapolation", () => {
    assert.equal(frequencyInHz("1.5", "THz"), 1.5e12);
    assert.equal(frequencyInHz("5e14", "Hz"), 5e14);
    for (const input of ["", "0", "-1", "Infinity", "0x10", "2oops", "1e999"]) {
        assert.equal(frequencyInHz(input, "Hz"), null);
    }
    assert.equal(frequencyInHz("1", "invalid"), null);
    for (const frequency of [0, -1, 9.99, 1e17 + 16, 1.001e17, NaN, Infinity]) {
        assert.equal(lookupSkinOptics(frequency), null);
    }
    assert.equal(lookupSkinOptics(10).exact, true);
    assert.equal(lookupSkinOptics(1e17).exact, true);
});
