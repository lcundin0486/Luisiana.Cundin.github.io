import test from "node:test";
import assert from "node:assert/strict";
import { mixToMono, matchLevel, encodeWav } from "../scripts/wavelet-project.mjs";
import { fft, analyzeMorlet, synthesizeMorlet } from "../scripts/morlet-transform.mjs";

const SAMPLE_RATE = 44100;

test("stereo channels are averaged without changing sample count", () => {
    const mono = mixToMono([Float32Array.of(1, -0.5), Float32Array.of(-1, 0.5)]);
    assert.deepEqual(mono, Float32Array.of(0, 0));
    assert.throws(() => mixToMono([]), RangeError);
    assert.throws(() => mixToMono([Float32Array.of(1), Float32Array.of(1, 2)]), RangeError);
});

test("the complex FFT round trips both components", () => {
    const real = Float64Array.of(1, 2, 3, 4);
    const imag = Float64Array.of(0, 0.5, -1, 0);
    const initialReal = real.slice(), initialImag = imag.slice();
    fft(real, imag);
    fft(real, imag, true);
    for (let i = 0; i < real.length; i++) {
        assert.ok(Math.abs(real[i] - initialReal[i]) < 1e-12);
        assert.ok(Math.abs(imag[i] - initialImag[i]) < 1e-12);
    }
});

test("complex Morlet scale selection reconstructs the selected tone", () => {
    const sampleRate = 16000;
    const samples = Float32Array.from({ length: 4096 }, (_, i) =>
        0.3 * Math.sin(2 * Math.PI * 4000 * i / sampleRate + 0.4) +
        0.3 * Math.sin(2 * Math.PI * 1000 * i / sampleRate));
    const analysis = analyzeMorlet(samples, sampleRate);
    assert.ok(analysis.maximum > 0);
    assert.equal(analysis.scalogram.length, 28 * analysis.columns);
    const filtered = synthesizeMorlet(analysis, 4000, 400);
    assert.equal(filtered.length, samples.length);
    const amplitude = frequency => {
        let re = 0, im = 0;
        for (let i = 128; i < filtered.length - 128; i++) {
            re += filtered[i] * Math.cos(2 * Math.PI * frequency * i / sampleRate);
            im += filtered[i] * Math.sin(2 * Math.PI * frequency * i / sampleRate);
        }
        return Math.hypot(re, im);
    };
    assert.ok(amplitude(4000) > 5 * amplitude(1000));
    const broad = synthesizeMorlet(analysis, 4000, 1e9);
    let error = 0, energy = 0;
    for (let i = 64; i < samples.length - 64; i++) {
        error += (samples[i] - broad[i]) ** 2;
        energy += samples[i] ** 2;
    }
    assert.ok(Math.sqrt(error / energy) < 0.003);
    assert.throws(() => synthesizeMorlet(analysis, sampleRate / 2, 400), RangeError);
    assert.ok(filtered.every(value => Number.isFinite(value) && Math.abs(value) <= 1));
    const wav = new DataView(encodeWav(filtered, SAMPLE_RATE));
    assert.equal(wav.getUint32(24, true), SAMPLE_RATE);
    assert.equal(wav.getUint16(22, true), 1);
    assert.equal(wav.getUint32(40, true), filtered.length * 2);
});

test("level matching restores RMS where possible and limits peaks without clipping", () => {
    const reference = Float32Array.of(0.5, 0.5, 0.5, 0.5);
    const quiet = Float32Array.of(0.1, 0.1, 0.1, 0.1);
    const matched = matchLevel(reference, quiet);
    assert.ok(Math.abs(matched.samples[0] - 0.5) < 1e-6);
    assert.equal(matched.limited, false);

    const peaky = matchLevel(reference, Float32Array.of(0.5, 0, 0, 0));
    assert.equal(peaky.limited, true);
    assert.ok(Math.abs(peaky.samples[0] - 0.98) < 1e-6);
    const silent = matchLevel(reference, new Float32Array(4));
    assert.deepEqual(silent.samples, new Float32Array(4));
    assert.equal(silent.gain, 1);
});
