import { PromptCompileInput, CompiledPrompt, PromptCompileInputSchema } from '../contracts/pathSchema';

export function kompileraPrompt(input: PromptCompileInput): CompiledPrompt {
  // Säkerställ att obligatoriska metadata finns för Zod-validering
  const komplettInput = {
    stegId: 'init-steg',
    ticketId: 'init-ticket',
    malDoman: 'init-doman',
    ...input
  };

  // Validera input med Zod schema
  PromptCompileInputSchema.parse(komplettInput);

  let systemInstruction = '';
  const invarianterStr = 'Typkontrakt och systemiska invarianter';

  switch (komplettInput.fas) {
    case 'avsikt':
      systemInstruction = 'Fokusera på mänsklig avsikt, intention och att formulera korta Gherkin-scenarier.';
      break;
    case 'provning':
      systemInstruction = 'Fokusera på 3 ortogonala alternativ (reverse-direction), resiliensgranskning (check-alignment) och epistemisk rannsakan.';
      break;
    case 'konstruktion':
      systemInstruction = `Fokusera på TDD-loop, isolerad kodmodifiering och kvalitetsgrindar. ${invarianterStr}.`;
      if (input.kontextMinne && Array.isArray(input.kontextMinne)) {
         const invarianter = input.kontextMinne.filter(m => m.typ === 'systemisk_invariant');
         if (invarianter.length > 0) {
           systemInstruction += ' ' + invarianter.map(i => i.innehåll).join(' ');
         }
      }
      break;
    case 'besiktning':
      systemInstruction = 'Fokusera på reflekterande debriefing, programutvärdering och processlärdomar.';
      break;
    default:
      systemInstruction = 'Standard instruktion för swarm-agent.';
  }

  // Slumpmässig men deterministisk beräkning av tokens
  const baseTokens = 150;
  const taskTokens = input.uppdrag.length * 2;
  const beraknadeTokensUngefar = baseTokens + taskTokens;

  return {
    systemInstruction,
    userPrompt: `Genomför uppdrag: ${input.uppdrag}`,
    beraknadeTokensUngefar,
  };
}
