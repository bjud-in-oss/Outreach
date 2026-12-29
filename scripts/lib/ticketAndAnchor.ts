import * as fs from 'fs';
import * as path from 'path';

export type { SourceManifestEntry, BatchPlan } from './contextBatcher.js';
export { buildSourceManifest, planContextBatches, buildCrashDumpPayload } from './contextBatcher.js';

export function getRequiredFiles(ticketPrompt: string, isMaint: boolean, targetDomain: string): string[] {
  const targetMatch = ticketPrompt.match(/\*\*Målfiler:\*\*[ \t]*(.+)/);
  if (targetMatch) {
    const filesPart = targetMatch[1];
    const fileMatches = filesPart.match(/`([^`]+)`/g);
    if (fileMatches) {
      return fileMatches.map(m => m.replace(/`/g, ''));
    }
  }

  if (isMaint) {
    const scriptFiles = ticketPrompt.match(/scripts\/[a-zA-Z0-9_\-./]+\.(?:ts|js)/g) || [];
    const sharedFiles = ticketPrompt.match(/src\/shared\/[a-zA-Z0-9_\-./]+\.(?:tsx|ts)\b/g) || [];
    const rootFiles = ticketPrompt.match(/(?:vite\.config\.ts|package\.json|src\/App\.tsx)/g) || [];
    return Array.from(new Set([...scriptFiles, ...sharedFiles, ...rootFiles]));
  }
  const promptFiles = ticketPrompt.match(new RegExp(`src/features/${targetDomain}/[a-zA-Z0-9_/\\-]+\\.(?:tsx|ts)\\b`, 'g')) || [];
  return Array.from(new Set(promptFiles)).filter(f => !f.includes('__tests__') && !f.endsWith('index.ts'));
}

export function getCompactTicketWindow(ticketsMdContent: string, recentVerifiedLimit = 5): string {
  const lines = ticketsMdContent.split('\n');
  const verifiedLines = lines.filter(l => l.includes('(VERIFIED)'));
  const recentVerified = verifiedLines.slice(-recentVerifiedLimit);
  
  let windowOutput = '# RECENTLY VERIFIED TICKETS\n';
  if (recentVerified.length === 0) {
    windowOutput += 'Inga nyligen verifierade biljetter hittades.\n';
  } else {
    windowOutput += recentVerified.join('\n') + '\n';
  }
  
  return windowOutput;
}

export function extractErrorSignature(log: string, maxLines = 15): string {
  const signatureRegex = /Error|FAIL|Transform failed|SyntaxError|TypeError|AssertionError|error TS|RADGRÄNSBROTT|✘|\[ERROR\]|❌|File:/;
  return log
    .split('\n')
    .filter(l => signatureRegex.test(l))
    .slice(0, maxLines)
    .join('\n');
}

export function validateTicketScope(ticketPrompt: string, isMaint: boolean, targetDomain: string): { valid: boolean; reason?: string } {
  const required = getRequiredFiles(ticketPrompt, isMaint, targetDomain);
  if (required.length > 4) {
    return { valid: false, reason: `För många målfiler angivna (${required.length}). Maximalt 4 målfiler tillåtna per biljett. Vänligen klyv biljetten.` };
  }
  
  const existingFiles = required.filter(f => fs.existsSync(path.resolve(process.cwd(), f)));
  if (existingFiles.length > 2) {
    return { valid: false, reason: `För många befintliga målfiler på disk (${existingFiles.length}). Maximalt 2 befintliga målfiler får ändras per biljett. Vänligen klyv biljetten.` };
  }
  
  const prereqMatch = ticketPrompt.match(/\*\*Förutsättning:\*\*\s*(.+)/);
  const ticketsMdPath = path.resolve(process.cwd(), 'doc', 'TICKETS.md');
  if (prereqMatch && fs.existsSync(ticketsMdPath)) {
    const ticketsMd = fs.readFileSync(ticketsMdPath, 'utf-8');
    const prereqIds = prereqMatch[1].match(/TCK-(?:MAINT-)?\d+(?:[A-Z0-9-]*[A-Z0-9])?/g) || [];
    for (const reqId of prereqIds) {
      if (!ticketsMd.includes(`[x] **${reqId}** (VERIFIED)`)) {
        return { valid: false, reason: `Förutsättning ej uppfylld: ${reqId} saknar (VERIFIED) i doc/TICKETS.md.` };
      }
    }
  }

  return { valid: true };
}

export function selectRelevantRetryFiles(candidateFiles: string[], errorLog: string): string[] {
  const relevant: string[] = [];
  const lowercaseLog = errorLog.replace(/transient_[^\s:()]+/gi, '').toLowerCase();
  
  for (const file of candidateFiles) {
    const filename = path.basename(file).toLowerCase();
    const basename = path.basename(file, path.extname(file)).toLowerCase();
    
    if (lowercaseLog.includes(filename) || lowercaseLog.includes(basename)) {
      relevant.push(file);
      continue;
    }
    
    if (file.includes('maintValidation') && (lowercaseLog.includes('validate') || lowercaseLog.includes('maint'))) {
      relevant.push(file);
      continue;
    }
    if (file.includes('ticketAndAnchor') && (lowercaseLog.includes('ticket') || lowercaseLog.includes('anchor'))) {
      relevant.push(file);
      continue;
    }
    if (file.includes('run-planera-live') && lowercaseLog.includes('planera')) {
      relevant.push(file);
      continue;
    }
  }
  
  return relevant.length > 0 ? relevant : candidateFiles.slice(0, 2);
}

