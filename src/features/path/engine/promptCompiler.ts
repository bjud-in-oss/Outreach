import { PromptCompileInput, CompiledPrompt, PromptCompileInputSchema, ThinkingLevel } from '../contracts/pathSchema';

export function kompileraPrompt(input: PromptCompileInput): CompiledPrompt {
  // Säkerställ att obligatoriska metadata finns för Zod-validering
  const komplettInput = PromptCompileInputSchema.parse({
    stegId: 'init-steg',
    ticketId: 'init-ticket',
    malDoman: 'init-doman',
    ...input
  });

  const stabilPrefix = '[SYSTEM_PREFIX] Outreach Coordination Engine - Strikta systemiska invarianter och kontrakt efterlevs. ';
  let systemInstruction = '';
  const invarianterStr = 'Typkontrakt och systemiska invarianter';
  let thinkingLevel: ThinkingLevel = 'MINIMAL';

  const lokalAdrMetaList = (komplettInput.kontextMinne || [])
    .filter(m => m.typ === 'lokal_adr' && m.innehåll && m.innehåll.trim().length > 0);

  const systemiskInvariantList = (komplettInput.kontextMinne || [])
    .filter(m => m.typ === 'systemisk_invariant' && m.innehåll && m.innehåll.trim().length > 0)
    .map(m => m.innehåll.trim());

  let rawExtraTexts: string[] = [];

  switch (komplettInput.fas) {
    case 'avsikt':
      thinkingLevel = 'MINIMAL';
      systemInstruction = 'Fokusera på mänsklig intention, Scenariotriad (Att följa, Att vända om, Att förlikas) utan Gherkin-tvång.';
      break;
    case 'provning':
      thinkingLevel = 'HIGH';
      const provningAdr = lokalAdrMetaList.map(m => `Lokal ADR (${komplettInput.malDoman}): ${m.innehåll.trim()}`);
      systemInstruction = 'Fokusera på 3 ortogonala alternativ (reverse-direction), resiliensgranskning (check-alignment) och epistemisk rannsakan.';
      if (provningAdr.length > 0) {
        systemInstruction += ' ' + provningAdr.join(' ');
      }
      rawExtraTexts = lokalAdrMetaList.map(m => m.innehåll.trim());
      break;
    case 'konstruktion':
      thinkingLevel = 'HIGH';
      const konstruktionAdr = lokalAdrMetaList.map(m => `Lokal ADR (${komplettInput.malDoman}): ${m.innehåll.trim()}`);
      systemInstruction = `Fokusera på TDD-loop, isolerad kodmodifiering och kvalitetsgrindar. ${invarianterStr}. Observera att det transienta testet redan finns och konsolideras automatiskt av Fas 3. testfiler aldrig får skrivas eller patchas under Fas 2 (ADR-019).`;
      const injectedParts: string[] = [];
      if (systemiskInvariantList.length > 0) {
        injectedParts.push(systemiskInvariantList.join(' '));
      }
      if (konstruktionAdr.length > 0) {
        injectedParts.push(konstruktionAdr.join(' '));
      }
      if (injectedParts.length > 0) {
        systemInstruction += ' ' + injectedParts.join(' ');
      }
      rawExtraTexts = [...systemiskInvariantList, ...lokalAdrMetaList.map(m => m.innehåll.trim())];
      break;
    case 'besiktning':
      thinkingLevel = 'MINIMAL';
      systemInstruction = 'Fokusera på reflekterande debriefing, programutvärdering och processlärdomar.';
      break;
  }

  // Deterministisk beräkning av tokens
  const baseTokens = 150;
  const taskTokens = komplettInput.uppdrag.length * 2;
  const extraKontextText = rawExtraTexts.join('');
  const beraknadeTokensUngefar = baseTokens + taskTokens + Math.ceil(extraKontextText.length / 4);

  return {
    systemInstruction: stabilPrefix + systemInstruction,
    userPrompt: `Genomför uppdrag: ${komplettInput.uppdrag}`,
    thinkingLevel,
    beraknadeTokensUngefar,
  };
}
