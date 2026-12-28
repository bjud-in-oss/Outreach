# TCK-082C: Mellancykel-utkastmakare med 4-valsmeny, Hybrid-RAG och processminne

**Måldomän:** path
**Målfiler:** `src/features/path/engine/cycleDraftMaker.ts`
**Förutsättning:** TCK-081 måste vara VERIFIED (samt del 066B, 082A2 och 082B2).

## Intention (Scenariotriad)
- **Att följa:** Mellan två byggcykler packar motorn en mager kontext från logg, diff, processminne och Hybrid-RAG, tar fram ett Zod-validerat biljettutkast med tvåspårs-förslag och presenterar 4-valsmenyn före kodbygge.
- **Att vända om:** Tomt Enter, felaktig JSON, ogiltiga val eller uttömda chattrundor godkänner aldrig ett bygge; 429/offline i RAG faller sömlöst tillbaka på BM25 och Papperskorg läcker aldrig in.
- **Att förlikas:** Menyn märker ett rekommenderat val med kort tvåperspektivs-resonemang men låter människan chatta fritt och äga slutbeslutet. 100 % webbläsarren minneslogik utan WebSocket, window eller node:fs (strikt under 250 rader).

## Exakta Kontrakt
- Importera direkt från bladfilen `../features/path/engine/cycleDraftMaker` i Steg 3a före Fail-First. Använd `z.infer` som SSOT i målfilen. Inga `vi.fn()`, `vi.spyOn()` eller `as any` i tester; skicka ogiltig data som `as never` inuti `expect(() => ...).toThrow()` eller `await expect(...).rejects.toThrow()`.
- Återanvänd lokala grannmoduler i samma domän: `skivaMarkdownTillChunks`, `skapaHybridRagIndex`, `EmbeddingProvider`, `RagSearchResult` ur `./hybridRag`; `formateraProcessMinneKontext` ur `./processMemoryParser`; `extraheraBesiktningsFelrubriker` ur `./besiktningsport`; `SessionAdapter`, `Prompter` ur `../model/types`.
- Exporterade Zod-scheman och typer:
  - `UtkastMenyValSchema`: `z.enum(['spara_och_kor', 'spara_till_senare', 'kassera'])` (`UtkastMenyVal`).
  - `TvasparsForslagSchema`: `{ spar: z.enum(['vagen', 'kirurgisk_scripts']), rubrik: z.string().min(1), nyttaNu: z.string().min(1), prisAttGora: z.string().min(1), prisAttAvsta: z.string().min(1) }`.
  - `MellanCykelUtkastSchema`: `{ biljettId: z.string().min(1), biljettMarkdown: z.string().min(1), rekommenderatVal: UtkastMenyValSchema, resonemangForlikas: z.string().min(1), tvasparsForslag: z.array(TvasparsForslagSchema).default([]) }`.
  - `MellanCykelKontextInputSchema`: `{ sokFraga: z.string().min(1), korningLogg?: string, gitDiff?: string, andradeFiler?: Record<string, string>, processImprovementsMd?: string, ticketsMd?: string, ragDokument?: Record<string, string>, maxAvvisade?: number (default 5), maxTecken?: number (min 200, default 18000), topK?: number (min 1, default 5) }`.
