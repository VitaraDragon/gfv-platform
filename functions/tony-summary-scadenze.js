/**
 * Riepilogo scadenze per Tony: affitti, revisioni, assicurazioni e manutenzioni.
 * Manutenzioni allineate a dashboard-deadlines.js (data entro 30 giorni / scadute;
 * ore superate o ≤ 50 rimanenti).
 */

const { fraseConteggio } = require("./plurale-it");

function formatDataItaliana(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== "string") return "";
  const m = isoDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDateStr);
  const months = [
    "gennaio",
    "febbraio",
    "marzo",
    "aprile",
    "maggio",
    "giugno",
    "luglio",
    "agosto",
    "settembre",
    "ottobre",
    "novembre",
    "dicembre",
  ];
  const day = parseInt(m[3], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const year = m[1];
  if (!Number.isFinite(day) || monthIdx < 0 || monthIdx > 11) return isoDateStr;
  return `${day} ${months[monthIdx]} ${year}`;
}

function toDateSafe(val) {
  if (!val) return null;
  if (typeof val.toDate === "function") {
    const d = val.toDate();
    return d instanceof Date && !isNaN(d.getTime()) ? d : null;
  }
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

function formatScadenza(val) {
  const d = toDateSafe(val);
  if (!d) {
    if (!val) return "";
    return String(val).slice(0, 10);
  }
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

function formatScadenzaItaliana(val) {
  const iso = formatScadenza(val);
  return iso ? formatDataItaliana(iso) : "";
}

function giorniDaOggi(val, oggi) {
  const d = toDateSafe(val);
  if (!d) return null;
  d.setHours(0, 0, 0, 0);
  return Math.ceil((d - oggi) / (24 * 60 * 60 * 1000));
}

function numeroFinito(val) {
  if (val == null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function manutenzioneDataInFinestra(val, oggi) {
  const giorni = giorniDaOggi(val, oggi);
  if (giorni == null) return false;
  return giorni <= 30;
}

function manutenzioneOreInFinestra(oreAttuali, oreSoglia) {
  const soglia = numeroFinito(oreSoglia);
  if (soglia == null) return false;
  const ore = numeroFinito(oreAttuali);
  const attuali = ore == null ? 0 : ore;
  const rimanenti = soglia - attuali;
  return rimanenti <= 50;
}

function buildSummaryScadenze(terreni, macchine) {
  const parts = [];
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);

  const affittiInScadenza = (terreni || []).filter((t) => {
    if ((t.tipoPossesso || "").toLowerCase() !== "affitto") return false;
    const scad = t.dataScadenzaAffitto;
    if (!scad) return false;
    const giorni = giorniDaOggi(scad, oggi);
    return giorni != null && giorni >= 0 && giorni <= 90;
  });
  if (affittiInScadenza.length > 0) {
    const elenco = affittiInScadenza
      .map((t) => {
        const label = formatScadenzaItaliana(t.dataScadenzaAffitto);
        return label ? `${t.nome || t.id} scadenza ${label}` : `${t.nome || t.id}`;
      })
      .join(", ");
    parts.push(`${fraseConteggio(affittiInScadenza.length, "affitto in scadenza", "affitti in scadenza")} (${elenco})`);
  }

  const mezziConScadenza = [];
  (macchine || []).forEach((m) => {
    const nome = m.nome || m.id || "?";
    const bits = [];
    const rev = m.prossimaRevisione ? formatScadenzaItaliana(m.prossimaRevisione) : "";
    const ass = m.prossimaAssicurazione ? formatScadenzaItaliana(m.prossimaAssicurazione) : "";
    if (rev) bits.push(`revisione ${rev}`);
    if (ass) bits.push(`assicurazione ${ass}`);
    if (m.prossimaManutenzione != null && manutenzioneDataInFinestra(m.prossimaManutenzione, oggi)) {
      const label = formatScadenzaItaliana(m.prossimaManutenzione);
      if (label) bits.push(`manutenzione ${label}`);
    }
    if (m.oreProssimaManutenzione != null && manutenzioneOreInFinestra(m.oreAttuali, m.oreProssimaManutenzione)) {
      const attuali = m.oreAttuali != null ? m.oreAttuali : "—";
      bits.push(`manutenzione ore soglia ${m.oreProssimaManutenzione} h, attuali ${attuali} h`);
    }
    if (bits.length) mezziConScadenza.push({ nome, bits });
  });

  if (mezziConScadenza.length > 0) {
    const dettagli = mezziConScadenza.slice(0, 12).map((m) => `${m.nome} (${m.bits.join(", ")})`);
    parts.push(
      `${fraseConteggio(mezziConScadenza.length, "mezzo con scadenze imminenti o da monitorare", "mezzi con scadenze imminenti o da monitorare")}: ${dettagli.join("; ")}` +
        (mezziConScadenza.length > 12 ? " (altri mezzi in contesto JSON.)" : "")
    );
  }

  return parts.length > 0 ? parts.join(". ") : "Nessuna scadenza imminente.";
}

module.exports = {
  buildSummaryScadenze,
  formatScadenzaItaliana,
  manutenzioneDataInFinestra,
  manutenzioneOreInFinestra,
};
