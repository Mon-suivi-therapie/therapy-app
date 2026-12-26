// ===== Fiche médecins, Historique & corrections, TSA/TDAH/SPT (à venir) =====
function lignesFiche(vals) {
  const une = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean).join(" / ");
  const t = today(), fiche = [], infos = [];
  const dxs = dxSaved(); if (dxs.length) infos.push("Pathologies suivies : " + dxs.join(", "));
  if (vals.diag.trim()) infos.push("Diagnostics et antécédents : " + une(vals.diag));
  if (vals.allerg.trim()) infos.push("Allergies / intolérances : " + une(vals.allerg));
  if (vals.besoins.trim()) infos.push("Mes besoins pour la consultation : " + une(vals.besoins));
  if (vals.contact.trim()) infos.push("Personne de confiance : " + une(vals.contact));
  if (infos.length) fiche.push(["👤 À savoir en premier", infos]);

  fiche.push(["💊 Traitements", Object.entries(S.meds).map(([n, i]) => `${n} : ${requis(i).join("/")}${i.heure_precise ? " (à " + i.heure_precise + ")" : ""}, ${doseActuelle(i)} cp`).concat([]).filter(Boolean)]);
  if (!fiche[fiche.length - 1][1].length) fiche[fiche.length - 1][1] = ["Aucun traitement enregistré"];
  const pf = paliersFiche(); if (pf.length) fiche.push(["🪜 Paliers de dose et symptômes", pf]);

  const lg = [], g = rows("suivi_glycemie").filter((r) => r.Date >= addDays(t, -14));
  const j = g.map((r) => gv(r["Glycémie à jeun"])).filter((x) => x !== null), p = g.map((r) => gv(r["Glycémie Post-Prandiale"])).filter((x) => x !== null), mg = [];
  if (j.length) mg.push(`à jeun ${r1(avg(j), 2)} (${j.length} mesures)`);
  if (p.length) mg.push(`après repas ${r1(avg(p), 2)} (${p.length} mesures)`);
  if (mg.length) lg.push("Glycémie moyenne sur 14 jours : " + mg.join(", ") + " g/L");
  const b = rows("resultats_bilans");
  if (b.length) {
    const der = [...new Set(b.map((r) => String(r.Examen)))].map((ex) => { const l = b.filter((r) => String(r.Examen) === ex).sort((x, y) => x.Date.localeCompare(y.Date)).pop(); return [l.Date, `${ex} ${l.Valeur ?? ""}${l["Unité"] ? " " + l["Unité"] : ""}`]; }).sort().reverse().slice(0, 8);
    lg.push("Dernières prises de sang : " + der.map((x) => `${x[1]} (${fr2(x[0])})`).join(" ; "));
  }
  fiche.push(["🩸 Glycémie et bilans", lg.length ? lg : ["Pas de donnée récente"]]);

  const lp = [], pp = rows("suivi_poids").map((r) => ({ d: r.Date, k: num(r["Poids (kg)"]) })).filter((r) => r.k !== null).sort((a, c) => a.d.localeCompare(c.d));
  if (pp.length) {
    const act = pp[pp.length - 1], rec = pp.filter((r) => r.d >= addDays(t, -28)).map((r) => r.k);
    let s = `Poids : ${r1(act.k)} kg (pesée du ${fr2(act.d)})`;
    if (rec.length >= 2) s += `, moyenne 4 semaines ${r1(avg(rec))} kg`;
    const anc = pp.filter((r) => r.d <= addDays(t, -28));
    if (anc.length) { const v = act.k - anc[anc.length - 1].k; s += `, variation 4 semaines ${v >= 0 ? "+" : ""}${r1(v)} kg`; }
    lp.push(s);
  }
  fiche.push(["⚖️ Poids", lp.length ? lp : ["Pas de pesée enregistrée"]]);

  const lc = [], rg = regles();
  if (rg.length) { let s = "Dernières règles : " + fr(rg[rg.length - 1]); const cm = cycleMoyen(); if (cm.n) s += `, cycle moyen ${cm.val} jours`; lc.push(s); }
  fiche.push(["🌸 Cycle", lc.length ? lc : ["Pas de donnée de cycle"]]);

  const ld = [], d = rows("suivi_douleur_fatigue").filter((r) => r.Date >= addDays(t, -14)), md = [];
  [["douleur", "Douleur (0-10)"], ["fatigue", "Fatigue (0-10)"], ["sommeil h", "Sommeil (h)"]].forEach(([l, c]) => { const v = d.map((r) => num(r[c])).filter((x) => x !== null); if (v.length) md.push(`${l} ${r1(avg(v))}`); });
  if (md.length) ld.push("Moyenne 14 jours : " + md.join(", "));
  fiche.push(["🧘 Douleur, fatigue, sommeil", ld.length ? ld : ["Pas de donnée récente"]]);

  [["TSA", "🧩 TSA", 6], ["TDAH", "⚡ TDAH", 9], ["SPT", "🌿 SPT", 10]].forEach(([, titre, id]) => {
    const pl = cfg(id), ln = [];
    [["Déclencheurs", "declencheurs"], ["Ce qui m'aide", "aide"], ["Pour les soignants", "soignants"]].forEach(([l, k]) => { if (String(pl[k] || "").trim()) ln.push(l + " : " + une(pl[k])); });
    if (ln.length) fiche.push([titre, ln]);
  });

  const tt = tnTous();
  if (tt.length) {
    const last = tt[tt.length - 1], r14 = tt.filter((r) => r.date >= addDays(t, -14)), ln = [`Dernière tension : ${last.s / 10}/${last.d / 10} (${fr(last.date)}${last.heure ? " à " + last.heure : ""}${last.moment ? ", " + last.moment.toLowerCase() : ""})`];
    if (r14.length) ln.push(`Sur 14 jours : ${r14.length} mesure(s), moyenne ${r1(avg(r14.map((r) => r.s)) / 10)}/${r1(avg(r14.map((r) => r.d)) / 10)}, maximum ${Math.max(...r14.map((r) => r.s)) / 10}/${Math.max(...r14.map((r) => r.d)) / 10}${r14.filter((r) => r.s >= 140 || r.d >= 90).length ? `, dont ${r14.filter((r) => r.s >= 140 || r.d >= 90).length} à 14/9 ou plus` : ""}`);
    fiche.push(["🩺 Tension", ln]);
  }

  const sy = syFicheLignes(); if (sy.length) fiche.push(["🤧 Symptômes (30 derniers jours)", sy]);
  const apn = ppcFicheLignes(); if (apn.length) fiche.push(["😴 Appareil pour l'apnée du sommeil", apn]);
  const ep = epFicheLignes(); if (ep.length) fiche.push(["🩹 Crises et épisodes (30 derniers jours)", ep]);

  const lr = rows("rdv_medicaux").filter((r) => r.Date >= t && rdvOuvert(r)).sort((a, c) => a.Date.localeCompare(c.Date)).slice(0, 5).map((r) => `${fr2(r.Date)} : ${r["Médecin / Spécialité"] || ""}`);
  const ap = rows("rdv_a_prendre").filter((r) => r.Statut !== "Fait").map((r) => r["Spécialité"]);
  if (ap.length) lr.push("À prendre : " + ap.slice(0, 6).join(", "));
  fiche.push(["📅 Rendez-vous", lr.length ? lr : ["Aucun rendez-vous à venir"]]);

  const ex = rows("examens_pma").sort((a, c) => c.Date.localeCompare(a.Date)).slice(0, 4).map((r) => `${r.Date} : ${r.Examen} (${r.Statut || ""})`);
  if (ex.length) fiche.push(["🧬 Examens PMA (4 derniers)", ex]);

  const rx = exFicheLignes(); if (rx.length) fiche.push(["🧬 Résultats d'examens PMA (derniers)", rx]);
  const q = qrEnAttente().map((r) => (r.Pour ? "[" + r.Pour + "] " : "") + r.Question);
  fiche.push(["❓ Questions à poser", q.length ? q : ["Aucune question en attente"]]);
  return fiche;
}

