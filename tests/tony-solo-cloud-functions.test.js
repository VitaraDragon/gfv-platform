import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const svcSrc = readFileSync(join(process.cwd(), 'core/services/tony-service.js'), 'utf8');

describe('Tony solo Cloud Functions (no browser Gemini)', () => {
  it('tony-service non importa firebase/ai da esm.sh', () => {
    expect(svcSrc).not.toMatch(/esm\.sh\/firebase/);
    expect(svcSrc).not.toMatch(/GoogleAIBackend/);
    expect(svcSrc).not.toMatch(/\bgetAI\b/);
    expect(svcSrc).not.toMatch(/\bgetGenerativeModel\b/);
    expect(svcSrc).not.toMatch(/_buildModel\s*\(/);
  });

  it('init imposta sempre _useCallable e collega tonyAsk', () => {
    expect(svcSrc).toMatch(/this\._useCallable\s*=\s*true/);
    expect(svcSrc).toMatch(/httpsCallable\(functions,\s*'tonyAsk'\)/);
    expect(svcSrc).toMatch(/\[Tony\] Uso Cloud Function tonyAsk\./);
    expect(svcSrc).toMatch(/\[Tony\] Streaming SSE tonyAskStream attivo\./);
  });
});
