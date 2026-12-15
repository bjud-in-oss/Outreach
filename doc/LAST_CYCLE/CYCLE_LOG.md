# BYGGCYKEL LOGG: TCK-069B
**Starttid:** 2026-12-15T13:00:57.595Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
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

```


#### 1a Att följa: Intention & Nytta
Jag förstår uppdraget helt. Vi ska städa upp i `path`-domänen genom att rätta till en stavfel i tillståndshanteringen och rensa upp bland exportkontrakten. Det här gör att vi slipper irriterande TS-fel och säkerställer en stabilare grund att bygga vidare på, vilket verkligen främjar kvaliteten och pålitligheten i systemet.


#### 0a Att vända om: Kontraktsaudit
Kontraktsauditen är genomförd och godkänd. Uppdraget omfattar en domän, två målfiler och strikt följer våra regler. Vi går vidare till planeringssvepet helt enligt systemets designprinciper.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ



#### 2c Att vända om: Resiliensgranskning



#### 2d Att förlikas: Mättnad



#### 3a Att följa: Transient Testspecifikation
För att verifiera ändringarna i TCK-069B kommer vi att skapa en transient testfil som anropar `kompileraPrompt` i fasen `'konstruktion'` direkt i minnet.

Testet kommer att skicka in en `kontextMinne` med poster av typen `systemisk_invariant` och verifiera att innehållet injiceras korrekt i `systemInstruction`. Vi kommer även att säkerställa att andra typer av metadata filtreras bort som förväntat.

Testsviten kommer att köras med Vitest via terminalskriptet och är utformad för att fallera innan patchen appliceras för att uppfylla fail-first-kontraktet.


#### 3b Att följa: Källkodsspecifikation
För TCK-069B kommer jag att tillämpa patchen i `src/features/path/engine/promptCompiler.ts` för att rätta stavningsfelet i tre förekomster av `kontextMinne`. Därefter sanerar jag `index.ts` genom att ersätta wildcard-exporter med explicita exporter för att lösa dubblettfel och definiera det transienta testet i `promptCompiler.test.ts`.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-069B är nu spikat och redo att exekveras. Vi åtgärdar stavfelet i `promptCompiler.ts` och sanerar de dubbla exportkällorna i `index.ts` för fullständig typsäkerhet.
