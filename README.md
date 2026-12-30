# Luisiana.Cundin.github.io

Professional research and engineering portfolio of Luisiana X. Cundin, featuring mathematical physics, applied mathematics, electromagnetics, biophysics, scientific computing, and engineering quality assurance.

The site's publication-focused academic design is inspired by [al-folio](https://github.com/alshedivat/al-folio); it remains a standalone static site rather than a Jekyll migration.

## Knowledge, skills, and abilities

- **Applied mathematics and physics:** Nonlinear partial differential equations, Fourier and spectral analysis, integral transforms, heat transfer, and mathematical modeling of physical systems.
- **Electromagnetics and biophysics:** Dielectric response, electromagnetic interactions with biological tissue, bioheat transfer, dosimetry, and directed-energy effects.
- **Research and scientific computing:** Experimental and statistical design, analysis of scientific data, numerical modeling, signal processing, and development of analytical methods. Projects include [wavelet signal processing](papers/wavelet-project.html) and [optoacoustic models](papers/optoacoustic-variational-model.html).
- **Optics and laboratory work:** Electro-optic Mach–Zehnder devices, semiconductor research, cleanroom laboratory management, deposition, and photolithography. See the [integrated optics project](papers/mach-zehnder.html).
- **Engineering and information management:** Construction quality-assurance inspection, contractual and safety compliance, technical documentation, regulatory analysis, and large-scale electronic records management in a UNIX environment.

Luisiana holds an MS in Applied Physics and a BS in Chemistry from the University of New Orleans. See the [résumé](resume.html) for experience, education, and publications.

## Structure

- `index.html` and `resume.html`: portfolio and résumé.
- `papers/`: research pages and interactive projects. The [Pennes spectral review](papers/pennes-spectral-analysis.html) has a descriptive URL; its former `Qwen_html_20261230_79rqzwlbm.html` address redirects to it.
- `Experiment/`: supplementary research material, including the [Pennes variational-model reading guide](Experiment/pennes-variational-models.html). Existing links to this directory remain valid.
- `css/`: shared academic theme (`portfolio-theme.css`), layout (`main.css`), and specialized page styles. Load the shared theme last when adding a portfolio page; homepage-specific layout rules use the `home-page` body class.
- `js/`, `assets/`: project scripts and media.
- `scripts/`, `tests/`: site checks and numerical tests.

## Local preview and checks

From the repository root, run `python3 -m http.server 8000` and visit <http://localhost:8000/>. An HTTP server is needed for JavaScript modules and media.

Run the same checks used by `.github/workflows/site-checks.yml` on pushes and pull requests:

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
python3 scripts/check-site.py
node scripts/check-mobile.mjs
```

The link checker validates local HTML links, assets, and fragments on root, `papers/`, and `Experiment/` HTML pages; it does not check external websites. The mobile smoke check requires Google Chrome (`google-chrome` on `PATH`, or set `CHROME_PATH` to its executable) and checks those pages at a 390px viewport. It is not a substitute for manual browser and accessibility testing.

The site is published with GitHub Pages from the root of `main`. After a push, check the repository's Actions and Pages settings for build or deployment failures. If an updated style appears stale, refresh the browser cache; stylesheet URLs include version parameters.

## Project notes

The [Wavelet Project](papers/wavelet-project.html) demonstrates a complex Morlet transform and finite-scale reconstruction on a Cape white-eye recording by Jorge Leitão, [XC1204657](https://xeno-canto.org/1204657), licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The mono and filtered adaptations are offered under the same license. Run its signal-processing checks with `node --test tests/wavelet-project.test.mjs`.

The [optoacoustic variational models](papers/optoacoustic-variational-model.html) offer independent mathematical analysis and interactive, dimensionless simulations. Run their numerical checks with `node --test tests/optoacoustic-model.test.mjs`.
