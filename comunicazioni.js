// ============================================================
// COMUNICAZIONI — voce di menu in Strumenti. Prefisso funzioni: cm*
// ============================================================
// Tracciamento delle comunicazioni ai volontari: per ogni volontario spunte Mail, Posta
// (ordinaria), Letta (con data), Risposta (con data e testo) e note.
// Tabelle comunicazioni e comunicazione_destinatari (supabase/comunicazioni.sql), permesso
// 'comunicazioni'. La riga del volontario nasce alla prima spunta (upsert); niente cancellazioni.
// ============================================================

let cmLista = [];          // comunicazioni
let cmConteggi = {};       // id comunicazione -> { mail, posta, letta, risposta }
let cmVolontari = [];      // volontari non dimessi + quelli già presenti nelle righe
let cmRighe = {};          // volontario_id -> riga destinatario della comunicazione aperta
let cmAperta = null;       // comunicazione aperta
let cmFiltro = 'tutti';
let cmMostraArchiviate = false;

function cmEl(id) { return document.getElementById(id); }
function cmOggi() { return new Date().toISOString().slice(0, 10); }
function cmData(d) { return d ? d.split('-').reverse().join('/') : ''; }
function cmNome(v) { return (v.cognome || '') + ' ' + (v.nome || ''); }

// -- ELENCO --
async function caricaComunicazioni() {
  cmAperta = null;
  cmEl('cmDettaglio').hidden = true;
  cmEl('cmElenco').hidden = false;
  const box = cmEl('cmElencoBox');
  box.innerHTML = '<div class="loading-msg">Caricamento…</div>';
  try {
    const [r1, r2] = await Promise.all([
      sbFetch(SUPA_URL + '/rest/v1/comunicazioni?select=*&order=data.desc,id.desc', { headers: H }),
      sbFetch(SUPA_URL + '/rest/v1/comunicazione_destinatari?select=comunicazione_id,mail,posta,letta,risposta', { headers: H }),
    ]);
    sbOk(r1); sbOk(r2);
    cmLista = await r1.json();
    cmConteggi = {};
    (await r2.json()).forEach(r => {
      const c = cmConteggi[r.comunicazione_id] || (cmConteggi[r.comunicazione_id] = { mail: 0, posta: 0, letta: 0, risposta: 0 });
      ['mail', 'posta', 'letta', 'risposta'].forEach(k => { if (r[k]) c[k]++; });
    });
    cmRenderElenco();
  } catch(e) {
    box.innerHTML = '<div class="loading-msg">Non disponibile. Se è la prima apertura, va eseguito supabase/comunicazioni.sql.</div>';
  }
}

