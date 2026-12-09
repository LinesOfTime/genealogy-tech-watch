# External Source Collector (experimental)
Run python tools/collect_external_sources.py from the repository root.
The collector reads data/external-source-queue.json, restricts HTTPS hosts and redirects, limits response size, and writes snapshots and SHA-256 hashes to external-source-output/. A failed source makes the run fail; the report preserves individual errors.
The Actions workflow uploads results even on failure. No catalogue or research files are modified. Review actual content, canonical URLs, licensing and specific primary-source paths before building a Watch Updater package. The queue contains preliminary URLs, not verified evidence. No automatic publication is enabled.
Run python -m unittest discover -s tests -p test_external_sources.py -v.
