"""Capture public project pages as review artifacts, never publish or approve."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
from urllib.error import HTTPError
from html.parser import HTMLParser

class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'): self.hidden += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.hidden: self.hidden -= 1
    def handle_data(self, data):
        if not self.hidden and data.strip(): self.parts.append(data.strip())

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'external-capture'
LIMIT = 2 * 1024 * 1024
ALLOWED = {'nashipredki.com', 'glyphforge.com', 'www.geneagenie.be',
           'askgenealogy.com', 'leaves.family', 'treeily.com',
           'huggingface.co', 'pastpaths.se', 'www.pastpaths.se', 'link.springer.com', 'openheritage.online'}

def main():
    OUT.mkdir(exist_ok=True)
    candidates = json.loads((ROOT / 'data/external-source-candidates.json').read_text(encoding='utf-8'))
    manifest = []
    for i, card in enumerate(candidates, 1):
        url = card['url']
        entry = {'name': card['name'], 'url': url}
        try:
            p = urlsplit(url)
            if p.scheme != 'https' or p.hostname not in ALLOWED or p.username or p.password:
                raise ValueError('Unexpected source URL')
            request = Request(url, headers={'User-Agent': 'GenealogyTechWatch/1.0 public research'})
            with urlopen(request, timeout=25) as response:
                raw = response.read(LIMIT + 1)
                if len(raw) > LIMIT:
                    raise ValueError('Response exceeds size limit')
                entry.update(http_status=response.status, final_url=response.geturl(),
                             checked_at=datetime.now(timezone.utc).isoformat(),
                             content_type=response.headers.get('Content-Type', ''),
                             bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())
                if response.status != 200 or not raw:
                    raise ValueError('Unsuccessful or empty response')
                path = OUT / f'source-{i}.html'
                path.write_bytes(raw)
                entry['file'] = path.name
                parser = VisibleText()
                parser.feed(raw.decode('utf-8', errors='replace'))
                extracted = '\n'.join(parser.parts)
                (OUT / f'source-{i}.txt').write_text(extracted, encoding='utf-8')
                print(json.dumps({'url': url, 'visible_text_excerpt': extracted[:12000]}, ensure_ascii=False))
        except Exception as exc:
            entry['error'] = str(exc)
            if isinstance(exc, HTTPError):
                entry['http_status'] = exc.code
        manifest.append(entry)
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return int(any('error' in row for row in manifest))

if __name__ == '__main__':
    raise SystemExit(main())
