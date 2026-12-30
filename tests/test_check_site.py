import contextlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "check-site.py"
spec = importlib.util.spec_from_file_location("check_site", SCRIPT)
check_site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_site)


class LinkCheckerTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name).resolve()
        self.original_root = check_site.ROOT
        self.original_pages = check_site.PAGES
        self.addCleanup(self.restore_globals)
        check_site.ROOT = self.root

    def restore_globals(self):
        check_site.ROOT = self.original_root
        check_site.PAGES = self.original_pages

    def check(self, source, destination='<h1 id="section">Title</h1>'):
        index = self.root / "index.html"
        target = self.root / "target.html"
        index.write_text(source, encoding="utf-8")
        target.write_text(destination, encoding="utf-8")
        check_site.PAGES = [index, target]
        with contextlib.redirect_stdout(io.StringIO()):
            check_site.main()

    def test_valid_local_and_external_links(self):
        self.check('<a href="target.html?view=1#section">Local</a>'
                   '<a href="https://example.com/missing">External</a>')

    def test_missing_local_file(self):
        with self.assertRaisesRegex(SystemExit, "missing local target"):
            self.check('<img src="missing.png">')

    def test_missing_fragment(self):
        with self.assertRaisesRegex(SystemExit, "missing fragment"):
            self.check('<a href="target.html#absent">Missing</a>')

    def test_link_outside_repository(self):
        with self.assertRaisesRegex(SystemExit, "link escapes repository"):
            self.check('<a href="../outside.html">Outside</a>')


if __name__ == "__main__":
    unittest.main()
