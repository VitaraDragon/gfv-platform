/**
 * Audit F-04 — ciclo dei pagamenti Stripe (Stripe e Firestore finti, nessuna chiamata reale):
 * - piano, modulo e bundle si attivano solo a pagamento concluso;
 * - una sola regola sugli stati dell'abbonamento per webhook e sincronizzazione;
 * - l'avviso di pagamento fallito sparisce quando la rata viene pagata.
 */
import { createRequire } from 'module';
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';

const require = createRequire(import.meta.url);
const requireFunctions = createRequire(new URL('../functions/stripe-billing.js', import.meta.url));

/** Stripe finto al posto della libreria: `new Stripe(key)` restituisce il client del test. */
let stripeFinto = null;
const stripePath = requireFunctions.resolve('stripe');
const stripeCachePrima = require.cache[stripePath];
require.cache[stripePath] = {
  id: stripePath,
  filename: stripePath,
  loaded: true,
  exports: function StripeFinto() {
    return stripeFinto;
  },
};

const admin = requireFunctions('firebase-admin');
const {
  handleFulfillStripeCheckout,
  handleSyncStripeSubscription,
  handleCancelStripeAddon,
  handleReactivateStripeAddon,
} = require('../functions/stripe-billing.js');
const { handleStripeWebhookRequest } = require('../functions/stripe-webhooks.js');

const CHIAVE = 'sk_test_finta';
const SCADENZA = 1_830_000_000;
const MODULI_BUNDLE = ['vigneto', 'manodopera', 'magazzino'];
const MESSAGGIO_IN_ATTESA = 'Il pagamento non risulta ancora completato.';

function applicaPatch(data, patch) {
  const out = Object.assign({}, data);
  const cancella = admin.firestore.FieldValue.delete();
  Object.entries(patch).forEach(([campo, valore]) => {
    if (valore instanceof admin.firestore.FieldValue && valore.isEqual(cancella)) delete out[campo];
    else out[campo] = valore;
  });
  return out;
}

function creaDb(azienda) {
  const archivi = {
    tenants: new Map([['t1', Object.assign({}, azienda)]]),
    users: new Map([['u1', { tenantId: 't1', ruoli: ['amministratore'], stato: 'attivo' }]]),
  };
  const scritture = [];
  return {
    collection(nome) {
      const store = archivi[nome];
      if (!store) throw new Error('collection non prevista: ' + nome);
      const snap = (id) => ({
        id,
        exists: store.has(id),
        data: () => (store.has(id) ? Object.assign({}, store.get(id)) : undefined),
      });
      return {
        doc: (id) => ({
          get: async () => snap(id),
          update: async (patch) => {
            if (!store.has(id)) throw new Error('not found: ' + id);
            scritture.push(patch);
            store.set(id, applicaPatch(store.get(id), patch));
          },
        }),
        where: (campo, _op, valore) => ({
          limit: () => ({
            get: async () => {
              const docs = [...store.keys()].filter((id) => store.get(id)[campo] === valore).map(snap);
              return { empty: docs.length === 0, docs };
            },
          }),
        }),
        get: async () => ({ docs: [...store.keys()].map(snap) }),
      };
    },
    scritture,
    azienda: () => archivi.tenants.get('t1'),
  };
}

/** Abbonamento come lo manda Stripe: la scadenza sta sulla riga, non più sull'abbonamento. */
function abbonamento(id, tipo, catalogId, status, extra) {
  return Object.assign(
    {
      id,
      status,
      customer: 'cus_1',
      cancel_at_period_end: false,
      items: { data: [{ current_period_end: SCADENZA }] },
      metadata: { tenantId: 't1', checkoutType: tipo, catalogId },
    },
    extra || {}
  );
}

function sessione(sub, paymentStatus) {
  return {
    id: 'cs_' + sub.id,
    mode: 'subscription',
    status: 'complete',
    payment_status: paymentStatus,
    customer: 'cus_1',
    subscription: sub.id,
    client_reference_id: 't1',
    metadata: sub.metadata,
  };
}

/** Fattura nel formato dell'API usata da stripe 18.5.0 (2025-08-27.basil): niente `invoice.subscription`. */
function fattura(subId) {
  return {
    id: 'in_' + subId,
    parent: { type: 'subscription_details', subscription_details: { subscription: subId } },
  };
}

