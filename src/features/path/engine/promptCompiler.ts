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

  switch (komplettInput.fas) {
    case 'avsikt':
      thinkingLevel = 'MINIMAL';
      systemInstruction = 'Fokusera på mänsklig avsikt, intention och att formulera korta Gherkin-scenarier.';
      break;
    case 'provning':
      thinkingLevel = 'HIGH';
      systemInstruction = 'Fokusera på 3 ortogonala alternativ (reverse-direction), resiliensgranskning (check-alignment) och epistemisk rannsakan.';
      break;
    case 'konstruktion':
      thinkingLevel = 'HIGH';
      systemInstruction = `Fokusera på TDD-loop, isolerad kodmodifiering och kvalitetsgrindar. ${invarianterStr}.`;
      if (komplettInput.kontextMinne && Array.isArray(komplettInput.kontextMinne)) {
         const invarianter = komplettInput.kontextMinne.filter(m => m.typ === 'systemisk_invariant');
         if (invarianter.length > 0) {
           systemInstruction += ' ' + invarianter.map(i => i.innehåll).join(' ');
         }
      }
      break;
    case 'besiktning':
      thinkingLevel = 'MINIMAL';
      systemInstruction = 'Fokusera på reflekterande debriefing, programutvärdering och processlärdomar.';
      break;
  }

  // Slumpmässig men deterministisk beräkning av tokens
  const baseTokens = 150;
  const taskTokens = komplettInput.uppdrag.length * 2;
  const beraknadeTokensUngefar = baseTokens + taskTokens;

  return {
    systemInstruction: stabilPrefix + systemInstruction,
    userPrompt: `Genomför uppdrag: ${komplettInput.uppdrag}`,
    thinkingLevel,
    beraknadeTokensUngefar,
  };
}
