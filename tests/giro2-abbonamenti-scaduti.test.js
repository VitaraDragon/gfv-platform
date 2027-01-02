/**
 * Secondo giro abbonamenti: piano scaduto, acquisto moduli, avvisi per abbonamento,
 * ricerca diretta dell'azienda. Stripe e Firestore finti, nessuna chiamata reale.
 * @vitest-environment node
 */
import { createRequire } from 'module';
import { describe, it, expect, beforeEach } from 'vitest';
import { isAbbonamentoScaduto as isAbbonamentoScadutoClient, resolveTenantPlanId as resolvePianoClient } from '../core/config/subscription-plans.js';
import { resolveModuleToggleIntent } from '../core/utils/module-access-resolver.js';
import {
  registraStatoAbbonamento,
  attendiControlloScrittura,
  MESSAGGIO_ABBONAMENTO_SCADUTO,
} from '../core/services/abbonamento-sola-lettura.js';

const require = createRequire(import.meta.url);
const requireFunctions = createRequire(new URL('../functions/stripe-billing.js', import.meta.url));

let stripeFinto = null;
const stripePath = requireFunctions.resolve('stripe');
require.cache[stripePath] = {
  id: stripePath,
  filename: stripePath,
  loaded: true,
  exports: function StripeFinto() {
    return stripeFinto;
  },
};

const admin = requireFunctions('firebase-admin');
const { isAbbonamentoScaduto, resolveTenantPlanId } = require('../functions/tenant-plan.js');
const {
  applyModulePurchaseToTenant,
  applyBundlePurchaseToTenant,
  handleStripeInvoicePaid,
  handleStripeInvoicePaymentFailed,
  syncAddonFromStripeSubscription,
  handleCreateStripeCheckoutSession,
} = require('../functions/stripe-billing.js');
const { canStartModuleTrial } = require('../functions/module-trial.js');
const { MESSAGGIO_ABBONAMENTO_SCADUTO: MESSAGGIO_SERVER } = require('../functions/abbonamento-scaduto.js');

const DOMENICA = new Date('2027-01-03T10:00:00Z');
const SABATO = new Date('2027-01-02T10:00:00Z');

function applicaPatch(data, patch) {
  const out = Object.assign({}, data);
  const cancella = admin.firestore.FieldValue.delete();
  Object.entries(patch).forEach(([campo, valore]) => {
    if (valore instanceof admin.firestore.FieldValue && valore.isEqual(cancella)) delete out[campo];
    else out[campo] = valore;
  });
  return out;
}

function creaDb(aziende) {
  const store = new Map(Object.entries(aziende).map(([id, data]) => [id, Object.assign({}, data)]));
  let lettureComplete = 0;
  const snap = (id) => ({
    id,
    exists: store.has(id),
    data: () => (store.has(id) ? Object.assign({}, store.get(id)) : undefined),
  });
  return {
    lettureComplete: () => lettureComplete,
    azienda: (id) => store.get(id),
    collection(nome) {
      if (nome !== 'tenants' && nome !== 'users') throw new Error('collection non prevista: ' + nome);
      return {
        doc: (id) => ({
          id,
          get: async () => (nome === 'tenants' ? snap(id) : { exists: true, data: () => ({ tenantId: 't1', ruoli: ['amministratore'], stato: 'attivo' }) }),
          update: async (patch) => {
            if (nome !== 'tenants' || !store.has(id)) throw new Error('not found: ' + id);
            store.set(id, applicaPatch(store.get(id), patch));
          },
        }),
        where: (campo, _op, valore) => ({
          limit: () => ({
            get: async () => {
              const docs = [...store.keys()]
                .filter((id) => store.get(id)[campo] === valore)
                .map(snap);
              return { empty: docs.length === 0, docs };
            },
          }),
        }),
        get: async () => {
          lettureComplete += 1;
          return { docs: [...store.keys()].map(snap) };
        },
      };
    },
  };
}