function preparaStripe(abbonamenti, sessioni) {
  const subs = new Map(abbonamenti.map((s) => [s.id, s]));
  const sess = new Map((sessioni || []).map((s) => [s.id, s]));
  const modifiche = [];
  stripeFinto = {
    webhooks: { constructEvent: (raw) => JSON.parse(raw) },
    checkout: { sessions: { retrieve: async (id) => sess.get(id) } },
    subscriptions: {
      retrieve: async (id) => subs.get(id),
      update: async (id, params) => {
        modifiche.push({ id, params });
        subs.set(id, Object.assign({}, subs.get(id), params));
        return subs.get(id);
      },
    },
  };
  return { modifiche };
}

async function webhook(db, type, object) {
  const esito = { status: null };
  const res = {
    status(codice) {
      esito.status = codice;
      return { send() {}, json() {} };
    },
  };
  const req = {
    method: 'POST',
    headers: { 'stripe-signature': 'firma' },
    rawBody: JSON.stringify({ type, data: { object } }),
  };
  await handleStripeWebhookRequest(db, CHIAVE, 'whsec_finto', req, res);
  expect(esito.status).toBe(200);
}

function richiesta(data) {
  return { auth: { uid: 'u1' }, data: Object.assign({ tenantId: 't1' }, data) };
}

function aziendaFree() {
  return { nome: 'Podere di prova', piano: 'free', stato: 'attivo' };
}

function aziendaBase(extra) {
  return Object.assign(
    {
      plan: 'base',
      status: 'active',
      stripeSubscriptionId: 'sub_base',
      stripeCustomerId: 'cus_1',
      modules: [],
      activeBundles: [],
      stripeAddons: {},
    },
    extra || {}
  );
}

function aziendaConTony(extra) {
  return aziendaBase(
    Object.assign(
      {
        modules: ['tony'],
        stripeAddons: { tony: { type: 'module', subscriptionId: 'sub_tony', periodEnd: SCADENZA } },
      },
      extra || {}
    )
  );
}

function aziendaConBundle() {
  return aziendaBase({
    modules: [...MODULI_BUNDLE],
    activeBundles: ['vigneto-operativo'],
    stripeAddons: {
      'vigneto-operativo': {
        type: 'bundle',
        subscriptionId: 'sub_bundle',
        periodEnd: SCADENZA,
        modules: MODULI_BUNDLE,
      },
    },
  });
}

const ACQUISTI = [
  { nome: 'piano Base', tipo: 'plan', catalogId: 'base', azienda: aziendaFree },
  { nome: 'modulo Tony', tipo: 'module', catalogId: 'tony', azienda: aziendaBase },
  { nome: 'bundle Vigneto operativo', tipo: 'bundle', catalogId: 'vigneto-operativo', azienda: aziendaBase },
];

function verificaAttivo(azienda, tipo) {
  if (tipo === 'plan') {
    expect(azienda.plan).toBe('base');
    expect(azienda.status).toBe('active');
    expect(azienda.stripeSubscriptionId).toBe('sub_nuovo');
  } else if (tipo === 'module') {
    expect(azienda.modules).toEqual(['tony']);
    expect(azienda.stripeAddons.tony.subscriptionId).toBe('sub_nuovo');
  } else {
    expect(azienda.modules).toEqual(expect.arrayContaining(MODULI_BUNDLE));
    expect(azienda.activeBundles).toEqual(['vigneto-operativo']);
    expect(azienda.stripeAddons['vigneto-operativo'].subscriptionId).toBe('sub_nuovo');
  }
}

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

beforeEach(() => {
  stripeFinto = null;
});

afterAll(() => {
  vi.restoreAllMocks();
  if (stripeCachePrima) require.cache[stripePath] = stripeCachePrima;
  else delete require.cache[stripePath];
});

