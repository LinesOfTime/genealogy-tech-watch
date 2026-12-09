"""Collect external evidence without modifying the catalogue."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen, HTTPRedirectHandler, build_opener
from urllib.parse import urlsplit

LIMIT = 2 * 1024 * 1024
HOSTS = {"services.familio.org", "www.genealogia.fi", "seco.cs.aalto.fi", "geneteka.genealodzy.pl", "api.finna.fi", "www.kiwi.fi"}

def validate_url(url):
    p = urlsplit(url)
    if p.scheme != "https" or p.hostname not in HOSTS or p.username or p.password or p.port:
        raise ValueError("URL outside source allowlist")
    return url

class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def collect(url):
    validate_url(url)
    with build_opener(Redirect()).open(Request(url, headers={"User-Agent": "GenealogyTechWatch/1.0"}), timeout=30) as response:
        if response.status != 200:
            raise ValueError("HTTP status not 200")
        raw = response.read(LIMIT + 1)
        if not raw or len(raw) > LIMIT:
            raise ValueError("Empty or oversized response")
        content = raw.decode(response.headers.get_content_charset() or "utf-8", errors="strict")
        if not content.strip():
            raise ValueError("Empty source text")
        return {"url": url, "final_url": response.geturl(), "checked_at": datetime.now(timezone.utc).isoformat(), "http_status": response.status, "content": content}

def main():
    queue = json.loads(Path("data/external-source-queue.json").read_text(encoding="utf-8"))
    out = Path("external-source-output")
    out.mkdir(exist_ok=False)
    report = []
    for name, url in queue.items():
        try:
            if not name.isascii() or not name.isalnum():
                raise ValueError("Invalid source name")
            snapshot = collect(url)
            raw = json.dumps(snapshot, ensure_ascii=False).encode("utf-8")
            (out / (name + ".json")).write_bytes(raw)
            report.append({"name": name, "url": url, "sha256": hashlib.sha256(raw).hexdigest()})
        except Exception as exc:
            report.append({"name": name, "url": url, "error": str(exc)})
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    if any("error" in row for row in report):
        raise SystemExit(1)

if __name__ == "__main__":
    main()
