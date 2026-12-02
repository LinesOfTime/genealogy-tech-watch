import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from discoveries import repo_key
from catalog_model import classification, schema


class ExternalIdentityTests(unittest.TestCase):
    def test_existing_github_keys(self):
        for value in ('Owner/Repo', 'https://github.com/Owner/Repo.git/',
                      'https://www.github.com/Owner/Repo'):
            self.assertEqual(repo_key(value), 'owner/repo')

    def test_external_domains_and_paths(self):
        self.assertEqual(repo_key('https://www.Example.org/'), 'https://www.example.org')
        self.assertEqual(repo_key('https://example.org/Project/'), 'https://example.org/Project')
        self.assertNotEqual(repo_key('https://example.org/Project'), repo_key('https://example.org/project'))
        self.assertNotEqual(repo_key('https://example.org/a/b'), repo_key('a/b'))

    def test_reject_ambiguous_urls(self):
        for value in ('http://example.org', 'https://user@example.org',
                      'https://example.org:8443', 'https://example.org/?q=a',
                      'https://example.org/#a', 'https://example.org/a/../b',
                      'https://github.com/a/b/blob/main/README.md'):
            self.assertIsNone(repo_key(value), value)

    def test_external_origin_without_inferred_type(self):
        c = classification({'origin': 'Внешний мониторинг', 'section': 'External'}, None)
        self.assertEqual(c['origin'], 'external')
        self.assertEqual(c['primary_type'], 'unknown')
        self.assertIn('external', schema()['items']['properties']['classification']['properties']['origin']['enum'])


if __name__ == '__main__':
    unittest.main()