- Exporterade funktioner:
  1. `tolkaUtkastMenyVal(raaSvar: string): { val: UtkastMenyVal | 'CHATTA' | 'OGILTIG'; raaText: string }`
     - Tom/blanksträng -> `'OGILTIG'`.
     - `'1' | 'spara_och_kor' | 'spara & kör' | 'spara och kör' | 'kör' | 'kor'` (skiftlägesokänsligt efter trim) -> `'spara_och_kor'`.
     - `'2' | 'spara_till_senare' | 'spara' | 'spara till senare' | 'senare'` -> `'spara_till_senare'`.
     - `'3' | 'kassera' | 'kassera utkastet' | 'avbryt' | 'nej'` -> `'kassera'`.
     - Övrig icke-tom text -> `{ val: 'CHATTA', raaText: raaSvar }`.
  2. `async byggMellanCykelKontext(input: MellanCykelKontextInput, options?: { embeddingProvider?: EmbeddingProvider; model?: string; outputDimensionality?: number }): Promise<{ kontextText: string; ragLage: 'hybrid' | 'bm25_fallback'; ragTraffar: RagSearchResult[]; felOrsak?: string }>`
     - Validerar `input` med `MellanCykelKontextInputSchema.parse(input)`. Rensar `korningLogg` via `extraheraBesiktningsFelrubriker`, formaterar `processImprovementsMd` via `formateraProcessMinneKontext` (testindata ska använda processminnets faktiska rubriker `## 1. Aktiva Processregler` och `## 4. Papperskorg`), skivar och söker `ragDokument` via `skivaMarkdownTillChunks` + `skapaHybridRagIndex` ALLTID när `ragDokument` finns (även utan `embeddingProvider`, så BM25-fallback ger träffar). Kapar `kontextText` så `kontextText.length <= maxTecken` med suffix `'... [TRUNKERAD]'` vid behov.
  3. `async genereraMellanCykelUtkast(adapter: SessionAdapter, kontextText: string): Promise<MellanCykelUtkast>`
     - Skickar `CompiledPrompt` med `thinkingLevel: 'HIGH'` och `userPrompt` innehållande `kontextText`. Strippar eventuella markdown-kodstaket runt JSON och validerar med `MellanCykelUtkastSchema.parse`. Kastar tydligt `Error` vid trasig JSON eller schemabrott.
  4. `async korUtkastMeny(options: { utkast: MellanCykelUtkast; prompter: Prompter; chattaMedAi?: (fraga: string, utkast: MellanCykelUtkast) => Promise<string>; maxChatRundor?: number }): Promise<{ beslut: UtkastMenyVal; utkast: MellanCykelUtkast; chatHistorik: Array<{ fraga: string; svar: string }> }>`
     - Validerar `utkast` med `MellanCykelUtkastSchema.parse`. Visar de 4 valen (`[1] Spara & kör direkt`, `[2] Spara till senare (kör inget nu)`, `[3] Kassera utkastet`, `[Valfri text] Chatta med AI:n`), sätter suffixet `' (rekommenderat)'` direkt på motsvarande menyrad `[1]`, `[2]` eller `[3]` beroende på `utkast.rekommenderatVal` (jämför ALDRIG `rekommenderatVal` mot `f.spar`), inkluderar `resonemangForlikas` + `tvasparsForslag` och nämner aldrig `"Spara spec"`.
     - Tomt Enter godkänner aldrig: frågar om med påminnelse och returnerar `'kassera'` efter 3 ogiltiga försök. Fritext anropar `chattaMedAi` upp till `maxChatRundor` (default 5), visar AI-svaret i nästa fråga och returnerar `'kassera'` om gränsen överskrids eller om `chattaMedAi` saknas.

**Mekanisk Acceptans:**
1. Synkron tolkning med `tolkaUtkastMenyVal()` avvisar tom sträng och blanksteg som `OGILTIG`, mappar ettan och textvariant till `spara_och_kor`, tvåan och textvariant till `spara_till_senare`, trean och textvariant till `kassera`, samt klassar fritext som `CHATTA` med oförändrad `raaText`.
2. Asynkron kontextpackning med `byggMellanCykelKontext()` strippar ANSI-sekvenser och godkänt loggbrus ur körloggen, filtrerar bort papperskorgsposter ur processminnet, ger `bm25_fallback` med definierad `felOrsak` utan provider eller vid 429-fel, ger `hybrid` med injicerad 2-dimensionell vektor-provider, trunkerar lång kontext (t.ex. 400 teckens `gitDiff` eller matchande RAG-dokument) inom `maxTecken` 250 med suffixet `... [TRUNKERAD]`, samt kastar vid tom sökfråga.
3. Asynkron utkastgenerering med `genereraMellanCykelUtkast()` anropar adaptern med `thinkingLevel` satt till `HIGH` och kontexttext i prompten, parsar kodstaket-inpackad JSON till validerat `MellanCykelUtkast` med både `vagen`- och `kirurgisk_scripts`-förslag, samt kastar vid ogiltig JSON eller otillåtet menyval.
4. Asynkron 4-valsmeny med `korUtkastMeny()` visar alla fyra svenska val med rekommendationsmarkering och resonemang utan någon förekomst av strängen Spara spec, avvisar tomt Enter och låter efterföljande val två ge `spara_till_senare`, driver chattsvar via callback följt av val ett till `spara_och_kor` med sparad `chatHistorik`, samt faller säkert tillbaka till `kassera` efter tre tomma Enter eller överskriden `maxChatRundor`.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas eller ändras i denna biljett.
