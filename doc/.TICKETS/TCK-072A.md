# TCK-072A: Zod-kontrakt och v1beta-konfigurationsbyggare för gemini-live-1 (Del 1/2)
**Måldomän:** path (src/features/path/)
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/bidiLiveSessionHelper.ts`
**Förutsättning:** TCK-065

#### Destruktiva Handlingssteg
* Ersätt utfasad standardmodell i pathSchema.ts mot gemini-live-1 och lägg till fallbackModel samt thinkingLevel enligt ADR-036.
* Duplicera aldrig typer manuellt i model/types.ts och rör aldrig befintliga testfiler.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test i ren minneslogik utan riktig WebSocket eller window och utan spionramverk bevisar att:
1. pathSchema.ts (under 210 rader) exporterar ThinkingLevelSchema med tillåtna värden MINIMAL, LOW, MEDIUM och HIGH samt ThinkingLevel via z.infer, och sätter i BidiLiveAdapterConfigSchema standardvärdena model gemini-live-1, fallbackModel gemini-4-live, thinkingLevel MINIMAL, modality AUDIO och maxReconnectAttempts 6. Ogiltigt värde till ThinkingLevelSchema via unknown ger success false.
2. `buildLiveConnectOptions(config, prompt, override)` i bidiLiveSessionHelper.ts (under 150 rader) tar Partial av BidiLiveAdapterConfig, CompiledPrompt och valfri override med forceBlockingTools och overrideThinkingLevel, och returnerar exakt ett objekt med enbart nycklarna model och config (aldrig toppnivå httpOptions).
3. Exakta facit för returvärdet ur buildLiveConnectOptions:
   - AUDIO (default) + HIGH med verktyg: responseModalities är enbart enelement-arrayen ['AUDIO'] (aldrig både AUDIO och TEXT), outputAudioTranscription är tomt objekt {} (aldrig enabled true), thinkingConfig är { thinkingLevel: 'HIGH' } (aldrig thinkingBudget), och kopierade functionDeclarations under config.tools får behavior 'NON_BLOCKING' utan att mutera indata.
   - TEXT + MINIMAL med systemInstruction: responseModalities är ['TEXT'], outputAudioTranscription och thinkingConfig är undefined, och systemInstruction är { parts: [{ text }] }.
   - AUDIO + MINIMAL med override forceBlockingTools true och verktyg: responseModalities är ['AUDIO'], outputAudioTranscription är {}, thinkingConfig är undefined, och kopierade functionDeclarations får behavior 'BLOCKING'.
   - Fallback-skydd: när bara userPrompt eller renderedContent ges utan systemInstruction, systemPrompt eller instructions utelämnas systemInstruction helt på config.
4. Samtliga befintliga domäntester och pnpm verify passerar med exit 0.

#### Misstagsäkring & Systemiska Invarianter
1. **Strikt v1beta-protokoll (ADR-036):** BidiGenerateContent accepterar endast en modalitet per session (['AUDIO'] eller ['TEXT']), tomt objekt {} för outputAudioTranscription vid AUDIO och camelCase functionDeclarations under config.tools.
2. **Ingen indata-mutation:** Verktygslistan djupkopieras innan behavior sätts eller rensas så anroparens originalobjekt förblir oförändrat.

#### Scenariotriad
**Scenario: ATT FÖLJA – Korrekt v1beta-konfiguration för AUDIO/HIGH och TEXT/MINIMAL**
Givet Partial BidiLiveAdapterConfig och CompiledPrompt När buildLiveConnectOptions anropas Så returneras exakt { model, config } med korrekt singelmodalitet, tomt outputAudioTranscription-objekt vid AUDIO, korrekt thinkingConfig utan thinkingBudget och djupkopierade verktygsdeklarationer.
**Scenario: ATT VÄNDA OM – Avvisning av ogiltig thinkingLevel och användarprompt-läckage**
Givet ogiltig thinkingLevel eller prompt utan systeminstruktion När schemat valideras respektive buildLiveConnectOptions anropas Så avvisas ogiltig nivå och renderedContent/userPrompt läcker aldrig in i systemInstruction.
**Scenario: ATT FÖRLIKAS – Grön verifiering utan typduplicering**
Givet att Zod SSOT hålls intakt i pathSchema.ts När pnpm verify körs Så passerar samtliga tester och arkitekturgrindar med exit 0.