describe('acquisto dalla pagina Abbonamento', () => {
  for (const { nome, tipo, catalogId, azienda } of ACQUISTI) {
    const sub = () => abbonamento('sub_nuovo', tipo, catalogId, 'active');

    it(`${nome}: pagato con carta di sabato, si attiva al ritorno e dal webhook`, async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T09:00:00Z') });
      try {
        const s = sessione(sub(), 'paid');
        preparaStripe([sub()], [s]);

        const dalRitorno = creaDb(azienda());
        const res = await handleFulfillStripeCheckout(dalRitorno, CHIAVE, richiesta({ sessionId: s.id }));
        expect(res).toMatchObject({ ok: true, checkoutType: tipo, catalogId });
        verificaAttivo(dalRitorno.azienda(), tipo);

        const dalWebhook = creaDb(azienda());
        await webhook(dalWebhook, 'checkout.session.completed', s);
        verificaAttivo(dalWebhook.azienda(), tipo);
      } finally {
        vi.useRealTimers();
      }
    });

    it(`${nome}: in prova o con sconto totale (niente da pagare) si attiva`, async () => {
      const inProva = abbonamento('sub_nuovo', tipo, catalogId, 'trialing');
      const s = sessione(inProva, 'no_payment_required');
      preparaStripe([inProva], [s]);
      const db = creaDb(azienda());
      await handleFulfillStripeCheckout(db, CHIAVE, richiesta({ sessionId: s.id }));
      verificaAttivo(db.azienda(), tipo);
    });

    it(`${nome}: torna sulla pagina con pagamento non confermato, niente attivazione e messaggio semplice`, async () => {
      const s = sessione(sub(), 'unpaid');
      preparaStripe([sub()], [s]);
      const db = creaDb(azienda());
      await expect(
        handleFulfillStripeCheckout(db, CHIAVE, richiesta({ sessionId: s.id }))
      ).rejects.toMatchObject({ code: 'failed-precondition', message: MESSAGGIO_IN_ATTESA });
      await webhook(db, 'checkout.session.completed', s);
      expect(db.scritture).toHaveLength(0);
      expect(db.azienda()).toEqual(azienda());
    });

    it(`${nome}: pagamento differito confermato dopo, si attiva`, async () => {
      preparaStripe([sub()]);
      const db = creaDb(azienda());
      await webhook(db, 'checkout.session.completed', sessione(sub(), 'unpaid'));
      expect(db.scritture).toHaveLength(0);
      await webhook(db, 'checkout.session.async_payment_succeeded', sessione(sub(), 'paid'));
      verificaAttivo(db.azienda(), tipo);
    });

    it(`${nome}: pagamento differito non riuscito, non si attiva nulla`, async () => {
      preparaStripe([sub()]);
      const db = creaDb(azienda());
      await webhook(db, 'checkout.session.async_payment_failed', sessione(sub(), 'unpaid'));
      expect(db.scritture).toHaveLength(0);
    });

    it(`${nome}: primo pagamento non concluso (incomplete), non si attiva nulla`, async () => {
      preparaStripe([]);
      const db = creaDb(azienda());
      await webhook(
        db,
        'customer.subscription.updated',
        abbonamento('sub_nuovo', tipo, catalogId, 'incomplete')
      );
      expect(db.scritture).toHaveLength(0);
    });

    it(`${nome}: riapre il vecchio link di conferma ad abbonamento chiuso, non si riattiva`, async () => {
      const chiuso = abbonamento('sub_nuovo', tipo, catalogId, 'canceled');
      const s = sessione(chiuso, 'paid');
      preparaStripe([chiuso], [s]);
      const db = creaDb(azienda());
      await expect(
        handleFulfillStripeCheckout(db, CHIAVE, richiesta({ sessionId: s.id }))
      ).rejects.toMatchObject({ code: 'failed-precondition' });
      await webhook(db, 'checkout.session.completed', s);
      expect(db.scritture).toHaveLength(0);
    });
  }
});