function preparaStripe(abbonamenti) {
  const subs = new Map(abbonamenti.map((s) => [s.id, s]));
  stripeFinto = {
    subscriptions: {
      retrieve: async (id) => subs.get(id),
      search: async () => ({ data: [...subs.values()] }),
    },
    checkout: {
      sessions: {
        create: async () => {
          throw new Error('checkout non deve partire');
        },
      },
    },
  };
}

function aziendaBase(extra) {
  return Object.assign(
    {
      plan: 'base',
      status: 'active',
      stripeSubscriptionId: 'sub_base',
      stripeCustomerId: 'cus_1',
      modules: ['tony'],
      activeBundles: [],
      stripeAddons: { tony: { type: 'module', subscriptionId: 'sub_tony' } },
    },
    extra || {}
  );
}

function abbonamento(id, tipo, catalogId, status, extra) {
  return Object.assign(
    {
      id,
      status,
      customer: 'cus_1',
      metadata: { tenantId: 't1', checkoutType: tipo, catalogId },
    },
    extra || {}
  );
}

function fattura(subId, extra) {
  return Object.assign(
    {
      id: 'in_' + subId,
      customer: 'cus_1',
      parent: { subscription_details: { subscription: subId } },
    },
    extra || {}
  );
}

describe('regola del piano scaduto', () => {
  const scaduta = {
    plan: 'base',
    status: 'expired',
    stripeSubscriptionId: 'sub_base',
    expiryDate: '2026-01-01',
  };

  it('server e app usano la stessa regola e non cambiano il piano mostrato', () => {
    expect(isAbbonamentoScaduto(scaduta, DOMENICA)).toBe(true);
    expect(isAbbonamentoScadutoClient(scaduta, DOMENICA)).toBe(true);
    expect(resolveTenantPlanId(scaduta)).toBe('base');
    expect(resolvePianoClient(scaduta)).toBe('base');
  });

  it('Free, Base attivo, past_due, paused e disdetta fino all\'ultimo giorno restano aperti', () => {
    expect(isAbbonamentoScaduto({ piano: 'free', status: 'expired' }, DOMENICA)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase(), SABATO)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase({ status: 'past_due' }), DOMENICA)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase({ status: 'paused' }), DOMENICA)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase({
      status: 'active',
      expiryDate: '2026-12-01',
    }), DOMENICA)).toBe(false);
    expect(isAbbonamentoScadutoClient(aziendaBase(), DOMENICA)).toBe(false);
  });

  it('un piano senza Stripe scade se la data è passata, anche di domenica', () => {
    const storica = { plan: 'base', expiryDate: '2026-06-01' };
    expect(isAbbonamentoScaduto(storica, DOMENICA)).toBe(true);
    expect(isAbbonamentoScaduto({ plan: 'base', expiryDate: '2027-06-01' }, DOMENICA)).toBe(false);
  });
});

describe('domenica con piano scaduto', () => {
  it('il titolare consulta e il messaggio di sola lettura è quello previsto', () => {
    expect(MESSAGGIO_ABBONAMENTO_SCADUTO).toBe(MESSAGGIO_SERVER);
    expect(MESSAGGIO_ABBONAMENTO_SCADUTO).toContain('I tuoi dati sono al sicuro');
    expect(MESSAGGIO_ABBONAMENTO_SCADUTO).toContain('consultarli e scaricarli');
  });

  it('l\'operaio che prova a segnare le ore vede il messaggio', async () => {
    registraStatoAbbonamento('t-ore', aziendaBase({ status: 'expired' }));
    await expect(
      attendiControlloScrittura({ path: 'tenants/t-ore/ore/o1' })
    ).rejects.toMatchObject({ code: 'abbonamento-scaduto', message: MESSAGGIO_ABBONAMENTO_SCADUTO });
  });

  it('dopo il rinnovo si torna a registrare i lavori', async () => {
    registraStatoAbbonamento('t-ore', aziendaBase({ status: 'active' }));
    await expect(
      attendiControlloScrittura({ path: 'tenants/t-ore/lavori/l1' })
    ).resolves.toBeUndefined();
  });

  it('la prova di un modulo non parte e il piano resta quello da rinnovare', () => {
    const tenant = aziendaBase({ status: 'expired', modules: [] , stripeAddons: {} });
    expect(canStartModuleTrial(tenant, 'vigneto', DOMENICA).canStart).toBe(false);
    const intent = resolveModuleToggleIntent(tenant, 'vigneto', {}, DOMENICA);
    expect(intent.action).toBe('require_base');
    expect(intent.reason).toBe('Rinnova prima l\'abbonamento Base.');
    expect(resolveModuleToggleIntent(aziendaBase({ status: 'expired' }), 'tony', {}, DOMENICA).action).toBe('already_active');
  });
});

