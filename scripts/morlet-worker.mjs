import { analyzeMorlet, synthesizeMorlet } from "./morlet-transform.mjs";

let analysis;
self.addEventListener("message", event => {
    try {
        const { type, samples, sampleRate, center, width } = event.data;
        if (type === "analyze") {
            analysis = analyzeMorlet(samples, sampleRate, (done, total) => {
                if (done % 4 === 0 || done === total) self.postMessage({ type: "progress", done, total });
            });
            self.postMessage({
                type: "scalogram", values: analysis.scalogram, columns: analysis.columns,
                scales: analysis.centers.length, maximum: analysis.maximum,
                minFrequency: analysis.centers[0], maxFrequency: analysis.centers[analysis.centers.length - 1]
            });
        } else if (type === "synthesize") {
            if (!analysis) throw new Error("Wavelet analysis has not finished.");
            const output = synthesizeMorlet(analysis, center, width);
            self.postMessage({ type: "output", samples: output }, [output.buffer]);
        }
    } catch (error) {
        self.postMessage({ type: "error", message: error.message });
    }
});