function renderFiche() {
  const c = cfg(4);
  const v = { diag: c.diagnostics || "", allerg: c.allergies || "", besoins: c.besoins || "", contact: c.contact || "" };
  const fiche = lignesFiche(v);
  S.ficheTxt = "FICHE POUR MES MÉDECINS - éditée le " + fr(today()) + "\n" + fiche.map(([t, l]) => "\n" + t + "\n" + l.map((x) => "• " + x).join("\n")).join("\n");
  return `<div id="ficheWrap"><div class="onlyprint"><h2>Fiche pour mes médecins</h2><p>Éditée le ${fr(today())}</p></div><h2 class="noprint">📄 Fiche pour mes médecins</h2><p class="muted noprint">Un résumé à montrer ou à imprimer avant un rendez-vous. Remplis une fois les 4 champs, le reste se met à jour tout seul.</p>
  <div class="noprint">${fold("✏️ Mes informations (à remplir une fois)", `${area("fDiag", "🩺 Mes diagnostics et antécédents", v.diag, "Écris ici ce que tu veux que tes médecins voient en premier.")}
  ${field("fAllerg", "⚠️ Allergies / intolérances", "text", v.allerg)}
  ${area("fBesoins", "🗣️ Mes besoins pour les consultations", v.besoins, "Ex : m'expliquer chaque geste avant l'examen, me laisser des pauses, me donner les consignes par écrit.")}
  ${field("fContact", "👤 Personne de confiance / accompagnant", "text", v.contact)}
  ${btn("💾 Enregistrer ces informations", "savefiche")}`, !(v.diag || v.allerg || v.besoins || v.contact))}</div>
  ${fold("📋 Mon résumé", `<div id="ficheOut">${fiche.map(([t, l]) => fold(esc(t), l.map((x) => "<div>• " + esc(x) + "</div>").join(""), true)).join("")}</div>
  <p>${btn("🖨️ Imprimer / enregistrer en PDF", "print")}${btn("📋 Copier le texte", "copyfiche", "sec")}${btn("📂 Tout déplier", "fold", "sec", 'data-o="1"')}${btn("📁 Tout replier", "fold", "sec", 'data-o="0"')}</p><p class="muted">Édition du ${fr(today())}.</p>`, true)}</div>`;
}

