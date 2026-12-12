# Six server-side examples

From the repository root use Node 20+, export AIHACKR_API_KEY privately, and replace URL with one permitted public HTTP(S) page. The default is the AIHackr quickstart. Each command is independent.

| Command | Result | Successful credits |
|---|---|---|
| node examples/index.mjs markdown URL | Markdown to stdout, suitable for redirection to a file | 1 |
| node examples/index.mjs rag URL | JSON records for an index, deterministic ID per source and chunk number | 1 |
| node examples/index.mjs product URL | Product name, price and currency when visible, with a source | 5 |
| node examples/index.mjs article URL | Headline, byline and publication date when present | 5 |
| node examples/index.mjs monitor URL PREVIOUS_HASH | Omit the hash for a baseline. Save the returned SHA-256 for the next run | 1 |
| node examples/index.mjs research URL | One bounded evidence packet for agent review and up to five possible sources | 2 |

Do not execute retrieved HTML, follow suggested links automatically or log sensitive results. Check currency, dates and evidence manually. Chunking here is character-based. Review boundaries and duplicates before indexing. On 429 honor Retry-After. Check job history before repeating failed operations. An error exits nonzero. No scheduler, model or vector store is required. See LICENSE.
