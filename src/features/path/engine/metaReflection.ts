import { z } from 'zod';
import { SessionAdapter, CompiledPrompt } from '../model/types';
import { MetaKritikResultatSchema, MetaKritikResultat } from '../contracts/pathSchema';

export async function genereraKonstruktivKritik(
    adapter: SessionAdapter, 
    kontextMinne: Record<string, any>
): Promise<MetaKritikResultat> {
    const prompt = {
        systemInstruction: "Du är en expert på metareflektion och kvalitetsgranskning.",
        userPrompt: `Granska utfallet och ge konstruktiv kritik. Kontextminne: ${JSON.stringify(kontextMinne)}`
    };
    
    const res = await adapter.skicka(prompt);
    let parsed;
    try {
        parsed = typeof res.svar === 'string' ? JSON.parse(res.svar) : res.svar;
    } catch (e) {
        throw new Error('Kunde inte tolka svar som JSON från metareflektion');
    }
    
    return MetaKritikResultatSchema.parse(parsed);
}

export function rensaGenomfordaBatchPoster(batchKoper: any[], ids: string[]): any[] {
    return batchKoper.filter(p => !ids.includes(p.id));
}

export function omprioriteraBatchQueue(
    queue: any[], 
    papperskorg: any[], 
    inaktuellaIds: string[] = []
): { aktiva: any[], papperskorg: any[] } {
    const nyPapperskorg: any[] = [];
    
    const inaktuella = queue.filter(p => inaktuellaIds.includes(p.id));
    nyPapperskorg.push(...inaktuella);
    
    const aktivaPoster = queue.filter(p => !inaktuellaIds.includes(p.id));
    
    const prioritetVarde = { HOG: 3, MEDEL: 2, LAG: 1 };
    aktivaPoster.sort((a, b) => {
        const prioA = prioritetVarde[a.prioritet as keyof typeof prioritetVarde] || 0;
        const prioB = prioritetVarde[b.prioritet as keyof typeof prioritetVarde] || 0;
        return prioB - prioA;
    });
    
    return {
        aktiva: aktivaPoster,
        papperskorg: nyPapperskorg
    };
}

export interface BevisbaseradGranskningInput {
  ticketId: string;
  biljettKontrakt: string;
  källkodsFiler: Record<string, string>;
  testKod?: string;
  adrRubriker?: string[];
}

export interface BevisbaseradGranskningResultat {
  harBrist: boolean;
  steg2Kord: boolean;
  slutligKritik: MetaKritikResultat | null;
  filnamn?: string;
  radnummer?: number;
}

function formateraKod(källkodsFiler: Record<string, string>, testKod?: string): string {
    const rader: string[] = [];
    for (const [filnamn, innehall] of Object.entries(källkodsFiler)) {
        rader.push(`=== Fil: ${filnamn} ===`);
        const raderIFil = innehall.split(/\r?\n/);
        for (let i = 0; i < raderIFil.length; i++) {
            rader.push(`${i + 1}: ${raderIFil[i]}`);
        }
        rader.push('');
    }
    if (testKod !== undefined) {
        rader.push(`=== Testkod ===`);
        const raderITest = testKod.split(/\r?\n/);
        for (let i = 0; i < raderITest.length; i++) {
            rader.push(`${i + 1}: ${raderITest[i]}`);
        }
    }
    return rader.join('\n').trim();
}

function parseMarkdownJson(raw: string): any {
    let s = raw.trim();
    if (s.startsWith('```')) {
        const idx = s.indexOf('\n');
        if (idx !== -1) {
            s = s.substring(idx + 1);
        }
    }
    if (s.endsWith('```')) {
        s = s.substring(0, s.lastIndexOf('```'));
    }
    s = s.trim();
    return JSON.parse(s);
}

const Steg1SvarSchema = z.object({
  harBrist: z.boolean(),
  filnamn: z.string().optional(),
  radnummer: z.number().optional(),
  bristBeskrivning: z.string().optional(),
  kontraktsCitat: z.string().optional(),
});

const Steg2SvarSchema = MetaKritikResultatSchema.extend({
  bekraftad: z.boolean(),
  filnamn: z.string().optional(),
  radnummer: z.number().optional(),
});

export async function korBevisbaseradGranskning(
    adapter: SessionAdapter, 
    input: BevisbaseradGranskningInput
): Promise<BevisbaseradGranskningResultat> {
    const formattedCode = formateraKod(input.källkodsFiler, input.testKod);
    
    const adrStr = input.adrRubriker ? JSON.stringify(input.adrRubriker) : '[]';
    
    const step1Prompt: CompiledPrompt = {
        systemInstruction: "Du är en expert på metareflektion och kvalitetsgranskning. Analysera koden och biljettkontraktet för att avgöra om det finns någon implementeringsbrist, saknad guard, eller avvikelser.",
        userPrompt: `Ticket ID: ${input.ticketId}\nBiljettkontrakt:\n${input.biljettKontrakt}\n\nKod (1-baserat radnumrerad):\n${formattedCode}\n\nADR-rubriker: ${adrStr}`,
        thinkingLevel: 'HIGH'
    };
    
    const res1 = await adapter.skicka(step1Prompt);
    let parsed1;
    try {
        const raw1 = typeof res1.svar === 'string' ? res1.svar : JSON.stringify(res1.svar);
        parsed1 = parseMarkdownJson(raw1);
    } catch (e) {
        throw new Error('Kunde inte tolka svar som JSON från Steg 1');
    }
    
    const steg1Result = Steg1SvarSchema.parse(parsed1);
    
    if (!steg1Result.harBrist) {
        return {
            harBrist: false,
            steg2Kord: 0 as any,
            slutligKritik: null
        };
    }
    
    const step1Json = JSON.stringify(steg1Result);
    
    const step2Prompt: CompiledPrompt = {
        systemInstruction: "Du är en expert på metareflektion och verifiering. Din uppgift är att granska Steg 1-fyndet med omvänd bevisbörda. Utgå från att koden är korrekt och bevisa motsatsen.",
        userPrompt: `Ticket ID: ${input.ticketId}\nBiljettkontrakt:\n${input.biljettKontrakt}\n\nSteg 1-fynd:\n${step1Json}\n\nKod (1-baserat radnumrerad):\n${formattedCode}\n\nADR-rubriker: ${adrStr}`,
        thinkingLevel: 'HIGH'
    };
    
    const res2 = await adapter.skicka(step2Prompt);
    let parsed2;
    try {
        const raw2 = typeof res2.svar === 'string' ? res2.svar : JSON.stringify(res2.svar);
        parsed2 = parseMarkdownJson(raw2);
    } catch (e) {
        throw new Error('Kunde inte tolka svar som JSON från Steg 2');
    }
    
    const steg2Result = Steg2SvarSchema.parse(parsed2);
    
    const ogilltigBrist = !steg2Result.bekraftad || steg2Result.bedomning === 'AVVISAD_FELAKTIG';
    
    const slutligKritik: MetaKritikResultat = {
        bedomning: ogilltigBrist ? 'AVVISAD_FELAKTIG' : steg2Result.bedomning,
        kritikText: steg2Result.kritikText,
        motivering: steg2Result.motivering,
        forbattringAtgard: steg2Result.forbattringAtgard,
        prioritet: steg2Result.prioritet,
    };
    
    return {
        harBrist: !ogilltigBrist,
        steg2Kord: true,
        slutligKritik,
        filnamn: steg2Result.filnamn || steg1Result.filnamn,
        radnummer: steg2Result.radnummer ?? steg1Result.radnummer,
    };
}
