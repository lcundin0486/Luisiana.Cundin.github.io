export function mixToMono(channels) {
    if (!channels.length || channels.some(channel => channel.length !== channels[0].length)) {
        throw new RangeError("Audio channels must have the same length.");
    }
    const mono = new Float32Array(channels[0].length);
    for (const channel of channels) {
        for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / channels.length;
    }
    return mono;
}

export function matchLevel(reference, filtered, peakLimit = 0.98) {
    if (reference.length !== filtered.length || !(peakLimit > 0 && peakLimit <= 1)) {
        throw new RangeError("Audio lengths must match and peak limit must be in (0, 1].");
    }
    let referenceEnergy = 0;
    let filteredEnergy = 0;
    let peak = 0;
    for (let i = 0; i < reference.length; i++) {
        referenceEnergy += reference[i] ** 2;
        filteredEnergy += filtered[i] ** 2;
        peak = Math.max(peak, Math.abs(filtered[i]));
    }
    if (filteredEnergy === 0) return { samples: filtered, gain: 1, limited: false };
    const desiredGain = Math.sqrt(referenceEnergy / filteredEnergy);
    const gain = Math.min(desiredGain, peakLimit / peak);
    return {
        samples: Float32Array.from(filtered, sample => sample * gain),
        gain,
        limited: gain < desiredGain
    };
}

export function encodeWav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const text = (offset, value) => {
        for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    };
    text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true);
    text(8, "WAVE"); text(12, "fmt "); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, "data"); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
        const sample = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + 2 * i, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
    }
    return buffer;
}

function drawWave(canvas, samples) {
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = "#44536c";
    context.beginPath(); context.moveTo(0, height / 2); context.lineTo(width, height / 2); context.stroke();
    context.strokeStyle = "#aab6ff";
    context.beginPath();
    for (let x = 0; x < width; x++) {
        const start = Math.floor(x * samples.length / width);
        const end = Math.floor((x + 1) * samples.length / width);
        let min = 0, max = 0;
        for (let i = start; i < end; i++) { min = Math.min(min, samples[i]); max = Math.max(max, samples[i]); }
        context.moveTo(x, height / 2 - max * height * 0.48);
        context.lineTo(x, height / 2 - min * height * 0.48);
    }
    context.stroke();
}

function drawScalogram(canvas, data) {
    canvas.width = data.columns;
    canvas.height = data.scales;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(data.columns, data.scales);
    for (let row = 0; row < data.scales; row++) {
        for (let col = 0; col < data.columns; col++) {
            const value = data.values[row * data.columns + col] / (data.maximum || 1);
            const level = Math.max(0, Math.min(1, (20 * Math.log10(Math.max(value, 1e-3)) + 60) / 60));
            const index = ((data.scales - 1 - row) * data.columns + col) * 4;
            pixels.data[index] = Math.round(20 + 225 * level);
            pixels.data[index + 1] = Math.round(25 + 155 * level ** 1.6);
            pixels.data[index + 2] = Math.round(45 + 110 * (1 - Math.abs(2 * level - 1)));
            pixels.data[index + 3] = 255;
        }
    }
    context.putImageData(pixels, 0, 0);
    document.getElementById("scale-range").textContent =
        `${Math.round(data.maxFrequency)} Hz (top) to ${Math.round(data.minFrequency)} Hz (bottom), logarithmic`;
}