describe('acquisto moduli con piano scaduto', () => {
  it('il modulo Tony non riattiva il piano', async () => {
    const db = creaDb({ t1: aziendaBase({ status: 'expired', modules: [] , stripeAddons: {} }) });
    await applyModulePurchaseToTenant(db, 't1', 'tony', { subscriptionId: 'sub_tony', customerId: 'cus_1' });
    expect(db.azienda('t1').modules).toContain('tony');
    expect(db.azienda('t1').status).toBe('expired');
  });

  it('il bundle non riattiva il piano', async () => {
    const db = creaDb({ t1: aziendaBase({ status: 'expired', modules: [], stripeAddons: {} }) });
    await applyBundlePurchaseToTenant(db, 't1', 'vigneto-operativo', { subscriptionId: 'sub_bundle', customerId: 'cus_1' });
    expect(db.azienda('t1').activeBundles).toContain('vigneto-operativo');
    expect(db.azienda('t1').status).toBe('expired');
  });

  it('un nuovo acquisto di modulo viene rifiutato prima del pagamento', async () => {
    preparaStripe([]);
    const db = creaDb({ t1: aziendaBase({ status: 'expired' }) });
    await expect(
      handleCreateStripeCheckoutSession(db, 'sk_test_finta', {
        auth: { uid: 'u1', token: { email: 'titolare@example.com' } },
        data: {
          tenantId: 't1',
          checkoutType: 'module',
          catalogId: 'tony',
          successUrl: 'https://example.com/ok',
          cancelUrl: 'https://example.com/no',
        },
      })
    ).rejects.toMatchObject({ message: 'Rinnova prima l\'abbonamento Base.' });
  });

  it('dal webhook un modulo pagato prima della scadenza si registra senza riattivare il piano', async () => {
    const db = creaDb({ t1: aziendaBase({ status: 'expired', modules: [], stripeAddons: {} }) });
    const out = await syncAddonFromStripeSubscription(
      db,
      abbonamento('sub_tony', 'module', 'tony', 'active'),
      'customer.subscription.updated'
    );
    expect(out.ok).toBe(true);
    expect(db.azienda('t1').status).toBe('expired');
  });
});

