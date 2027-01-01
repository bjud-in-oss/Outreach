# TCK-084A: Webbläsarrena VFS-läs-, outline- och sökverktyg i mcp_bridge

**Måldomän:** src/features/mcp_bridge/
**Förutsättning:** TCK-083 (samt härdningen i del 083B)
**Målfiler:** `src/features/mcp_bridge/tools/vfsOutlineHelper.ts`, `src/features/mcp_bridge/tools/vfsReadAndSearchTools.ts`, `src/features/mcp_bridge/index.ts`

## Syfte
Skapa en 100 % webbläsarren, FSD-isolerad verktygsmodul i mcp_bridge som exponerar deterministisk läsning (inklusive .js-fallback och outlineOnly-läge), fillistning och strängsökning över ett injicerbart VFS-läskontrakt utan WebSocket, window eller Node-filsystem.

## Destruktiva Handlingssteg
- Rör aldrig codePatchTools.ts, mcpServer.ts, driveTools.ts, walTools.ts eller befintliga testfiler.
- Importera aldrig från granndomäner eller Node-inbyggda moduler (node:fs, node:path).
- Skapa inga parallella manuella typdefinitioner för Zod-scheman; härled alla arg-typer med z.infer.

## Exakta Kontrakt

### 1. vfsOutlineHelper.ts (ren bladfil, max 120 rader)
- `export interface VfsReadPort { getFile(path: string): string | undefined; listFiles(): string[]; }`
- `export interface ResolvedVfsFile { resolvedPath: string; content: string; }`
- `export function normalizeToolVfsPath(rawPath: string): string`
  - Ersätter `\` med `/`, rensar ledande `/` och `./`, fäller ihop `.` och inre `..` på samma sätt som VFS-normalisering.
  - Kastar `new Error('OGILTIG_VFS_SOKVAG')` vid tom sträng, icke-sträng eller försök att klättra ovanför rot (`..`, `../x`, `a/../../b`).
- `export function resolveVfsFileWithFallback(vfs: VfsReadPort, normalizedPath: string): ResolvedVfsFile | null`
  - Slår upp `normalizedPath` via `vfs.getFile(normalizedPath)`.
  - Om `undefined` och sökvägen slutar på `.js`: pröva först motsvarande `.ts`, därefter `.tsx`.
  - Om `undefined` och sökvägen slutar på `.jsx`: pröva motsvarande `.tsx`.
  - Returnerar `{ resolvedPath, content }` vid träff, annars `null`.
- `export function extractFileOutline(filePath: string, content: string): string`
  - För `.md` och `.markdown`: extraherar rubrikrader (`/^#{1,6}\s+\S/`) utanför kodstaket (` ``` ` och `~~~~`, matchande staket stänger blocket) som `L<1-baserad rad>: <trimmad rad>`.
  - För `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.mjs`: extraherar toppnivårader (ingen ledande indragning) som matchar `/^export\s+(?:default\s+)?(?:(?:async\s+)?function\b|const\b|let\b|var\b|class\b|interface\b|type\b|enum\b|\{|\*\s)/` som `L<1-baserad rad>: <trimmad rad kapad till max 120 tecken>`.
  - För övriga filändelser eller 0 träffar: returnerar `""`.

### 2. vfsReadAndSearchTools.ts (max 220 rader)
- Re-exporterar `VfsReadPort`, `ResolvedVfsFile`, `normalizeToolVfsPath`, `resolveVfsFileWithFallback`, `extractFileOutline` från `./vfsOutlineHelper.ts`.
- Zod-scheman + `z.infer`-typer:
  - `VfsReadFileArgsSchema = z.object({ filePath: z.string().trim().min(1), outlineOnly: z.boolean().optional().default(false), startLine: z.number().int().min(1).optional(), endLine: z.number().int().min(1).optional() })`
  - `VfsListFilesArgsSchema = z.object({ prefix: z.string().optional(), extension: z.string().optional() })`
  - `VfsSearchFilesArgsSchema = z.object({ query: z.string().min(1), prefix: z.string().optional(), caseSensitive: z.boolean().optional().default(false), maxMatches: z.number().int().min(1).max(200).optional().default(50) })`
- `export interface VfsToolCallResult { content: Array<{ type: 'text'; text: string }>; isError?: boolean; }`
- `export const VfsReadAndSearchToolsDefinitions: McpToolDefinition[]` med exakt 3 definitioner (`vfs_read_file`, `vfs_list_files`, `vfs_search_files`) där varje `inputSchema` är ett rent JSON Schema-objekt (`{ type: 'object', properties: ..., required?: ... }`, aldrig en Zod-instans).
- `export function createVfsReadAndSearchToolHandlers(vfs: VfsReadPort): { vfs_read_file: (args: Record<string, unknown>) => Promise<VfsToolCallResult>; vfs_list_files: (args: Record<string, unknown>) => Promise<VfsToolCallResult>; vfs_search_files: (args: Record<string, unknown>) => Promise<VfsToolCallResult>; }`
  - `vfs_read_file`: ogiltig sökväg -> `{ content: [{ type: 'text', text: 'OGILTIG_VFS_SOKVAG: ...' }], isError: true }`; saknad fil -> `isError: true` med `FILE_NOT_FOUND`; `outlineOnly: true` -> text `[OUTLINE <resolvedPath> (<totalLines> rader)]\n<outline eller (tom outline)>`; `startLine`/`endLine` -> 1-baserat inklusivt intervall (eller `isError: true` med `OGILTIGT_RADINTERVALL` om `start > end`); annars exakt fullt innehåll.
  - `vfs_list_files`: filtrerar valfritt på normaliserat `prefix` (exakt fil eller `prefix + '/'`) och `extension` (skiftlägesokänsligt med eller utan punkt), sorterar UTF-16 (`a < b ? -1 : a > b ? 1 : 0`), returnerar JSON `{ files: string[], total: number }`.
  - `vfs_search_files`: söker i UTF-16-filordning (valfritt `prefix`), 1-baserade rader, trimmad radtext kapad till max 160 tecken, stoppar vid `maxMatches` och sätter `truncated: true` vid fler träffar, returnerar JSON `{ query: string, totalMatches: number, truncated: boolean, matches: Array<{ filePath: string, line: number, text: string }> }`.