export function extractCuratedRange(content: string, startLine: number, endLine: number): string {
  const lines = content.split('\n');
  const actualStart = Math.max(1, startLine);
  const actualEnd = Math.min(lines.length, endLine);
  
  if (actualStart > actualEnd) return '';
  
  const slicedLines = lines.slice(actualStart - 1, actualEnd);
  
  const resultLines = slicedLines.map((line, index) => {
    const actualLineNum = actualStart + index;
    return `[${actualLineNum}] ${line}`;
  });

  return `--- [TRUNKERAT RADINTERVALL ${actualStart}-${actualEnd}] ---\n${resultLines.join('\n')}\n--- [SLUT PÅ TRUNKERAT INTERVALL] ---`;
}

export function buildRetryAnchor(
  testContent: string,
  currentSourceSummary: string,
  testLog: string,
  maxChars = 36000
): string {
  let truncatedSource = currentSourceSummary;
  
  const errorLineMatch = testLog.match(/(?:scripts|src)\/(?!__tests__\/)(?:(?!\.(?:test|spec)\.)[^\s:()])+:(\d+)/);
  
  if (errorLineMatch) {
    const errorLine = parseInt(errorLineMatch[1], 10);
    const lines = currentSourceSummary.split('\n');
    
    const headerLines = lines.slice(0, 40);
    const headerContent = headerLines.join('\n');
    
    const startLine = Math.max(1, errorLine - 80);
    const endLine = Math.min(lines.length, errorLine + 80);
    const rangeContent = extractCuratedRange(currentSourceSummary, startLine, endLine);
    
    truncatedSource = `${headerContent}\n\n${rangeContent}`;
  } else {
    const lines = currentSourceSummary.split('\n');
    if (lines.length > 160) {
      const startLine = lines.length - 160;
      truncatedSource = extractCuratedRange(currentSourceSummary, startLine, lines.length);
    }
  }

  const newAnchor = `TESTKOD (OFÖRÄNDERLIG LAG):\n${testContent}\n\nBEFINTLIG KÄLLKOD:\n${truncatedSource}\n\nFELLOGG:\n${testLog}`;
  
  const budget = Math.floor(maxChars * 0.85);
  if (newAnchor.length <= budget) return newAnchor;
  console.warn(`⚠️ [RETRY-ANCHOR]: Storlek (${newAnchor.length}) närmar sig maxgränsen. Överväg KLYV_BILJETT.`);
  const logPart = `\n\nFELLOGG:\n${testLog.slice(0, Math.max(400, Math.floor(budget * 0.25)))}`;
  const rem = Math.max(0, budget - logPart.length - 50);
  let tCap = Math.floor(rem * 0.35), sCap = rem - tCap;
  if (testContent.length < tCap) sCap += tCap - testContent.length;
  else if (truncatedSource.length < sCap) tCap += sCap - truncatedSource.length;
  const tOut = testContent.length > tCap ? testContent.slice(0, tCap) + '\n...[TRUNKERAD]' : testContent;
  const sOut = truncatedSource.length > sCap ? truncatedSource.slice(0, sCap) + '\n...[TRUNKERAD]' : truncatedSource;
  return `TESTKOD (OFÖRÄNDERLIG LAG):\n${tOut}\n\nBEFINTLIG KÄLLKOD:\n${sOut}${logPart}`;
}
export function resolveTransientTestExt(ticketPrompt: string, isMaint: boolean, targetDomain: string): 'ts' | 'tsx' {
  if (targetDomain === 'a2ui') return 'tsx';
  return getRequiredFiles(ticketPrompt, isMaint, targetDomain).some((f) => f.endsWith('.tsx')) ? 'tsx' : 'ts';
}

export function extractPermanentRegressionFiles(errorLog: string): string[] {
  const clean = (errorLog || '').replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').replace(/\\/g, '/');
  const m = clean.match(/src\/features\/[a-zA-Z0-9_-]+\/__tests__\/[^\s:()'"]+\.(?:test|spec)\.[tj]sx?/g) || [];
  return Array.from(new Set(m.filter((x) => !x.includes('transient_'))));
}
export function buildPermanentRegressionContext(errorLog: string, rootDir = process.cwd(), maxChars = 4000): string {
  const files = extractPermanentRegressionFiles(errorLog).slice(0, 2);
  if (!files.length) return '';
  const clean = errorLog.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').replace(/\\/g, '/');
  const per = Math.floor(maxChars / files.length);
  const parts: string[] = [];
  for (const rel of files) {
    const full = path.resolve(rootDir, rel);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf-8');
    const esc = rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const lm = clean.match(new RegExp(esc + ':(\\d+)'));
    const ex = lm ? extractCuratedRange(content, parseInt(lm[1], 10) - 35, parseInt(lm[1], 10) + 35) : content.slice(0, per);
    parts.push(`--- PERMANENT REGRESSIONSTEST (SKRIVSKYDDAD LAG — ALDRIG TESTBUGG): ${rel} ---\n${ex.slice(0, per)}`);
  }
  return parts.join('\n\n').slice(0, maxChars);
}