describe('un avviso per ogni abbonamento', () => {
  beforeEach(() => {
    preparaStripe([
      abbonamento('sub_base', 'plan', 'base', 'past_due'),
      abbonamento('sub_tony', 'module', 'tony', 'past_due'),
    ]);
  });

  it('falliscono Base e Tony, poi si paga Tony e resta l\'avviso del Base, poi si paga il Base', async () => {
    const db = creaDb({
      t1: aziendaBase(),
      t2: aziendaBase({ stripeSubscriptionId: 'sub_altra', stripeCustomerId: 'cus_2' }),
    });
    await handleStripeInvoicePaymentFailed(db, stripeFinto, fattura('sub_base'));
    await handleStripeInvoicePaymentFailed(db, stripeFinto, fattura('sub_tony'));
    const dopoFallimenti = db.azienda('t1');
    expect(dopoFallimenti.billingPaymentFailedAt).toBeTruthy();
    const avvisi = dopoFallimenti.subscriptionStatus.avvisiPagamento;
    expect(avvisi.sub_base.nome).toBe('piano Base');
    expect(avvisi.sub_tony.nome).toBe('modulo Tony');

    preparaStripe([
      abbonamento('sub_base', 'plan', 'base', 'past_due'),
      abbonamento('sub_tony', 'module', 'tony', 'active'),
    ]);
    await handleStripeInvoicePaid(db, stripeFinto, fattura('sub_tony'));
    expect(db.azienda('t1').subscriptionStatus.avvisiPagamento.sub_base).toBeTruthy();
    expect(db.azienda('t1').subscriptionStatus.avvisiPagamento.sub_tony).toBeUndefined();
    expect(db.azienda('t1').billingPaymentFailedAt).toBeTruthy();
    expect(db.azienda('t2').billingPaymentFailedAt).toBeUndefined();

    preparaStripe([
      abbonamento('sub_base', 'plan', 'base', 'active'),
      abbonamento('sub_tony', 'module', 'tony', 'active'),
    ]);
    await handleStripeInvoicePaid(db, stripeFinto, fattura('sub_base'));
    expect(db.azienda('t1').billingPaymentFailedAt).toBeUndefined();
    expect(db.lettureComplete()).toBe(0);
  });

  it('modulo unpaid e poi pagato: l\'avviso del modulo sparisce anche se il record non c\'è più', async () => {
    const db = creaDb({
      t1: aziendaBase({
        modules: [],
        stripeAddons: {},
        billingPaymentFailedAt: 1,
        subscriptionStatus: {
          avvisiPagamento: {
            sub_tony: { tipo: 'module', id: 'tony', nome: 'modulo Tony', quando: 1, subscriptionId: 'sub_tony' },
          },
        },
      }),
    });
    preparaStripe([abbonamento('sub_tony', 'module', 'tony', 'active')]);
    await handleStripeInvoicePaid(db, stripeFinto, fattura('sub_tony'));
    expect(db.azienda('t1').subscriptionStatus.avvisiPagamento.sub_tony).toBeUndefined();
    expect(db.azienda('t1').status).toBe('active');
  });

  it('fattura di un modulo senza metadati, con più aziende: nessuna lettura completa', async () => {
    const db = creaDb({
      t1: aziendaBase(),
      t2: aziendaBase({ stripeSubscriptionId: 'sub_altra', stripeCustomerId: 'cus_2', stripeAddons: {} }),
    });
    preparaStripe([
      abbonamento('sub_tony', 'module', 'tony', 'past_due', { metadata: {} }),
    ]);
    await handleStripeInvoicePaymentFailed(db, stripeFinto, fattura('sub_tony'));
    expect(db.azienda('t1').subscriptionStatus.avvisiPagamento.sub_tony.nome).toBe('modulo Tony');
    expect(db.azienda('t2').billingPaymentFailedAt).toBeUndefined();
    expect(db.lettureComplete()).toBe(0);
  });

  it('il vecchio avviso generico non sparisce solo perché si paga un modulo', async () => {
    const db = creaDb({ t1: aziendaBase({ billingPaymentFailedAt: 1 }) });
    preparaStripe([
      abbonamento('sub_tony', 'module', 'tony', 'active'),
      abbonamento('sub_base', 'plan', 'base', 'past_due'),
    ]);
    await handleStripeInvoicePaid(db, stripeFinto, fattura('sub_tony'));
    expect(db.azienda('t1').billingPaymentFailedAt).toBeTruthy();
  });
});

describe('aziende Free e Base attive', () => {
  it('restano invariate anche sabato e domenica', () => {
    expect(isAbbonamentoScaduto({ piano: 'free' }, SABATO)).toBe(false);
    expect(isAbbonamentoScaduto({ piano: 'free' }, DOMENICA)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase(), SABATO)).toBe(false);
    expect(isAbbonamentoScaduto(aziendaBase(), DOMENICA)).toBe(false);
    expect(isAbbonamentoScadutoClient(aziendaBase(), DOMENICA)).toBe(false);
  });
});
