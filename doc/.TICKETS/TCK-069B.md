# TCK-069B: Rätta kontextMinne i promptCompiler.ts och sanera TS2308-dubbletter i index.ts

- **id:** `TCK-069B`
- **doman:** `path`
- **målfiler (max 2 befintliga):**
  1. `src/features/path/engine/promptCompiler.ts`
  2. `src/features/path/index.ts`

## Syfte
Stänger 5 kvarvarande TS-fel i `src/features/path/`:
- 3× `TS2551` i `engine/promptCompiler.ts` (`konstextMinne` → `kontextMinne`).
- 2× `TS2308` i `index.ts` (tvetydig re-export av `BesiktningsportOptions` och `knackaPaPorten`).

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** `kompileraPrompt` i fas `'konstruktion'` injicerar varje post i `kontextMinne` med `typ: 'systemisk_invariant'` i `systemInstruction`.
- **ATT VÄNDA OM:** Poster med annan `typ` än `'systemisk_invariant'` läcker inte in, och ogiltig `fas` avvisas via `PromptCompileInputSchema`.
- **ATT FÖRLIKAS:** `src/features/path/index.ts` exporterar `skapaBesiktningsport`, `skapaProvningsport`, `knackaPaPorten` (kanonisk från `pathRunner`) och `BesiktningsportOptions` (Zod SSOT) utan `TS2308`.

## Kontrakt & Ändringar
1. I `src/features/path/engine/promptCompiler.ts` (case `'konstruktion'`):
Ersätt alla 3 förekomster av `input.konstextMinne` med `input.kontextMinne`:
```ts
      if (input.kontextMinne && Array.isArray(input.kontextMinne)) {
         const invarianter = input.kontextMinne.filter(m => m.typ === 'systemisk_invariant');
         if (invarianter.length > 0) {
           systemInstruction += ' ' + invarianter.map(i => i.innehåll).join(' ');
         }
      }
```

2. I `src/features/path/index.ts`:
Ersätt wildcard-rader för `besiktningsport` och `provningsport` med explicita exporter:
```ts
export { skapaBesiktningsport } from './engine/besiktningsport';
export * from './engine/konstruktionsport';
export { skapaProvningsport } from './engine/provningsport';
```

## Destruktiva Handlingssteg & Invarianter
- **Ersätt:** `konstextMinne` i `promptCompiler.ts` samt `export *` för `besiktningsport`/`provningsport` i `index.ts`.
- **Grindar:** Endast `apply_patch`, max 250 rader/fil, noll `vi.fn()`/`fs.readFileSync`. Fail-First anropar `kompileraPrompt` med `kontextMinne` (`systemisk_invariant`) och verifierar innehållet i `systemInstruction`.