async function init() {
    const frequency = document.getElementById("frequency");
    const bandwidth = document.getElementById("bandwidth");
    const status = document.getElementById("status");
    const originalAudio = document.getElementById("original-audio");
    const filteredAudio = document.getElementById("filtered-audio");
    const applyButton = document.getElementById("apply-filter");
    let filteredUrl;
    let original;
    let sampleRate;
    try {
        const response = await fetch(new URL("../assets/XC1204657-cape-white-eye.wav", import.meta.url));
        if (!response.ok) throw new Error(`Recording download failed (HTTP ${response.status}).`);
        const context = new AudioContext({ sampleRate: 44100 });
        try {
            const audio = await context.decodeAudioData(await response.arrayBuffer());
            const mono = mixToMono(Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)));
            const monoBuffer = context.createBuffer(1, mono.length, audio.sampleRate);
            monoBuffer.copyToChannel(mono, 0);
            const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * 22050), 22050);
            const source = offline.createBufferSource();
            source.buffer = monoBuffer;
            source.connect(offline.destination);
            source.start();
            const resampled = await offline.startRendering();
            sampleRate = resampled.sampleRate;
            original = resampled.getChannelData(0).slice();
        } finally {
            await context.close();
        }
    } catch (error) {
        status.textContent = `Unable to load recording: ${error.message}`;
        document.getElementById("audio-details").textContent = "Recording unavailable.";
        return;
    }
    const urlFor = samples => URL.createObjectURL(new Blob([encodeWav(samples, sampleRate)], { type: "audio/wav" }));
    originalAudio.src = urlFor(original);
    drawWave(document.getElementById("original-wave"), original);
    document.getElementById("audio-details").textContent =
        `Processing rate: ${sampleRate.toLocaleString()} Hz · Duration: ${(original.length / sampleRate).toFixed(2)} seconds · Mono mix`;
    frequency.max = Math.min(9000, Math.floor((sampleRate / 2 - 1) / 10) * 10);
    const updateLabels = () => {
        document.getElementById("frequency-value").textContent = `${frequency.value} Hz`;
        document.getElementById("bandwidth-value").textContent = `${bandwidth.value} Hz`;
        status.textContent = "Settings changed. Select Apply filter to update the filtered audio.";
    };
    frequency.addEventListener("input", updateLabels);
    bandwidth.addEventListener("input", updateLabels);
    let worker;
    try {
        worker = new Worker(new URL("./morlet-worker.mjs", import.meta.url), { type: "module" });
    } catch (error) {
        status.textContent = `Unable to start wavelet analysis: ${error.message}`;
        return;
    }
    const setBusy = busy => {
        frequency.disabled = busy;
        bandwidth.disabled = busy;
        applyButton.disabled = busy;
    };
    worker.addEventListener("error", event => {
        status.textContent = `Wavelet worker failed: ${event.message}`;
        setBusy(true);
    });
    worker.addEventListener("message", event => {
        const data = event.data;
        if (data.type === "progress") {
            status.textContent = `Analyzing complex Morlet scales: ${data.done} of ${data.total}…`;
        } else if (data.type === "scalogram") {
            drawScalogram(document.getElementById("scalogram"), data);
            apply();
        } else if (data.type === "output") {
            const matched = matchLevel(original, data.samples);
            const newUrl = urlFor(matched.samples);
            filteredAudio.pause();
            filteredAudio.src = newUrl;
            if (filteredUrl) URL.revokeObjectURL(filteredUrl);
            filteredUrl = newUrl;
            drawWave(document.getElementById("filtered-wave"), matched.samples);
            const gainDb = matched.gain > 0 ? `${(20 * Math.log10(matched.gain)).toFixed(1)} dB` : "muted";
            status.textContent = `Reconstructed around ${frequency.value} Hz, width ${bandwidth.value} Hz. Level adjustment: ${gainDb}${matched.limited ? " (peak limited)" : ""}.`;
            setBusy(false);
        } else if (data.type === "error") {
            status.textContent = `Wavelet processing failed: ${data.message}`;
            setBusy(false);
        }
    });
    function apply() {
        setBusy(true);
        status.textContent = "Reconstructing from the selected Morlet scales…";
        worker.postMessage({ type: "synthesize", center: Number(frequency.value), width: Number(bandwidth.value) });
    }
    applyButton.addEventListener("click", apply);
    status.textContent = "Starting complex Morlet analysis…";
    const samples = original.slice();
    worker.postMessage({ type: "analyze", samples, sampleRate }, [samples.buffer]);
}

if (typeof document !== "undefined") init();