function cmRenderElenco() {
  const box = cmEl('cmElencoBox');
  const archiviate = cmLista.filter(c => c.archiviata).length;
  const lista = cmLista.filter(c => cmMostraArchiviate || !c.archiviata);
  let html = '';
  if (!lista.length) html = '<p class="note">Nessuna comunicazione. Usa "Nuova comunicazione".</p>';
  else html = '<div class="ev-scorri"><table class="ev-tab"><thead><tr><th class="sx">Data</th><th class="sx">Oggetto</th>'
    + '<th>Mail</th><th>Posta</th><th>Lette</th><th>Risposte</th></tr></thead><tbody>'
    + lista.map(c => {
      const n = cmConteggi[c.id] || { mail: 0, posta: 0, letta: 0, risposta: 0 };
      return '<tr class="cm-click" onclick="cmApri(' + c.id + ')"><td class="sx">' + cmData(c.data) + '</td>'
        + '<td class="sx"><b>' + aggEsc(c.oggetto) + '</b>' + (c.archiviata ? ' <span class="sub inl">(archiviata)</span>' : '') + '</td>'
        + '<td>' + n.mail + '</td><td>' + n.posta + '</td><td>' + n.letta + '</td><td>' + n.risposta + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  if (archiviate) html += '<p class="note"><label class="chk"><input type="checkbox"' + (cmMostraArchiviate ? ' checked' : '')
    + ' onchange="cmMostraArchiviate=this.checked;cmRenderElenco()"> Mostra anche le archiviate (' + archiviate + ')</label></p>';
  box.innerHTML = html;
}

async function cmNuova() {
  const oggetto = (prompt('Oggetto della comunicazione:') || '').trim();
  if (!oggetto) return;
  try {
    const res = await sbFetch(SUPA_URL + '/rest/v1/comunicazioni', {
      method: 'POST', headers: Object.assign({}, HJ, { 'Prefer': 'return=representation' }),
      body: JSON.stringify({ oggetto: oggetto, data: cmOggi() }),
    });
    if (!res.ok) throw new Error('non salvata');
    const nuova = (await res.json())[0];
    await logAttivita('ha creato la comunicazione "' + oggetto + '"');
    await caricaComunicazioni();
    if (nuova) cmApri(nuova.id);
  } catch(e) { sbAvviso('Comunicazione non salvata.'); }
}

// -- DETTAGLIO --
async function cmApri(id) {
  cmAperta = cmLista.find(c => c.id === id);
  if (!cmAperta) return;
  cmEl('cmElenco').hidden = true;
  cmEl('cmDettaglio').hidden = false;
  cmEl('cm_oggetto').value = cmAperta.oggetto || '';
  cmEl('cm_data').value = cmAperta.data || '';
  cmEl('cm_descrizione').value = cmAperta.descrizione || '';
  cmEl('cmBtnArchivia').textContent = cmAperta.archiviata ? 'Riattiva' : 'Archivia';
  cmEl('cmCerca').value = '';
  const box = cmEl('cmTabella');
  box.innerHTML = '<div class="loading-msg">Caricamento…</div>';
  try {
    const [r1, r2] = await Promise.all([
      sbFetch(SUPA_URL + '/rest/v1/comunicazione_destinatari?comunicazione_id=eq.' + id + '&select=*', { headers: H }),
      sbFetch(SUPA_URL + '/rest/v1/volontari?select=id,cognome,nome,squadra,stato&order=cognome,nome', { headers: H }),
    ]);
    sbOk(r1); sbOk(r2);
    cmRighe = {};
    (await r1.json()).forEach(r => { cmRighe[r.volontario_id] = r; });
    cmVolontari = (await r2.json()).filter(v => v.stato !== 'DIMESSO' || cmRighe[v.id]);
    cmRenderTabella();
  } catch(e) { box.innerHTML = '<div class="loading-msg">Non disponibile.</div>'; }
}

async function cmSalvaTestata() {
  if (!cmAperta) return;
  const dati = {
    oggetto: cmEl('cm_oggetto').value.trim(), data: cmEl('cm_data').value || cmOggi(),
    descrizione: cmEl('cm_descrizione').value.trim() || null, aggiornato_il: new Date().toISOString(),
  };
  if (!dati.oggetto) { sbAvviso('L\'oggetto è obbligatorio.'); return; }
  await cmPatchComunicazione(dati, 'Dati salvati.');
}

async function cmArchivia() {
  if (!cmAperta) return;
  await cmPatchComunicazione({ archiviata: !cmAperta.archiviata, aggiornato_il: new Date().toISOString() });
  cmEl('cmBtnArchivia').textContent = cmAperta.archiviata ? 'Riattiva' : 'Archivia';
}

async function cmPatchComunicazione(dati, ok) {
  try {
    const res = await sbFetch(SUPA_URL + '/rest/v1/comunicazioni?id=eq.' + cmAperta.id, {
      method: 'PATCH', headers: Object.assign({}, HJ, { 'Prefer': 'return=minimal' }), body: JSON.stringify(dati),
    });
    if (!res.ok) throw new Error('non salvata');
    Object.assign(cmAperta, dati);
    if (ok) sbAvviso(ok);
  } catch(e) { sbAvviso('Modifica non salvata.'); }
}

function cmImpostaFiltro(f) {
  cmFiltro = f;
  cmRenderTabella();
}

function cmPassaFiltro(v) {
  const r = cmRighe[v.id] || {};
  const q = (cmEl('cmCerca').value || '').trim().toLowerCase();
  if (q && !(cmNome(v) + ' ' + (v.squadra || '')).toLowerCase().includes(q)) return false;
  if (cmFiltro === 'noinvio') return !r.mail && !r.posta;
  if (cmFiltro === 'nolettura') return (r.mail || r.posta) && !r.letta;
  if (cmFiltro === 'norisposta') return (r.mail || r.posta) && !r.risposta;
  if (cmFiltro === 'risposta') return !!r.risposta;
  return true;
}

function cmRenderTabella() {
  const tutte = Object.values(cmRighe);
  const n = k => tutte.filter(r => r[k]).length;
  const inviati = tutte.filter(r => r.mail || r.posta).length;
  cmEl('cmContatori').innerHTML = '<span><b>' + n('mail') + '</b> mail</span><span><b>' + n('posta') + '</b> posta</span>'
    + '<span><b>' + inviati + '</b> raggiunti</span><span><b>' + n('letta') + '</b> lette</span><span><b>' + n('risposta') + '</b> risposte</span>';
  document.querySelectorAll('#cmFiltri .chip').forEach(b => b.classList.toggle('active', b.dataset.f === cmFiltro));

  const lista = cmVolontari.filter(cmPassaFiltro);
  if (!lista.length) { cmEl('cmTabella').innerHTML = '<p class="note">Nessun volontario.</p>'; return; }
  const chk = (v, r, k) => '<input type="checkbox"' + (r[k] ? ' checked' : '') + ' onchange="cmSpunta(' + v.id + ',\'' + k + '\',this.checked)">';
  const data = (v, r, k) => r[k.replace('_il', '')] ? '<input type="date" class="cm-data" value="' + (r[k] || '') + '" onchange="cmSalvaCampo(' + v.id + ',\'' + k + '\',this.value||null)">' : '';
  cmEl('cmTabella').innerHTML = '<div class="ev-scorri"><table class="ev-tab cm-tab"><thead><tr><th class="sx">Volontario</th>'
    + '<th>Mail</th><th>Posta</th><th>Letta</th><th>Risposta</th><th class="sx">Testo risposta / note</th></tr></thead><tbody>'
    + lista.map(v => {
      const r = cmRighe[v.id] || {};
      return '<tr><td class="sx"><b>' + aggEsc(cmNome(v)) + '</b>' + (v.squadra ? '<span class="sub">' + aggEsc(v.squadra) + '</span>' : '')
        + (v.stato === 'DIMESSO' ? '<span class="sub">dimesso</span>' : '') + '</td>'
        + '<td>' + chk(v, r, 'mail') + '</td><td>' + chk(v, r, 'posta') + '</td>'
        + '<td>' + chk(v, r, 'letta') + data(v, r, 'letta_il') + '</td>'
        + '<td>' + chk(v, r, 'risposta') + data(v, r, 'risposta_il') + '</td>'
        + '<td class="sx"><textarea class="vol-form-inp cm-testo" rows="1" placeholder="Risposta o note…" onchange="cmSalvaTesto(' + v.id + ',this.value)">'
        + aggEsc([r.risposta_testo, r.note].filter(Boolean).join('\n')) + '</textarea></td></tr>';
    }).join('') + '</tbody></table></div>';
}

// Salva (crea o aggiorna) la riga del volontario per la comunicazione aperta
async function cmSalvaCampo(volId, campo, valore) {
  if (!cmAperta) return;
  const dati = { [campo]: valore };
  return cmUpsert(volId, dati);
}

async function cmSpunta(volId, campo, attivo) {
  const dati = { [campo]: attivo };
  if (campo === 'letta' || campo === 'risposta') dati[campo + '_il'] = attivo ? cmOggi() : null;
  await cmUpsert(volId, dati);
}

async function cmSalvaTesto(volId, testo) {
  await cmUpsert(volId, { risposta_testo: testo.trim() || null });
}

async function cmUpsert(volId, dati) {
  const riga = Object.assign({}, cmRighe[volId] || {}, dati, {
    comunicazione_id: cmAperta.id, volontario_id: volId, aggiornato_il: new Date().toISOString(),
  });
  delete riga.id;
  try {
    const res = await sbFetch(SUPA_URL + '/rest/v1/comunicazione_destinatari?on_conflict=comunicazione_id,volontario_id', {
      method: 'POST', headers: Object.assign({}, HJ, { 'Prefer': 'resolution=merge-duplicates,return=representation' }),
      body: JSON.stringify(riga),
    });
    if (!res.ok) throw new Error('non salvata');
    const salvata = (await res.json())[0];
    if (salvata) cmRighe[volId] = salvata;
  } catch(e) { sbAvviso('Modifica non salvata.'); }
  cmRenderTabella();
}

// Elenco stampabile / esportabile della comunicazione aperta (CSV per Excel)
function cmEsporta() {
  if (!cmAperta) return;
  const si = b => b ? 'SI' : '';
  const righe = [['Cognome', 'Nome', 'Squadra', 'Mail', 'Posta', 'Letta', 'Data lettura', 'Risposta', 'Data risposta', 'Testo risposta / note']];
  cmVolontari.forEach(v => {
    const r = cmRighe[v.id] || {};
    righe.push([v.cognome, v.nome, v.squadra, si(r.mail), si(r.posta), si(r.letta), cmData(r.letta_il), si(r.risposta), cmData(r.risposta_il), r.risposta_testo]);
  });
  const csv = '﻿' + righe.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'comunicazione-' + (cmAperta.data || '') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