const HIST_SECTIONS = [
  ["historique_prises", "Mon journal de bord des prises du jour", {}],
  ["cycle_temperature", "Mon historique des températures", {}],
  ["suivi_glycemie", "Mon historique de glycémie", {}],
  ["suivi_poids", "Mon historique de poids", {}],
  ["rdv_medicaux", "Mes rendez-vous (compte-rendu inclus)", { choix: { Statut: RDV_STATUTS } }],
  ["tests_ovulation", "Mes tests d'ovulation", { hide: ["Photo"] }],
  ["suivi_douleur_fatigue", "Mes douleur / fatigue / sommeil", {}],
  ["suivi_neuro", "Mes check-ins TDAH · TSA · SPT", {}],
  ["resultats_bilans", "Mes résultats de prises de sang", {}],
  ["suivi_pma", "Mon protocole PMA", {}],
  ["questions_medecin", "Mes questions pour le médecin (réponses incluses)", { choix: { "Posée": ["Non", "Oui"] } }],
  ["examens_pma", "Mes examens PMA", { choix: { Statut: ["À prendre", "Rendez-vous pris", "Fait", "Résultat reçu"] } }],
];
const tSansHeure = () => rows("cycle_temperature").filter((r) => num(r["Température"]) !== null && !/🕗 \d/.test(r.Note || ""));
function renderHisto() {
  const sh = tSansHeure().length;
  return `<h2>📜 Historique Général Cloud</h2><p class="muted">Clique sur un titre pour déplier ou replier chaque historique.</p>`
    + (sh ? box("info", `🕗 ${sh} jour(s) de température n'ont pas d'heure de prise. L'appli les compte déjà à ton heure habituelle (8:30). Tu peux aussi l'écrire dans leur note :<br>${btn(`🕗 Mettre 8:30 sur ces ${sh} jours`, "heure830")}`) : "")
    + HIST_SECTIONS.map(([t, titre, opt]) => {
    const d = rows(t);
    if (!d.length && !["historique_prises", "cycle_temperature"].includes(t)) return "";
    return fold(`${esc(titre)} (${d.length})`, d.length ? editable(t, d, opt) : `<p class="muted">Aucune donnée enregistrée pour le moment.</p>`);
  }).join("") + histoAutres();
}
// les autres suivis (enregistrés dans la config) : affichés ici en lecture, du plus récent au plus ancien
function histoAutres() {
  const lst = (a) => (Array.isArray(a) ? a.filter(Boolean).join(", ") : a ?? "");
  const nb = (v) => (v === null || v === undefined || v === "" ? "" : String(v).replace(".", ","));
  const parJour = (o, f) => Object.keys(o || {}).sort().reverse().map((d) => ({ Date: fr(d), ...f(o[d], d) }));
  const S_ = [
    ["😴 Mon appareil pour l'apnée (nuits)", ["Date", "Appareil", "Heures", "Fuites (L/min)", "Événements / heure"],
      parJour(cfg(26).nuits, (v) => ({ Appareil: v.use || "", Heures: num(v.h) === null ? "" : fmtH(v.h), "Fuites (L/min)": nb(v.fuites), "Événements / heure": nb(v.iah) }))],
    ["💭 Mon humeur", ["Date", "Humeur", "Note"],
      parJour(cfg(14).jours, (v) => { const x = HUMEURS.find((y) => y[0] === Math.round(v.h)); return { Humeur: x ? x[1] + " " + x[2] : "", Note: v.note || "" }; })],
    ["🤧 Mes symptômes du jour", ["Date", "Intensité", "Symptômes"],
      parJour(cfg(27).jours, (v) => ({ "Intensité": v.force || "", "Symptômes": lst([...(v.s || []), v.autre]) }))],
    ["📖 Mes crises notées", ["Date", "Heure", "Type", "Intensité", "Durée", "Ce que j'ai ressenti", "Note"],
      (cfg(25).ep || []).slice().sort((a, b) => (b.date + (b.heure || "")).localeCompare(a.date + (a.heure || ""))).map((x) => ({ Date: fr(x.date), Heure: x.heure || "", Type: x.type || "", "Intensité": x.i || "", "Durée": x.duree || "", "Ce que j'ai ressenti": lst([...(x.s || []), ...(x.d || []), ...(x.a || [])]), Note: lst([x.act, x.cote, x.ppc, x.note]) }))],
    ["🚶 Mon quotidien (pas, activité, repas)", ["Date", "Pas", "Activité", "Minutes", "Eau (verres)", "Repas"],
      parJour(cfg(18).jours, (v) => ({ Pas: num(v.pas) === null ? "" : Math.round(num(v.pas)).toLocaleString("fr-FR"), "Activité": v.act || "", Minutes: nb(v.min), "Eau (verres)": nb(v.eau), Repas: lst(v.repas) }))],
    ["🌸 Mes points SOPK", ["Date", "Acné", "Pilosité", "Cheveux", "Tour de taille", "Symptômes", "Note"],
      parJour(cfg(19).jours, (v) => ({ "Acné": nb(v.acne), "Pilosité": nb(v.poils), Cheveux: nb(v.cheveux), "Tour de taille": nb(v.taille), "Symptômes": lst(v.sym), Note: v.note || "" }))],
    ["🩺 Ma tension", ["Date", "Heure", "Tension", "Pouls", "Position", "Symptômes", "Note"],
      (cfg(15).releves || []).slice().sort((a, b) => (b.date + (b.heure || "")).localeCompare(a.date + (a.heure || ""))).map((r) => ({ Date: fr(r.date), Heure: r.heure || "", Tension: `${r.s / 10}/${r.d / 10}`, Pouls: nb(r.pouls), Position: r.pos || "", "Symptômes": lst(r.sym), Note: r.note || "" }))],
    ["🤰 Mon journal de grossesse", ["Date", "Symptômes", "Gêne", "Tension", "Mouvements", "Poids", "Note"],
      parJour(cfg(11).jours, (v) => ({ "Symptômes": lst(v.sym), "Gêne": nb(v.gene), Tension: v.tension || "", Mouvements: v.mvts || "", Poids: nb(v.poids), Note: v.note || "" }))],
    ["⏱️ Mes séances de contractions", ["Date", "Heure", "Résumé"], (cfg(12).seances || []).map((x) => ({ Date: x.date, Heure: x.heure, "Résumé": x.resume }))],
    ["👶 Mes séances de mouvements du bébé", ["Date", "Heure", "Résumé"], (cfg(13).seances || []).map((x) => ({ Date: x.date, Heure: x.heure, "Résumé": x.resume }))],
    ["🍼 Mes tétées", ["Date", "Heure", "Côté"], (cfg(17).tetees || []).slice().sort((a, b) => b.t - a.t).map((x) => { const d = new Date(x.t); return { Date: d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }), Heure: d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }), "Côté": x.c }; })],
    ["🌷 Mon journal post-partum", ["Date", "Ressenti", "Note"], parJour(cfg(17).jours, (v) => ({ Ressenti: lst(v.sym), Note: v.note || "" }))],
    ["📝 Mon journal libre", ["Date", "Heure", "Thème", "Texte"], (cfg(22).notes || []).slice().sort((a, b) => (String(b.date || "") + (b.heure || "")).localeCompare(String(a.date || "") + (a.heure || ""))).map((x) => ({ Date: x.date ? fr(x.date) : "", Heure: x.heure || "", "Thème": x.tag || "", Texte: x.t || "" }))],
  ].filter(([, , L]) => L.length);
  if (!S_.length) return "";
  return `<h3>📒 Mes autres suivis</h3><p class="muted">Ici pour tout retrouver au même endroit. Pour modifier ou supprimer, va dans la page de ce suivi.</p>` + S_.map(([t, cols, L]) => fold(`${t} (${L.length})`, table(cols, L))).join("");
}

