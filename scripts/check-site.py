#!/usr/bin/env python3
"""Check local HTML links, assets, and fragment identifiers."""

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent.parent
PAGES = sorted(ROOT.glob("*.html"))
PAGES += sorted((ROOT / "papers").glob("*.html"))
PAGES += sorted((ROOT / "Experiment").glob("*.html"))


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.references = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("name"):
            self.ids.add(attrs["name"])
        for attr in ("href", "src"):
            if attrs.get(attr):
                self.references.append((attrs[attr], self.getpos()[0]))


def main():
    pages = {}
    errors = []
    for path in PAGES:
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        pages[path.resolve()] = page

    for path, page in pages.items():
        for reference, line in page.references:
            url = urlsplit(reference)
            if url.scheme or url.netloc:
                continue
            name = unquote(url.path)
            target = path
            if name:
                target = ((ROOT if name.startswith("/") else path.parent) / name.lstrip("/")).resolve()
            if not target.is_relative_to(ROOT):
                errors.append(f"{path.relative_to(ROOT)}:{line}: link escapes repository: {reference}")
                continue
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                errors.append(f"{path.relative_to(ROOT)}:{line}: missing local target: {reference}")
            elif url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids:
                errors.append(f"{path.relative_to(ROOT)}:{line}: missing fragment: {reference}")

    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Checked local links and assets on {len(pages)} pages.")


if __name__ == "__main__":
    main()