describe('rata di un modulo o di un bundle non riuscita', () => {
  const tony = (status, extra) => abbonamento('sub_tony', 'module', 'tony', status, extra);
  const bundle = (status) => abbonamento('sub_bundle', 'bundle', 'vigneto-operativo', status);

  it('Tony past_due: resta acceso mentre Stripe riprova', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaConTony());
    await webhook(db, 'customer.subscription.updated', tony('past_due'));
    expect(db.azienda().modules).toEqual(['tony']);
  });

  it('Tony già tolto: past_due non lo riaccende', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaBase());
    await webhook(db, 'customer.subscription.updated', tony('past_due'));
    expect(db.azienda().modules).toEqual([]);
    expect(db.azienda().stripeAddons).toEqual({});
  });

  for (const status of ['unpaid', 'incomplete_expired']) {
    it(`Tony ${status}: il modulo si spegne`, async () => {
      preparaStripe([]);
      const db = creaDb(aziendaConTony());
      await webhook(db, 'customer.subscription.updated', tony(status));
      expect(db.azienda().modules).toEqual([]);
      expect(db.azienda().stripeAddons.tony).toBeUndefined();
      await webhook(db, 'customer.subscription.updated', tony(status));
      expect(db.azienda().modules).toEqual([]);
    });

    it(`bundle ${status}: si spengono il bundle e i suoi moduli`, async () => {
      preparaStripe([]);
      const db = creaDb(aziendaConBundle());
      await webhook(db, 'customer.subscription.updated', bundle(status));
      expect(db.azienda().modules).toEqual([]);
      expect(db.azienda().activeBundles).toEqual([]);
    });
  }

  it('Tony unpaid e poi pagato: torna acceso e resta collegato al suo abbonamento', async () => {
    preparaStripe([tony('active')]);
    const db = creaDb(aziendaConTony());
    await webhook(db, 'customer.subscription.updated', tony('unpaid'));
    expect(db.azienda().modules).toEqual([]);
    await webhook(db, 'invoice.paid', fattura('sub_tony'));
    expect(db.azienda().modules).toEqual(['tony']);
    expect(db.azienda().stripeAddons.tony.subscriptionId).toBe('sub_tony');
  });

  it('prima carta rifiutata e seconda riuscita: il tentativo scaduto non spegne il modulo pagato', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaConTony());
    await webhook(
      db,
      'customer.subscription.updated',
      abbonamento('sub_primo_tentativo', 'module', 'tony', 'incomplete_expired')
    );
    expect(db.azienda()).toEqual(aziendaConTony());
  });
});

describe('piano Base con rata non riuscita', () => {
  const base = (status) => abbonamento('sub_base', 'plan', 'base', status);

  for (const formato of ['nuovo', 'precedente']) {
    it(`past_due e poi pagato: avviso cancellato e piano attivo (formato fattura ${formato})`, async () => {
      const inv = formato === 'nuovo' ? fattura('sub_base') : { id: 'in_1', subscription: 'sub_base' };
      preparaStripe([base('active')]);
      const db = creaDb(aziendaBase());
      await webhook(db, 'invoice.payment_failed', inv);
      await webhook(db, 'customer.subscription.updated', base('past_due'));
      expect(db.azienda().billingPaymentFailedAt).toBeTruthy();
      expect(db.azienda().status).toBe('active');

      await webhook(db, 'invoice.paid', inv);
      expect(db.azienda()).not.toHaveProperty('billingPaymentFailedAt');
      expect(db.azienda().status).toBe('active');
    });
  }

  it('unpaid e poi pagato (invoice.payment_succeeded): il piano scaduto torna attivo', async () => {
    preparaStripe([base('active')]);
    const db = creaDb(aziendaBase({ status: 'expired', billingPaymentFailedAt: 1 }));
    await webhook(db, 'invoice.payment_succeeded', fattura('sub_base'));
    expect(db.azienda()).not.toHaveProperty('billingPaymentFailedAt');
    expect(db.azienda().status).toBe('active');
  });

  it('piano già scaduto: past_due non lo rimette attivo', async () => {
    preparaStripe([base('past_due')]);
    const db = creaDb(aziendaBase({ status: 'expired' }));
    await webhook(db, 'customer.subscription.updated', base('past_due'));
    expect(db.azienda().status).toBe('expired');
    await handleSyncStripeSubscription(db, CHIAVE, richiesta());
    expect(db.azienda().status).toBe('expired');
  });

  for (const status of ['unpaid', 'canceled', 'incomplete_expired']) {
    it(`${status}: piano scaduto dal webhook e dalla sincronizzazione della pagina`, async () => {
      preparaStripe([base(status)]);
      const dalWebhook = creaDb(aziendaBase());
      await webhook(dalWebhook, 'customer.subscription.updated', base(status));
      expect(dalWebhook.azienda().status).toBe('expired');

      // Documento rimasto Free: la sincronizzazione non deve trasformarlo in Base.
      const dallaPagina = creaDb(aziendaBase({ plan: 'free' }));
      const res = await handleSyncStripeSubscription(dallaPagina, CHIAVE, richiesta());
      expect(res).toMatchObject({ ok: true, subscriptionStatus: status });
      expect(dallaPagina.azienda().status).toBe('expired');
      expect(dallaPagina.azienda().plan).toBe('free');
    });
  }

  it('sincronizzazione con abbonamento in regola: piano attivo come oggi', async () => {
    preparaStripe([base('active')]);
    const db = creaDb(aziendaBase({ plan: 'free' }));
    const res = await handleSyncStripeSubscription(db, CHIAVE, richiesta());
    expect(res.expiryDate).toBe(new Date(SCADENZA * 1000).toISOString());
    expect(db.azienda()).toMatchObject({ plan: 'base', status: 'active' });
  });

  it('prima carta rifiutata e seconda riuscita: il tentativo scaduto non tocca il piano pagato', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaBase());
    await webhook(
      db,
      'customer.subscription.updated',
      abbonamento('sub_primo_tentativo', 'plan', 'base', 'incomplete_expired')
    );
    expect(db.azienda()).toEqual(aziendaBase());
  });

  it('azienda Free che non conclude il primo pagamento: resta Free, non scaduta', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaFree());
    await webhook(
      db,
      'customer.subscription.updated',
      abbonamento('sub_nuovo', 'plan', 'base', 'incomplete_expired')
    );
    expect(db.azienda()).toEqual(aziendaFree());
  });
});

