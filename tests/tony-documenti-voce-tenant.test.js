/**
 * Tony documenti/voce: tenant e moduli solo dal server (membership + doc tenant).
 * @vitest-environment node
 */
import { createRequire } from 'module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const requireFromFunctions = createRequire(path.join(root, 'functions', 'package.json'));
const { HttpsError } = requireFromFunctions('firebase-functions/v2/https');
const {
  handleTonyExtractDocument,
  resolveTenantIdForTony,
  resolveTenantSubscriptionPlan,
  resolveTenantPlanAndModules,
} = require('../functions/tony-extract-document.js');
const { handleTonyTranscribeAudio } = require('../functions/tony-transcribe-audio.js');
const {
  clientTenantIdHint,
  TONY_TENANT_DENIED,
  TONY_TENANT_MISSING,
} = require('../functions/tony-tenant-auth.js');
const { publicStreamErrorMessage } = require('../functions/tony-ask-stream.js');

function makeFakeDb({ users = {}, tenants = {} } = {}) {
  return {
    collection(name) {
      const store = name === 'users' ? users : name === 'tenants' ? tenants : {};
      return {
        doc(id) {
          return {
            async get() {
              const data = store[id];
              return {
                exists: data != null,
                data: () => data,
              };
            },
          };
        },
      };
    },
  };
}

const managerUser = {
  tenantMemberships: {
    az1: { ruoli: ['manager'], stato: 'attivo', tenantIdPredefinito: true },
  },
};

describe('clientTenantIdHint — reqData.tenantId', () => {
  it('explicitTenantId ha priorità su dashboard/ctx', () => {
    expect(
      clientTenantIdHint({ tenantId: 'dash' }, { tenantId: 'ctx' }, 'explicit')
    ).toBe('explicit');
    expect(clientTenantIdHint({ tenantId: 'dash' }, { tenantId: 'ctx' })).toBe('dash');
    expect(clientTenantIdHint({}, { tenantId: 'ctx' })).toBe('ctx');
  });
});

