const PI = Math.PI;
const Q = PI ** -1.5;

export function sinc(x) {
    return Math.abs(x) < 1e-8 ? 1 - x * x / 6 : Math.sin(x) / x;
}

export function integrate(fn, start, end, intervals = 800) {
    if (!(Number.isInteger(intervals) && intervals > 0 && intervals % 2 === 0 && end > start)) {
        throw new RangeError("Integration requires an increasing interval and a positive even interval count.");
    }
    const step = (end - start) / intervals;
    let sum = fn(start) + fn(end);
    for (let i = 1; i < intervals; i++) sum += (i % 2 ? 4 : 2) * fn(start + i * step);
    return sum * step / 3;
}

export function gaussianResponse(delta, beta, radius, tau) {
    if (!(delta > 0 && beta >= 0 && radius >= 0 && tau >= 0)) throw new RangeError("Invalid Gaussian parameters.");
    const length = Math.sqrt(delta * delta + 4 * beta);
    const end = 8 / length;
    const intervals = 2 * Math.ceil(Math.max(4000, 16 * end * (radius + tau)) / 2);
    return Q * integrate(
        s => s * Math.exp(-PI * PI * length * length * s * s) *
            Math.cos(2 * PI * s * tau) * sinc(2 * PI * s * radius),
        0, end, intervals
    );
}

export function detectorWeight(s, beta, radius, tau) {
    if (!(s > 0 && beta >= 0 && radius >= 0 && tau >= 0)) throw new RangeError("Invalid detector parameters.");
    return Math.exp(-4 * PI * PI * beta * s * s) *
        Math.cos(2 * PI * s * tau) * sinc(2 * PI * s * radius) / (4 * PI * s);
}

export function matchedModel(beta, radius, tau, lower, upper) {
    if (!(lower > 0 && upper > lower)) throw new RangeError("The frequency band must have 0 < minimum < maximum.");
    const weight = s => detectorWeight(s, beta, radius, tau);
    const measure = s => 4 * PI * s * s;
    const inner = (f, g) => integrate(s => f(s) * g(s) * measure(s), lower, upper);
    const norm = Math.sqrt(inner(weight, weight));
    if (!(norm > 0 && Number.isFinite(norm))) throw new RangeError("Detector weight has zero or invalid norm.");
    const matched = s => weight(s) / norm;
    const delta = 1 / (PI * upper);
    const gaussian = s => Math.exp(-PI * PI * delta * delta * s * s);
    const gaussianNorm = Math.sqrt(inner(gaussian, gaussian));
    const baseline = s => gaussian(s) / gaussianNorm;
    const response = (source, atRadius) => inner(source, s => detectorWeight(s, beta, atRadius, tau));
    return { weight, matched, baseline, norm, delta, response };
}
