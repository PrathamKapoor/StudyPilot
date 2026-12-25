"""Credential backstop for every outbound request, including the legacy console."""
import re

_PATTERNS = (
    r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----",
    r"\b(?:ghp_|gho_|github_pat_|sk-(?:proj-)?)[A-Za-z0-9_-]{20,}\b",
    r"\bAKIA[A-Z0-9]{16}\b",
    r"\b(?:password|api[_ -]?key|access[_ -]?token|client[_ -]?secret)\s*[:=]\s*[\"']?[^\s\"']{12,}",
)

def assert_shareable(text):
    if not isinstance(text, str) or any(re.search(pattern,text,re.I) for pattern in _PATTERNS):
        raise ValueError("Possible credential detected. Remove it before sharing.")