function renderBientot(titre) {
  return `<h2>${titre}</h2>${box("info", "Cette section (check-in du jour, plan personnel, outils « là, maintenant ») arrive dans une prochaine version du site. Tes check-ins déjà enregistrés restent visibles et modifiables dans l'onglet « Historique &amp; Corrections ».")}`;
}

const ACT_MISC = {
  // écrit l'heure habituelle (8:30) au début de la note de chaque jour de température qui n'a pas d'heure
  async heure830(el) {
    const L = tSansHeure(); if (!L.length) return;
    let ok = 0;
    for (let i = 0; i < L.length; i += 20) {
      const res = await Promise.all(L.slice(i, i + 20).map((r) => upd("cycle_temperature", r.id, { Note: [HEURE_PREF + HEURE_T, r.Note].filter(Boolean).join(" · ") })));
      ok += res.filter(Boolean).length;
      el.textContent = `⏳ ${ok} / ${L.length}…`;
    }
    await loadTables(["cycle_temperature"]);
    toast(`🕗 8:30 ajouté sur ${ok} jour(s)`); render();
  },
  async savefiche() {
    const v = { diagnostics: val("fDiag"), allergies: val("fAllerg"), besoins: val("fBesoins"), contact: val("fContact") };
    if (await saveCfg(4, v)) { toast("🎉 Informations enregistrées !"); render(); }
  },
  print() {
    document.querySelectorAll("#ficheOut details").forEach((d) => (d.open = true));
    document.body.classList.add("pfiche");
    const fin = () => { document.body.classList.remove("pfiche"); removeEventListener("afterprint", fin); };
    addEventListener("afterprint", fin);
    window.print();
  },
  copyfiche() { navigator.clipboard.writeText(S.ficheTxt || "").then(() => toast("Texte copié")); },
  fold(el) { document.querySelectorAll("#ficheOut details").forEach((d) => (d.open = el.dataset.o === "1")); },
  async rowsave(el) {
    const tr = el.closest("tr"), t = tr.closest("table").dataset.t, id = +tr.dataset.id, orig = rows(t).find((r) => r.id === id) || {}, ch = {};
    tr.querySelectorAll("[data-k]").forEach((i) => {
      const k = i.dataset.k, o = orig[k] ?? "";
      if (String(o) === i.value) return;
      ch[k] = i.value === "" ? null : (typeof o === "number" ? num(i.value) : i.value);
    });
    if (!Object.keys(ch).length) return toast("Aucune modification détectée.");
    if (await upd(t, id, ch)) { await loadTables([t]); toast("🎉 Ligne modifiée !"); render(); }
  },
  async rowdel(el) {
    const tr = el.closest("tr"), t = tr.closest("table").dataset.t;
    if (confirm("Supprimer cette ligne ? C'est définitif.") && await del(t, [+tr.dataset.id])) { toast("Ligne supprimée"); render(); }
  },
};
