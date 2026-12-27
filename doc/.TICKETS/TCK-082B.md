# TCK-082B: Webbläsarren Hybrid-RAG i RAM (BM25 + RRF + gemini-embedding-2 SHA-256 delta-cache)

**Måldomän:** `src/features/path/`
**Målfiler:** `src/features/path/engine/hybridRag.ts`
**Förutsättning:** `TCK-081` (samt del 066B och 082A2) måste vara VERIFIED.

## Scenariotriad (ADR-033)
- **Att följa:** Markdown- och JSON-dokument skivas i RAM, indexeras med BM25 och valfri `gemini-embedding-2`-port (768 dim) samt rankas samman via Reciprocal Rank Fusion (RRF), där oförändrade chunks återanvänder sin SHA-256-cachade vektor utan nya API-anrop.
- **Att vända om:** Vid saknad `EmbeddingProvider`, nätverksfel eller `429`-kvotstopp fångas och redovisas felet i `felOrsak` (aldrig tyst catch) medan sökningen sömlöst faller tillbaka på BM25 i RAM.
- **Att förlikas:** 100 % webbläsarren minneslogik under 250 rader med 0 Node-importer (`node:fs`/`node:crypto`), 0 nya npm-paket och enbart Web Crypto (`globalThis.crypto.subtle`).

## Exakta Kontrakt
- Håll `hybridRag.ts` strikt under 250 rader; importera i Steg 3a direkt från bladfilen `../features/path/engine/hybridRag`.
- Exportera Zod-scheman och `z.infer`-typer:
  - `RagChunkInputSchema = z.object({ id: z.string().min(1), source: z.string().min(1), text: z.string(), heading: z.string().optional() })` och `type RagChunkInput`.
  - `RagSearchResultSchema = z.object({ id: z.string(), source: z.string(), text: z.string(), heading: z.string().optional(), score: z.number(), bm25Score: z.number(), vectorScore: z.number() })` och `type RagSearchResult`.
  - `RagEmbeddingCacheEntrySchema = z.object({ hash: z.string().length(64), embedding: z.array(z.number()), model: z.string(), outputDimensionality: z.number().int().positive() })` och `type RagEmbeddingCacheEntry`.
  - `export interface EmbeddingRequest { model: string; outputDimensionality: number; taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'; texts: string[]; }` och `export type EmbeddingProvider = (req: EmbeddingRequest) => Promise<number[][]>;`.
- Exportera `skivaMarkdownTillChunks(source: string, markdown: string, maxTecken = 2400): RagChunkInput[]`: delar på `##`/`###`-rubriker, bryter block längre än `maxTecken`, sätter stabilt `id` (`${source}#${index}`) och `heading` när rubrik finns; tom/blank text ger `[]`.
- Exportera `async function beraknaSha256Hex(text: string): Promise<string>`: beräknar 64-teckens gemen SHA-256-hex via `globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))`.
- Exportera `sokBm25(chunks: RagChunkInput[], query: string, topK = 5): RagSearchResult[]`:
  - Tokenisera både chunktext (+ ev. `heading`) och `query` skiftlägesokänsligt med `/[a-z0-9åäö_-]+/gi` så exakta ID:n (`ADR-035`, `TCK-082B`) och svenska ord bevaras.
  - Beräkna BM25 (`k1 = 1.5`, `b = 0.75`) med positiv IDF `Math.log(1 + (N - df + 0.5) / (df + 0.5))`.
  - Returnera enbart träffar med `bm25Score > 0`, sorterade fallande på `bm25Score` (deterministisk tie-break på `id`), max `topK` st, med `score: bm25Score` och `vectorScore: 0`. Tom/oträffad fråga ger `[]`.
- Exportera `kombineraMedRrf(bm25Lista: RagSearchResult[], vektorLista: RagSearchResult[], rrfK = 60, topK = 5): RagSearchResult[]`:
  - Summerar `1 / (rrfK + rank)` (1-baserad rank) per unikt `id` över båda listorna, bevarar `bm25Score` och `vectorScore` (0 om dokumentet saknades i ena listan), sorterar fallande på `score` (tie-break på `id`) och kapar till `topK`.
