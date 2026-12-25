import unittest
from unittest.mock import patch
import privacy
import guide
import sources

class PrivacyTests(unittest.TestCase):
    def test_secret_patterns(self):
        for secret in ("-----BEGIN PRIVATE KEY-----","api_key=abcdefghijklmnopqr","AKIA"+"X"*16,"ghp_"+"a"*30):
            with self.subTest(secret=secret), self.assertRaises(ValueError):
                privacy.assert_shareable(secret)
        privacy.assert_shareable("Explain API key concepts.")
    def test_search_rejects_credentials_before_transport(self):
        with patch("sources.urllib.request.build_opener") as open_:
            with self.assertRaises(ValueError):
                sources.acquire({"query":"password=abcdefghijklmnopqr","provider":"wiki","confirm":True})
            open_.assert_not_called()
    def test_model_rejects_credentials_before_transport(self):
        with patch("guide.urllib.request.build_opener") as open_:
            with self.assertRaises(ValueError):
                guide.generate({"tier":"1.7b","max_tokens":100,"prompt":"api_key=abcdefghijklmnopqr"},"local")
            open_.assert_not_called()
