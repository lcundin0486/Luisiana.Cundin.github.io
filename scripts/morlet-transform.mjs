const OMEGA_0 = 6;
const SCALE_COUNT = 28;
const COLUMNS = 384;

export function fft(real, imag, inverse = false) {
    const n = real.length;
    if (n !== imag.length || n < 1 || (n & (n - 1)) !== 0) throw new RangeError("FFT length must be a power of two.");
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            [real[i], real[j]] = [real[j], real[i]];
            [imag[i], imag[j]] = [imag[j], imag[i]];
        }
    }
    for (let size = 2; size <= n; size *= 2) {
        const angle = (inverse ? 2 : -2) * Math.PI / size;
        const stepReal = Math.cos(angle), stepImag = Math.sin(angle);
        for (let start = 0; start < n; start += size) {
            let wr = 1, wi = 0;
            for (let j = 0; j < size / 2; j++) {
                const even = start + j, odd = even + size / 2;
                const tr = wr * real[odd] - wi * imag[odd];
                const ti = wr * imag[odd] + wi * real[odd];
                real[odd] = real[even] - tr; imag[odd] = imag[even] - ti;
                real[even] += tr; imag[even] += ti;
                const next = wr * stepReal - wi * stepImag;
                wi = wr * stepImag + wi * stepReal; wr = next;
            }
        }
    }
    if (inverse) for (let i = 0; i < n; i++) { real[i] /= n; imag[i] /= n; }
}

function response(bin, size, sampleRate, center) {
    const frequency = (bin <= size / 2 ? bin : bin - size) * sampleRate / size;
    const scale = OMEGA_0 * sampleRate / (2 * Math.PI * center);
    const scaled = scale * 2 * Math.PI * frequency / sampleRate;
    return Math.sqrt(scale) * (Math.exp(-0.5 * (scaled - OMEGA_0) ** 2) -
        Math.exp(-0.5 * OMEGA_0 ** 2) * Math.exp(-0.5 * scaled ** 2));
}

export function analyzeMorlet(samples, sampleRate, onProgress = () => {}) {
    if (!samples.length || sampleRate < 4000) throw new RangeError("Audio is empty or its sample rate is too low.");
    let size = 1;
    while (size < samples.length + 2048) size *= 2;
    const real = new Float64Array(size), imag = new Float64Array(size);
    real.set(samples);
    fft(real, imag);
    const highest = Math.min(10000, sampleRate * 0.45);
    const centers = Float64Array.from({ length: SCALE_COUNT }, (_, i) =>
        500 * (highest / 500) ** (i / (SCALE_COUNT - 1)));
    const denominator = new Float64Array(size / 2);
    const scalogram = new Float32Array(SCALE_COUNT * COLUMNS);
    let maximum = 0;
    for (let j = 0; j < centers.length; j++) {
        const wr = new Float64Array(size), wi = new Float64Array(size);
        for (let k = 0; k < size; k++) {
            const h = response(k, size, sampleRate, centers[j]);
            wr[k] = real[k] * h;
            wi[k] = imag[k] * h;
            if (k < size / 2) denominator[k] += h * h;
        }
        fft(wr, wi, true);
        for (let col = 0; col < COLUMNS; col++) {
            const start = Math.floor(col * samples.length / COLUMNS);
            const end = Math.floor((col + 1) * samples.length / COLUMNS);
            let energy = 0;
            for (let i = start; i < end; i++) energy += wr[i] ** 2 + wi[i] ** 2;
            const magnitude = Math.sqrt(energy / Math.max(1, end - start));
            scalogram[j * COLUMNS + col] = magnitude;
            maximum = Math.max(maximum, magnitude);
        }
        onProgress(j + 1, centers.length);
    }
    return { real, imag, denominator, centers, scalogram, maximum, sampleRate, length: samples.length, columns: COLUMNS };
}

export function synthesizeMorlet(analysis, center, width) {
    const { real, imag, denominator, centers, sampleRate, length } = analysis;
    if (!(center > 0 && center < sampleRate / 2 && width > 0)) throw new RangeError("Invalid scale selection.");
    const size = real.length;
    const resultReal = new Float64Array(size), resultImag = new Float64Array(size);
    let maxDenominator = 0;
    for (let k = 0; k < denominator.length; k++) maxDenominator = Math.max(maxDenominator, denominator[k]);
    for (let k = 1; k < size / 2; k++) {
        if (denominator[k] <= maxDenominator * 1e-10) continue;
        let selected = 0;
        for (const frequency of centers) {
            const h = response(k, size, sampleRate, frequency);
            const weight = Math.exp(-0.5 * ((frequency - center) / width) ** 2);
            selected += weight * h * h;
        }
        const gain = selected / denominator[k];
        resultReal[k] = real[k] * gain;
        resultImag[k] = imag[k] * gain;
        resultReal[size - k] = resultReal[k];
        resultImag[size - k] = -resultImag[k];
    }
    fft(resultReal, resultImag, true);
    return Float32Array.from(resultReal.subarray(0, length));
}