describe('tonyExtractDocument — tenant/membership', () => {
  it('altro tenant dichiarato dal client → permission-denied', async () => {
    const db = makeFakeDb({ users: { u1: managerUser }, tenants: { az1: { plan: 'base', modules: ['magazzino'] } } });
    await expect(
      resolveTenantIdForTony(db, 'u1', { tenantId: 'az-altro' }, {}, 'az-altro')
    ).rejects.toMatchObject({ code: 'permission-denied', message: TONY_TENANT_DENIED });
  });

  it('membership non attiva → permission-denied', async () => {
    const db = makeFakeDb({
      users: {
        u1: {
          tenantMemberships: {
            az1: { ruoli: ['manager'], stato: 'disattivato' },
          },
        },
      },
    });
    await expect(resolveTenantIdForTony(db, 'u1', {}, {}, 'az1')).rejects.toMatchObject({
      code: 'permission-denied',
    });
  });

  it('senza membership attiva → permission-denied', async () => {
    const db = makeFakeDb({ users: { u1: { tenantMemberships: {} } } });
    await expect(resolveTenantIdForTony(db, 'u1', {}, {}, null)).rejects.toMatchObject({
      code: 'permission-denied',
      message: TONY_TENANT_MISSING,
    });
  });

  it('tenant mancante: stesso permission-denied, niente fallback piano client', async () => {
    const db = makeFakeDb({ users: { u1: managerUser }, tenants: {} });
    await expect(resolveTenantPlanAndModules(db, 'az1')).rejects.toMatchObject({
      code: 'permission-denied',
      message: TONY_TENANT_MISSING,
    });
    await expect(
      resolveTenantSubscriptionPlan(db, { plan: 'base' }, { plan: 'base' }, 'az1')
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });
});

describe('tonyExtractDocument — moduli Magazzino solo server', () => {
  it('moduli extra dal client ignorati: senza Magazzino sul server resta negato', async () => {
    const db = makeFakeDb({
      users: { u1: managerUser },
      tenants: {
        az1: { plan: 'base', modules: ['manodopera'] },
      },
    });
    await expect(
      handleTonyExtractDocument(db, {
        auth: { uid: 'u1' },
        data: {
          tenantId: 'az1',
          pages: [{ mimeType: 'image/jpeg', data: 'QUJD' }],
          context: {
            dashboard: {
              tenantId: 'az1',
              moduli_attivi: ['magazzino', 'tony'],
            },
            moduli_attivi: ['magazzino'],
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'permission-denied',
      message: expect.stringMatching(/Magazzino/i),
    });
  });

  it('con Magazzino sul server passa il gate moduli (poi può fallire su Gemini key/pages)', async () => {
    const db = makeFakeDb({
      users: { u1: managerUser },
      tenants: {
        az1: { plan: 'base', modules: ['magazzino'] },
      },
    });
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await expect(
        handleTonyExtractDocument(db, {
          auth: { uid: 'u1' },
          data: {
            tenantId: 'az1',
            pages: [{ mimeType: 'image/jpeg', data: 'QUJD' }],
            context: { dashboard: { tenantId: 'az1', moduli_attivi: [] } },
          },
        })
      ).rejects.toMatchObject({ code: 'failed-precondition' });
    } finally {
      if (origKey == null) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = origKey;
    }
  });
});

describe('tonyTranscribeAudio — adapter membership', () => {
  it('deps.resolveTenantId che nega altro tenant → permission-denied prima di Gemini', async () => {
    const deps = {
      resolveTenantId: vi.fn(async () => {
        throw new HttpsError('permission-denied', TONY_TENANT_DENIED);
      }),
      resolvePlan: vi.fn(async () => 'base'),
    };
    await expect(
      handleTonyTranscribeAudio(
        {},
        {
          auth: { uid: 'u1' },
          data: {
            tenantId: 'az-altro',
            audio: { mimeType: 'audio/mp4', data: 'QUJD' },
            context: { dashboard: { tenantId: 'az-altro' } },
          },
        },
        deps
      )
    ).rejects.toMatchObject({ code: 'permission-denied', message: TONY_TENANT_DENIED });
    expect(deps.resolvePlan).not.toHaveBeenCalled();
  });

  it('adapter stile index: passa explicitTenantId a resolveTenantIdForTony-like', async () => {
    const seen = [];
    const deps = {
      resolveTenantId: vi.fn(async (_db, uid, dashboard, ctx, explicit) => {
        seen.push({ uid, dashboard, ctxTenant: ctx.tenantId, explicit });
        throw new HttpsError('permission-denied', TONY_TENANT_DENIED);
      }),
      resolvePlan: vi.fn(async () => 'base'),
    };
    await expect(
      handleTonyTranscribeAudio(
        {},
        {
          auth: { uid: 'u1' },
          data: {
            tenantId: 'az-hint',
            audio: { mimeType: 'audio/mp4', data: 'QUJD' },
            context: { dashboard: { tenantId: 'dash' } },
          },
        },
        deps
      )
    ).rejects.toMatchObject({ code: 'permission-denied' });
    expect(seen[0].explicit).toBe('az-hint');
    expect(seen[0].dashboard).toEqual({ tenantId: 'dash' });
  });
});

describe('tonyAskStream — errori non HttpsError', () => {
  it('non espone err.message grezzo al client', () => {
    const leaky = new Error('Stack segreto uid=abc tenant=xyz');
    expect(publicStreamErrorMessage(leaky)).toBe('Errore interno');
    expect(publicStreamErrorMessage(leaky)).not.toMatch(/segreto|uid=|tenant=/);
  });

  it('HttpsError conserva il messaggio', () => {
    expect(publicStreamErrorMessage(new HttpsError('permission-denied', 'Negato'))).toBe('Negato');
  });
});