- I `index.ts`: re-exportera samtliga publika symboler från `./tools/vfsReadAndSearchTools.ts`.
- Testkrav: Ren minnes-`VfsReadPort` över `Map<string, string>` utan `vi.fn()`/`vi.spyOn()`/`as any`. Importera nya moduler direkt från bladfilerna i Steg 3a. Positiva verktygsanrop asserterar `expect(res.isError).toBeUndefined()` före innehållskoll. Kasttest sker med `expect(() => normalizeToolVfsPath('../hemlig.ts')).toThrow('OGILTIG_VFS_SOKVAG')`.

### 3. Oberoende facit (mot testbuggar och fusk)
- Normalisering: `"app\\demo//sub/../shared/test.ts"` -> `"app/demo/shared/test.ts"` (endast `sub` poppas, aldrig `demo`); `"./a/b/c.txt"` -> `"a/b/c.txt"`.
- Fallback negativt facit: `.jsx` faller ENBART tillbaka till `.tsx` (om bara `.ts` finns returneras `null`).
- Markdown-outline bevarar `#`-tecken ordagrant: rad 1 `"# Titel"` ger exakt `"L1: # Titel"` (aldrig `"L1: Titel"`), och kodstaket med 3 rader före `"## Sektion"` på rad 6 ger exakt `"L6: ## Sektion"`.
- Kapning & returshape: TS-export över 120 tecken kapas till exakt 120 tecken efter `"L<rad>: "`; `vfs_search_files` trimmar och kapar `text` till max 160 tecken och inkluderar alltid `query` i JSON-svaret.

- `McpServer`-anrop (grannkontrakt): instansiera `new McpServer()` direkt utan wrapper-interface och anropa `handleJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'vfs_search_files', arguments: { ... } } })` (aldrig `method: 'vfs_search_files'`).

**Mekanisk Acceptans:**
1. **Normalisering, fallback och deterministisk outline:** `normalizeToolVfsPath` normaliserar relativa sökvägar med backslash och inre föräldersegment men kastar `OGILTIG_VFS_SOKVAG` för tom sträng och rottraversal. `resolveVfsFileWithFallback` hittar exakt fil först och faller tillbaka från js-ändelse till ts-ändelse före tsx-ändelse. `extractFileOutline` extraherar rubriker med 1-baserade radnummer ur Markdown medan rubriker inne i backtick- och tilde-kodstaket exkluderas, samt extraherar toppnivå-exporter ur TypeScript-kod utan att inkludera lokala konstanter eller importer, och returnerar tom sträng för JSON-filer.
2. **Asynkron `vfs_read_file` med outlineOnly, radintervall och felkoder:** Via `createVfsReadAndSearchToolHandlers` anropas den asynkrona handlern `vfs_read_file` med await och returnerar Promise med fullt innehåll för befintlig fil, exakt 1-baserat radintervall via `startLine` och `endLine`, `OGILTIGT_RADINTERVALL` med isError true när startrad överstiger slutrad, `[OUTLINE ...]`-format med fallback-upplöst filväg när `outlineOnly` är true, samt isError true med `FILE_NOT_FOUND` respektive `OGILTIG_VFS_SOKVAG` vid saknad eller ogiltig sökväg.
3. **Asynkron `vfs_list_files` med UTF-16-sortering och prefix-/ändelsefilter:** Den asynkrona handlern `vfs_list_files` returnerar JSON-nyttolast med filerna i exakt UTF-16-ordning utan locale-skiftning över blandade versaler och gemener, filtrerar skilda kombinationer av `prefix` utan falsk delsträngsträff mot grannkataloger och filtrerar `extension` både med och utan inledande punkt, samt ger isError true med `OGILTIG_VFS_SOKVAG` vid ogiltigt prefix.
4. **Asynkron `vfs_search_files` och skarp `McpServer`-registrering:** Samtliga tre definitioner i `VfsReadAndSearchToolsDefinitions` validerar mot `McpToolDefinitionSchema` och registreras på en verklig `McpServer`-instans via `registerTool`. Anrop genom den asynkrona metoden `handleJsonRpcRequest` bevisar både verktygslistning och skarp körning av `vfs_search_files` över skiftlägesokänslig och skiftlägeskänslig sökning, katalogfiltrering via `prefix`, samt deterministisk trunkering med `truncated` true när träffarna överstiger `maxMatches`.