describe('disdetta a fine periodo e riattivazione', () => {
  const tony = (status, extra) => abbonamento('sub_tony', 'module', 'tony', status, extra);
  const disdetto = { cancel_at_period_end: true };

  it('disdice e ci ripensa prima della scadenza: come oggi', async () => {
    const { modifiche } = preparaStripe([tony('active')]);
    const db = creaDb(aziendaConTony());

    const res = await handleCancelStripeAddon(db, CHIAVE, richiesta({ addonId: 'tony' }));
    expect(res).toMatchObject({ ok: true, deactivatesAt: SCADENZA });
    await webhook(db, 'customer.subscription.updated', tony('active', disdetto));
    expect(db.azienda().modules).toEqual([]);
    expect(db.azienda().stripeAddons.tony).toMatchObject({
      pendingDeactivation: true,
      deactivatesAt: SCADENZA,
      subscriptionId: 'sub_tony',
    });

    await handleReactivateStripeAddon(db, CHIAVE, richiesta({ addonId: 'tony' }));
    await webhook(db, 'customer.subscription.updated', tony('active'));
    expect(db.azienda().modules).toEqual(['tony']);
    expect(db.azienda().stripeAddons.tony).toMatchObject({
      pendingDeactivation: false,
      subscriptionId: 'sub_tony',
    });
    expect(modifiche.map((m) => m.params.cancel_at_period_end)).toEqual([true, false]);
  });

  it('disdetta arrivata a scadenza: il modulo viene tolto come oggi', async () => {
    preparaStripe([]);
    const db = creaDb(aziendaConTony());
    await webhook(db, 'customer.subscription.updated', tony('active', disdetto));
    await webhook(db, 'customer.subscription.deleted', tony('canceled', disdetto));
    expect(db.azienda().modules).toEqual([]);
    expect(db.azienda().stripeAddons.tony).toBeUndefined();
  });

  it('riattiva un modulo con la rata non pagata: messaggio, niente accesso e Stripe invariato', async () => {
    const { modifiche } = preparaStripe([tony('past_due', disdetto)]);
    const db = creaDb(
      aziendaConTony({
        modules: [],
        stripeAddons: {
          tony: {
            type: 'module',
            subscriptionId: 'sub_tony',
            periodEnd: SCADENZA,
            deactivatesAt: SCADENZA,
            pendingDeactivation: true,
          },
        },
      })
    );
    await expect(
      handleReactivateStripeAddon(db, CHIAVE, richiesta({ addonId: 'tony' }))
    ).rejects.toMatchObject({ code: 'failed-precondition', message: MESSAGGIO_IN_ATTESA });
    expect(db.azienda().modules).toEqual([]);
    expect(modifiche).toEqual([]);
  });
});
