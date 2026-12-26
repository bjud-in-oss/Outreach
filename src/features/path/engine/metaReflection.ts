import { z } from 'zod';
import { SessionAdapter } from '../model/types';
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
    // Töm papperskorg (vi returnerar en ny tom lista för papperskorgen som ska användas)
    const nyPapperskorg: any[] = [];
    
    // Flytta inaktuella poster till papperskorgen
    const inaktuella = queue.filter(p => inaktuellaIds.includes(p.id));
    nyPapperskorg.push(...inaktuella);
    
    // Behåll endast aktiva poster
    const aktivaPoster = queue.filter(p => !inaktuellaIds.includes(p.id));
    
    // Sortera aktiva poster: HOG > MEDEL > LAG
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

function numreraKod(kod: string): string {
    return kod
        .split('\n')
        .map((rad, index) => `${index + 1}: ${rad}`)
        .join('\n');
}

function rensaMarkdown(svar: string): string {
    const trimmed = svar.trim();
    if (trimmed.startsWith('```')) {
        const firstNewline = trimmed.indexOf('\n');
        if (firstNewline !== -1) {
            let content = trimmed.substring(firstNewline + 1);
            if (content.endsWith('```')) {
                content = content.substring(0, content.length - 3).trim();
            }
            return content;
        }
    }
    return trimmed;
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

export interface BevisbaseradGranskningInput {
    ticketId: string;
    biljettKontrakt: string;
    kallkodsFiler: Record<string, string>;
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

export async function korBevisbaseradGranskning(
    adapter: SessionAdapter,
    input: BevisbaseradGranskningInput
): Promise<BevisbaseradGranskningResultat> {
    let kodPresentation = "Källkodsfiler:\n";
    for (const [filnamn, innehall] of Object.entries(input.kallkodsFiler)) {
        kodPresentation += `--- ${filnamn} ---\n${numreraKod(innehall)}\n\n`;
    }
    if (input.testKod !== undefined) {
        kodPresentation += `--- Testkod ---\n${numreraKod(input.testKod)}\n\n`;
    }

    const promptSteg1 = {
        systemInstruction: "Du är en expert på metareflektion och kvalitetsgranskning. Analysera om koden innehåller några brister.",
        userPrompt: `Biljett ID: ${input.ticketId}\nBiljettkontrakt: ${input.biljettKontrakt}\n\nKällkod och (valfri) testkod:\n${kodPresentation}\n\nAnalysera och svara strikt i JSON enligt schemat: { harBrist: boolean, filnamn?: string, radnummer?: number, bristBeskrivning?: string, kontraktsCitat?: string }`,
        thinkingLevel: 'HIGH' as const,
    };

    const resSteg1 = await adapter.skicka(promptSteg1);
    let parsedSteg1;
    try {
        const rawJson1 = rensaMarkdown(typeof resSteg1.svar === 'string' ? resSteg1.svar : JSON.stringify(resSteg1.svar));
        parsedSteg1 = Steg1SvarSchema.parse(JSON.parse(rawJson1));
    } catch (e) {
        throw new Error('Kunde inte tolka svar från Steg 1 som JSON: ' + (e instanceof Error ? e.message : String(e)));
    }

    if (!parsedSteg1.harBrist) {
        return {
            harBrist: false,
            steg2Kord: false,
            slutligKritik: null,
        };
    }

    const adrInfo = input.adrRubriker && input.adrRubriker.length > 0
        ? `Aktuella ADR-rubriker att spegla mot:\n${input.adrRubriker.join('\n')}\n\n`
        : '';

    const promptSteg2 = {
        systemInstruction: "Du är en expert på metareflektion och omvänd bevisbörda. Granska den flaggade bristen kritiskt och motbevisa falsklarm.",
        userPrompt: `Biljett ID: ${input.ticketId}\n${adrInfo}Flaggad brist från Steg 1:\nFil: ${parsedSteg1.filnamn || 'okänt'}\nRad: ${parsedSteg1.radnummer ?? 'okänt'}\nBeskrivning: ${parsedSteg1.bristBeskrivning || 'ingen'}\n\nKällkod och (valfri) testkod:\n${kodPresentation}\n\nTillämpa omvänd bevisbörda. Svara strikt i JSON med fälten: bekraftad (boolean), samt MetaKritikResultatSchema fält (bedomning, kritikText, motivering, forbattringAtgard, prioritet).`,
        thinkingLevel: 'HIGH' as const,
    };

    const resSteg2 = await adapter.skicka(promptSteg2);
    let parsedSteg2;
    try {
        const rawJson2 = rensaMarkdown(typeof resSteg2.svar === 'string' ? resSteg2.svar : JSON.stringify(resSteg2.svar));
        parsedSteg2 = Steg2SvarSchema.parse(JSON.parse(rawJson2));
    } catch (e) {
        throw new Error('Kunde inte tolka svar från Steg 2 som JSON: ' + (e instanceof Error ? e.message : String(e)));
    }

    if (!parsedSteg2.bekraftad || parsedSteg2.bedomning === 'AVVISAD_FELAKTIG') {
        const slutligKritik: MetaKritikResultat = {
            bedomning: 'AVVISAD_FELAKTIG',
            kritikText: parsedSteg2.kritikText || 'Bristen avvisades i Steg 2 (Omvänd bevisbörda)',
            motivering: parsedSteg2.motivering || 'Ingen giltig brist påträffades vid granskning mot ADR-invarianter.',
            forbattringAtgard: parsedSteg2.forbattringAtgard,
            prioritet: parsedSteg2.prioritet || 'LAG',
        };
        return {
            harBrist: false,
            steg2Kord: true,
            slutligKritik,
        };
    } else {
        const slutligKritik: MetaKritikResultat = {
            bedomning: parsedSteg2.bedomning,
            kritikText: parsedSteg2.kritikText,
            motivering: parsedSteg2.motivering,
            forbattringAtgard: parsedSteg2.forbattringAtgard,
            prioritet: parsedSteg2.prioritet,
        };
        return {
            harBrist: true,
            steg2Kord: true,
            slutligKritik,
            filnamn: parsedSteg2.filnamn || parsedSteg1.filnamn,
            radnummer: parsedSteg2.radnummer !== undefined ? parsedSteg2.radnummer : parsedSteg1.radnummer,
        };
    }
}
