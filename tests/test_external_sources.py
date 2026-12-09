import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from collect_external_sources import validate_url

class ExternalSourceTests(unittest.TestCase):
    def test_allowed(self):
        self.assertEqual(validate_url("https://api.finna.fi/"), "https://api.finna.fi/")
    def test_rejected(self):
        for url in ["http://api.finna.fi/", "https://example.com/", "https://user@api.finna.fi/", "https://api.finna.fi:8443/"]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                validate_url(url)