- Exportera `skapaHybridRagIndex(options?: { embeddingProvider?: EmbeddingProvider; model?: string; outputDimensionality?: number; cache?: Map<string, RagEmbeddingCacheEntry> })` med defaults `model = 'gemini-embedding-2'` och `outputDimensionality = 768`. Returnerar:
  - `async synkaChunks(chunks: RagChunkInput[]): Promise<{ indexerade: number; nyBaddade: number; cacheTraffar: number; offlineFallback: boolean; felOrsak?: string }>`: validerar chunks med `RagChunkInputSchema.parse`, beräknar SHA-256 per chunk, återanvänder befintlig cachepost när `hash`, `model` och `outputDimensionality` matchar (`cacheTraffar++`), skickar ENBART saknade/ändrade texter i 1 batch till `embeddingProvider` med `taskType: 'RETRIEVAL_DOCUMENT'`, och sätter `offlineFallback: true` + `felOrsak` om provider saknas, kastar eller returnerar fel antal/dimension.
  - `async sok(query: string, topK = 5): Promise<{ traffar: RagSearchResult[]; lage: 'hybrid' | 'bm25_fallback'; felOrsak?: string }>`: kör `sokBm25`; om `embeddingProvider` finns och cachade vektorer finns, anropar `embeddingProvider` med `taskType: 'RETRIEVAL_QUERY'`, räknar cosinuslikhet (0 vid nollvektor, aldrig `NaN`), filtrerar `vectorScore > 0`, kombinerar via `kombineraMedRrf` och returnerar `lage: 'hybrid'`; vid provider-fel/saknad provider faller den tillbaka på `sokBm25` med `lage: 'bm25_fallback'` och `felOrsak`.
  - `hamtaCache(): Map<string, RagEmbeddingCacheEntry>`.

## Destruktiva Handlingssteg
- Skapa enbart målfilen `hybridRag.ts`; inga Node-moduler (`node:fs`/`node:crypto`), ingen `window`-mutering och inga `as any` eller `vi.fn` i tester.

**Mekanisk Acceptans:**
1. Markdown-skivning och äkta SHA-256 i Web Crypto: `skivaMarkdownTillChunks(...)` delar en flerrubriks-Markdown på `##`/`###`-rubriker med stabila ID:n och bevarad `heading`, kapar ett långt block över `maxTecken: 120` i flera chunks utan textförlust, och returnerar `[]` för blank sträng; `await beraknaSha256Hex(...)` på `'abc'` returnerar exakt det kända SHA-256-facitet `'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'`.
2. Webbläsarren BM25 i RAM och exakt RRF-matematik: `sokBm25(...)` på tre chunks rankar dokumentet med exakt träff på `'ADR-035'` och `'Kyrkozon'` som etta, filtrerar bort dokument utan träff och returnerar `[]` för en term som saknas; `kombineraMedRrf(...)` med `rrfK: 60` ger ett dokument som är etta i båda listorna exakt poängen `2 / 61` (högre än ett dokument som bara är etta i ena listan med exakt `1 / 61`).
3. SHA-256 delta-caching mot injicerad `EmbeddingProvider`: `skapaHybridRagIndex(...)` med `embeddingProvider` som loggar anrop och returnerar 768-dimensionella vektorer anropar vid första `await synkaChunks(...)` med 3 chunks providern 1 gång med `model: 'gemini-embedding-2'`, `outputDimensionality: 768`, `taskType: 'RETRIEVAL_DOCUMENT'` och 3 texter (`nyBaddade: 3`, `cacheTraffar: 0`); vid andra `await synkaChunks(...)` där 2 chunks är oförändrade och 1 ändrats sker 1 batch-anrop med enbart den ändrade texten (`nyBaddade: 1`, `cacheTraffar: 2`); `await sok(...)` skickar `taskType: 'RETRIEVAL_QUERY'` och returnerar `lage: 'hybrid'` med kombinerad topp-träff.
4. Sömlös offline- och 429-fallback: `skapaHybridRagIndex(...)` utan `embeddingProvider` ger vid `await synkaChunks(...)` `offlineFallback: true` och vid `await sok(...)` `lage: 'bm25_fallback'` med korrekt BM25-träff på exakt biljett-ID; kontrastfall där `embeddingProvider` kastar ett `429 Resource exhausted`-fel kraschar aldrig, sätter `offlineFallback: true` respektive `lage: 'bm25_fallback'`, bevarar `'429'` i `felOrsak` och levererar ändå BM25-träffarna.
