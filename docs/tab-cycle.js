// ===== Onglet 2 : Suivi féminin (cycle) + Onglet 3 : Rendez-vous =====
const RESULTATS_TEST = [
  "Négatif (pas de ligne test ou ligne très faible)",
  "Ligne test visible mais plus claire que le contrôle",
  "Presque positif (presque aussi foncée que le contrôle)",
  "🥚 Pic LH (positif) : ligne test aussi foncée ou plus foncée que le contrôle",
];

// Détection de l'ovulation sur le cycle EN COURS (depuis les dernières règles), méthode symptothermique :
// - ligne de base = la plus haute des 6 températures d'avant, en ignorant UNE valeur isolée (mauvaise nuit, heure différente…)
// - confirmée : 3 températures au-dessus de la ligne, la 3e au moins 0,2 °C plus haut (ou une 4e au-dessus) ;
//   une seule baisse sous la ligne est tolérée dans la série
// - probable : la montée a commencé (2 températures au-dessus) mais il faut encore 1 ou 2 matins
function ovulationEstimee() {
  const rg = regles().filter((d) => d <= today());
  const first = rows("cycle_temperature").map((r) => r.Date).sort()[0];
  return ovulationDuCycle(rg.length ? rg[rg.length - 1] : first || today(), null);
}
// même méthode pour n'importe quel cycle : de « debut » (règles) jusqu'à la veille de « fin » (règles suivantes, ou rien = en cours)
function ovulationDuCycle(debut, fin) {
  const all = rows("cycle_temperature").map((r) => ({ d: r.Date, t: num(r["Température"]) })).filter((r) => r.t !== null && r.t > 34 && r.t < 39).sort((a, b) => a.d.localeCompare(b.d));
  const c = all.filter((r) => r.d >= debut && (!fin || r.d < fin));
  const out = { n: c.length, debut, statut: null, hausse: null, ovul: null, ovulFin: null, base: null, hauts: 0 };
  if (c.length < 7) return out;
  // 1) règle classique (celle utilisée avant) : 3 matins de suite au-dessus du plus haut des 6 matins d'avant,
  //    le 3e au moins 0,2 °C au-dessus ; ovulation = la veille du 1er matin haut.
  //    On garde la 1re montée du cycle. Une montée plus tardive ne la remplace que si la température était
  //    redescendue entre les deux (fausse montée) : une 2e marche pendant la phase haute ne compte pas.
  const cands = [];
  let prevOk = false;
  for (let i = 6; i < all.length - 2; i++) {
    if (all[i].d < debut || (fin && all[i + 2].d >= fin)) { prevOk = false; continue; }
    const base = Math.max(...all.slice(i - 6, i).map((x) => x.t));
    const ok = all[i].t > base && all[i + 1].t > base && all[i + 2].t >= base + 0.2;
    if (ok && !prevOk) cands.push({ hausse: all[i].d, base });
    prevOk = ok;
  }
  // 2) méthode plus tolérante (une valeur isolée ignorée, une baisse tolérée) : voit les montées douces
  let prob = null;
  for (let i = 6; i < c.length; i++) {
    const prev = c.slice(i - 6, i).map((x) => x.t).sort((a, b) => b - a), base = prev[1];
    if (c[i].t <= base || c[i - 1].t > base) continue; // on cherche un matin qui passe au-dessus
    let hauts = 0, baisses = 0, ok = false;
    for (let j = i; j < c.length; j++) {
      if (c[j].t > base) { hauts++; if ((hauts >= 3 && c[j].t >= base + 0.2) || hauts >= 4) { ok = true; break; } }
      else if (++baisses > 1 || j === i) break;
    }
    if (ok) cands.push({ hausse: c[i].d, base });
    else if (hauts >= 2 && baisses === 0 && c.slice(i).every((x) => x.t > base)) prob = { hausse: c[i].d, base, hauts };
  }
  // 3) une vraie ovulation = la température RESTE haute ensuite, jusqu'aux règles suivantes :
  //    - au moins 70 % des matins après la montée au-dessus de la ligne (sinon c'était une fausse montée) ;
  //    - cycle terminé : 7 à 18 jours entre la montée et les règles suivantes (durée normale de la phase haute).
  //    On garde la 1re montée qui tient. Ovulation = la veille du 1er matin haut.
  const res = (m, statut) => ({ ...out, statut, hausse: m.hausse, base: m.base, hauts: m.hauts, ovul: addDays(m.hausse, -1), ovulFin: null });
  const tient = (m) => {
    const apres = c.filter((x) => x.d >= m.hausse);
    m.hauts = apres.filter((x) => x.t > m.base).length; m.frac = apres.length ? m.hauts / apres.length : 0;
    m.lut = fin ? diffDays(fin, m.hausse) : null;
    return m.frac >= 0.7 && (m.lut === null || (m.lut >= 7 && m.lut <= 18));
  };
  const bons = cands.sort((a, b) => a.hausse.localeCompare(b.hausse)).filter(tient);
  if (bons.length) return res(bons[0], "confirmée");
  if (!fin && prob) return res(prob, "probable");
  return out;
}
// ---------- jour du cycle en temps réel (bandeau en haut de chaque page) ----------
function cycleBadgeHtml() {
  if (!S.set || ![PARCOURS[0], PARCOURS[2]].includes(S.set.parcours)) return "";
  const t = today(), rg = regles().filter((d) => d <= t); if (!rg.length) return "";
  const debut = rg[rg.length - 1], j = diffDays(t, debut) + 1, cm = cycleMoyen().val;
  const finR = rows("cycle_temperature").filter((r) => r["Cycle Status"] === "❌ Fin des Règles" && r.Date >= debut).map((r) => r.Date).sort()[0];
  const o = ovulationEstimee();
  let phase;
  if (finR ? t <= finR : j <= 5) phase = "🩸 Règles";
  else if (o.statut === "confirmée") {
    const jh = diffDays(t, o.hausse) + 1, test = addDays(o.hausse, 16);
    phase = t >= test ? `🧪 Phase haute depuis ${jh} jours : règles en retard, fais un test de grossesse` : jh >= 11 ? `🌙 Après l'ovulation (phase haute, jour ${jh}) : règles attendues bientôt` : `🌙 Après l'ovulation (phase haute, jour ${jh})`;
  } else if (o.statut === "probable") phase = "🌡️ Montée de température en cours : ovulation peut-être passée";
  else if (j >= 10 && j <= Math.max(cm - 10, 16)) phase = "🥚 Période des tests d'ovulation";
  else if (j > cm + 7) phase = `⏳ Cycle plus long que d'habitude (moyenne ${cm} j), pas encore d'ovulation vue sur la courbe`;
  else phase = "🌱 Avant l'ovulation";
  return `<div class="cycbadge"><b>Jour ${j}</b> de ton cycle <span class="muted">(depuis le ${fr2(debut)})</span><br>${phase}</div>`;
}
function majCycleBadge() { const el = $("cycBadge"); if (!el) return; try { el.innerHTML = cycleBadgeHtml(); } catch (e) { el.innerHTML = ""; } }
// mise à jour automatique au changement de jour (minuit, heure de Paris) et au retour sur l'appli
S.badgeJour = today();
setInterval(() => { if (today() !== S.badgeJour) { S.badgeJour = today(); majCycleBadge(); } }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) majCycleBadge(); });
// ---------- jours sans température (réveil tardif, maladie…) : ligne enregistrée sans température, raison dans la note ----------
const PRISE_T = "Non, je l'ai prise";
const SANS_T = ["⏰ Réveil tardif", "😴 Mauvaise nuit (réveillée souvent)", "🤒 Malade / fièvre", "🙈 Oubli", "✏️ Autre raison"];
const SANS_PREF = "🚫 Pas de température : ";
// heure de prise et mauvaise nuit : écrites au début de la note (« 🕗 8:30 · 😴 Mauvaise nuit · … »)
const HEURE_T = "8:30", HEURE_PREF = "🕗 ", NUIT_TXT = "😴 Mauvaise nuit";
// sans heure notée = l'heure habituelle (8:30)
const tInfos = (note) => { const n = String(note || ""), m = n.match(/🕗 (\d{1,2}):(\d{2})/); return { heure: m ? +m[1] + ":" + m[2] : HEURE_T, min: m ? +m[1] * 60 + +m[2] : 510, notee: !!m, nuit: n.includes(NUIT_TXT) }; };
// ---------- phrase du jour sous la courbe : ce que dit la température de ce matin ----------
function courbeDuJour() {
  const t = today(), all = rows("cycle_temperature").map((r) => ({ d: r.Date, t: num(r["Température"]) })).filter((r) => r.t !== null && r.t > 34 && r.t < 39).sort((a, b) => a.d.localeCompare(b.d));
  if (!all.length) return "";
  const deg = (x) => String(x.toFixed(2)).replace(".", ",") + " °C";
  const auj = all.find((r) => r.d === t);
  if (!auj) {
    const der = all[all.length - 1], sans = rows("cycle_temperature").find((r) => r.Date === t && String(r.Note || "").startsWith(SANS_PREF));
    if (sans) return box("info", `<span style="font-size:1.15rem"><b>🚫 Pas de température aujourd'hui</b></span><br>${esc(String(sans.Note).slice(SANS_PREF.length))}. Pas grave : un jour sans mesure ne fausse pas la courbe, elle reprend demain matin. Dernière mesure : ${deg(der.t)} le ${fr(der.d)}.`);
    return box("info", `🌡️ <b>Pas encore de température ce matin.</b> Dernière mesure : ${deg(der.t)} le ${fr(der.d)}. Note-la dès que tu peux : c'est elle qui fait avancer la courbe.<br><span class="muted">Pas pu la prendre aujourd'hui ? Touche la raison :</span><br>${SANS_T.map((s, i) => btn(s, "sanst", "sec", `data-r="${i}"`)).join(" ")}`);
  }
  const avant = all.filter((r) => r.d < t), prev = avant[avant.length - 1];
  const dl = prev ? auj.t - prev.t : null;
  const ev = dl === null ? "" : Math.abs(dl) < 0.02 ? `stable par rapport au ${fr2(prev.d)}` : `${dl > 0 ? "+" : "−"}${String(Math.abs(dl).toFixed(2)).replace(".", ",")} °C par rapport au ${fr2(prev.d)}`;
  const o = ovulationEstimee(), rg = regles().filter((d) => d <= t), debut = rg.length ? rg[rg.length - 1] : null;
  const finR = debut ? rows("cycle_temperature").filter((r) => r["Cycle Status"] === "❌ Fin des Règles" && r.Date >= debut).map((r) => r.Date).sort()[0] : null;
  const jc = debut ? diffDays(t, debut) + 1 : null, cm = cycleMoyen().val;
  let titre, detail = "", typ = "info"; // titre = la phrase courte en gros, detail = l'explication
  // ce qu'on sait de la nuit : heure de prise, mauvaise nuit cochée, heures d'appareil d'apnée
  const inf = tInfos((rows("cycle_temperature").find((r) => r.Date === t && num(r["Température"]) !== null) || {}).Note);
  const ppcH = typeof ppcNuits === "function" ? num((ppcNuits()[t] || {}).h) : null;
  const heureOk = Math.abs(inf.min - 510) < 60, nuitOk = !inf.nuit && (ppcH === null || ppcH >= 6);
  const causes = heureOk && nuitOk
    ? `Ce n'est pas une erreur de mesure : prise à ${inf.heure} comme d'habitude, pas de mauvaise nuit notée${ppcH !== null ? ` et ${fmtH(ppcH)} de sommeil avec l'appareil` : ""}.`
    : `Ça peut venir de ${[!heureOk ? `l'heure de prise (${inf.heure} au lieu de 8:30)` : "", inf.nuit ? "la mauvaise nuit notée" : "", ppcH !== null && ppcH < 6 ? `la nuit courte (${fmtH(ppcH)} avec l'appareil)` : ""].filter(Boolean).join(" et de ")}.`;
  if (auj.t >= 37.5) { titre = "🤒 Très haut : peut-être de la fièvre"; detail = "Si tu es malade, cette mesure peut fausser la courbe. Note-le dans « Notes particulières »."; typ = "warn"; }
  else if (o.statut === "confirmée") {
    const jh = diffDays(t, o.hausse) + 1;
    // tendance : les 3 derniers matins baissent chacun, et ce matin est 0,2 °C sous le plus haut des 5 matins d'avant
    const der = avant.slice(-3).concat([auj]), pic5 = Math.max(...avant.slice(-5).map((r) => r.t));
    const baisse = der.length === 4 && der.every((r, i) => !i || r.t <= der[i - 1].t) && auj.t <= pic5 - 0.2 && diffDays(t, der[0].d) <= 6;
    const ligne = String(o.base.toFixed(2)).replace(".", ",") + " °C";
    const remonte = auj.t > o.base && prev && dl >= 0.1 && (prev.t <= o.base + 0.02 || dl >= 0.2) && diffDays(t, prev.d) <= 3;
    if (remonte && jh < 16) {
      // elle était tombée (sous ou sur la ligne) et elle est remontée ce matin
      const jo = diffDays(t, o.ovul), etaitBas = prev.t <= o.base + 0.02, hier = diffDays(t, prev.d) === 1;
      titre = etaitBas ? `📈 Elle est remontée : la baisse ${hier ? "d'hier" : "du " + fr2(prev.d)} n'était qu'un creux 🤞` : "📈 Elle remonte bien ce matin 🤞";
      detail = `${etaitBas ? `${hier ? "Hier" : "Le " + fr2(prev.d)} elle était tombée à ${deg(prev.t)}, ${prev.t < o.base ? "juste sous" : "au niveau de"} ta ligne (${ligne}). Ce matin elle repasse nettement au-dessus` : `Elle reprend ${deg(dl).replace(" °C", "")} °C d'un coup et reste au-dessus de ta ligne (${ligne})`}.<br>
      👉 <b>Ce que ça veut dire</b> : la phase haute <b>continue</b>. La progestérone (l'hormone qui fait monter la température après l'ovulation) est toujours là, donc les règles ne sont <b>pas</b> en train d'arriver.<br>
      • Une chute d'un seul matin puis une remontée, c'est fréquent, surtout ${jo >= 6 && jo <= 11 ? `vers 7 à 10 jours après l'ovulation (tu es à ${jo} jours)` : "en phase haute"}. On parle parfois de « creux d'implantation ». C'est un signe plutôt encourageant, mais ce n'est <b>pas une preuve</b> de grossesse : ça arrive aussi sans grossesse.<br>
      • Ce qui compte maintenant : qu'elle <b>reste au-dessus de ta ligne</b> les prochains matins. Si elle est encore haute après le ${fr2(addDays(o.hausse, 15))}, fais un test de grossesse.`;
      typ = "ok";
    } else if (auj.t > o.base && baisse && jh < 16) {
      if (jh >= 10) { titre = "📉 En train de redescendre : les règles arrivent peut-être bientôt"; detail = `Elle baisse depuis quelques jours, mais elle est encore au-dessus de ta ligne de base (${ligne}) : ce n'est pas fini, il reste une chance 🤞. Si elle passe sous la ligne, les règles arrivent en général dans 1 à 2 jours. Si elle reste haute après le ${fr2(addDays(o.hausse, 15))}, fais un test.`; typ = "warn"; }
      else { titre = "↘️ Ça redescend un peu, mais ça reste au-dessus de ta ligne"; detail = `Jour ${jh} de la phase haute. Des variations arrivent souvent ; tant qu'elle reste au-dessus de ${ligne}, la phase haute continue.`; }
    } else if (auj.t > o.base) {
      if (jh >= 16) { titre = "🧪 Toujours en haut depuis " + jh + " jours : fais un test de grossesse !"; detail = "Une phase haute de 16 jours ou plus sans règles est souvent un bon signe 🤞."; typ = "ok"; }
      else { titre = "📈 Toujours en haut : encore une chance d'être enceinte 🤞"; detail = `Jour ${jh} de la phase haute, après l'ovulation.${jh >= 11 ? " Si elle reste haute après le " + fr2(addDays(o.hausse, 15)) + ", fais un test." : ""}`; typ = "ok"; }
    } else if (jh >= 10) { titre = "📉 En baisse : les règles vont sûrement arriver"; detail = "Dans 1 à 2 jours en général. Ce sera le jour 1 d'un nouveau cycle : note-le avec « 🩸 Début des Règles »."; typ = "warn"; }
    else if ((dl !== null && dl <= -0.15) || auj.t <= o.base - 0.05) {
      // vraie baisse sous la ligne, mais tôt (moins de 10 jours après l'ovulation)
      const jo = diffDays(t, o.ovul);
      titre = `📉 Grosse baisse sous ta ligne, ${jo} jours seulement après l'ovulation`;
      detail = `${causes}<br>C'est tôt : d'habitude, la température reste haute 10 à 16 jours après l'ovulation. Deux explications possibles :<br>
      • <b>Phase haute courte</b> : les règles peuvent arriver dans 1 à 2 jours. C'est plus fréquent avec le SOPK (la progestérone, l'hormone qui fait monter la température, est parfois un peu basse). Si ça se répète d'un cycle à l'autre, parles-en à ton médecin ou à l'équipe PMA.<br>
      • <b>Baisse d'un seul jour</b> : vers 7 à 10 jours après l'ovulation, la température peut chuter un matin puis remonter dès le lendemain (on parle parfois de « creux d'implantation », mais ce n'est pas une preuve de grossesse).<br>
      👉 <b>Regarde demain matin</b> : si elle remonte au-dessus de ta ligne (${ligne}), la phase haute continue 🤞. Si elle reste en bas, les règles arrivent sûrement.`;
      typ = "warn";
    }
    else { titre = "↘️ Petite baisse, juste sous ta ligne"; detail = `${causes} Une petite baisse d'un jour arrive souvent. Regarde demain matin : si elle remonte au-dessus de ${ligne}, la phase haute continue.`; }
  } else if (o.statut === "probable") {
    if (auj.t > o.base) { titre = "📈 Ça monte : l'ovulation vient sûrement de passer"; detail = `Encore ${o.hauts >= 3 ? "1 matin" : "1 ou 2 matins"} en haut pour la confirmer.`; typ = "ok"; }
    else { titre = "↘️ Redescendue : la montée n'est pas encore sûre"; detail = "Continue chaque matin, à la même heure."; }
  } else if (debut && (finR ? t <= finR : jc <= 5)) { titre = "🩸 Règles : un nouveau cycle commence"; detail = "La température est souvent un peu irrégulière ces jours-là, c'est normal."; }
  else {
    const six = avant.filter((r) => !debut || r.d >= debut).slice(-6).map((r) => r.t).sort((a, b) => b - a);
    if (six.length >= 6 && auj.t > six[1]) { titre = "📈 Ça monte : l'ovulation vient peut-être d'avoir lieu"; detail = "Plus haute que tes 6 matins d'avant. Il faut 2 ou 3 matins en haut pour le confirmer."; typ = "ok"; }
    else if (jc && jc >= 10 && jc <= Math.max(cm - 10, 16)) { titre = "🥚 Encore en bas : l'ovulation peut arriver bientôt"; detail = "C'est la période des tests d'ovulation et des rapports 💞. Quand la température montera, l'ovulation sera passée."; typ = "ok"; }
    else if (jc && jc > cm + 7) { titre = "⏳ Toujours en bas : cycle plus long que d'habitude"; detail = "Avec un SOPK, l'ovulation peut arriver tard. Continue la courbe et les tests."; }
    else { titre = "🌱 En bas : avant l'ovulation"; detail = "La température reste dans tes valeurs habituelles."; }
  }
  let plus = "";
  if (inf.nuit) plus += `<br>😴 <b>Mauvaise nuit notée</b> : cette mesure peut être un peu faussée. Ne t'inquiète pas d'une valeur bizarre, regarde surtout les jours suivants.`;
  if (!heureOk) plus += `<br>⏰ <b>Prise à ${inf.heure}</b> au lieu de 8:30 : ${inf.min > 510 ? "plus tard, la température est souvent un peu plus haute" : "plus tôt, la température est souvent un peu plus basse"}.`;
  return box(typ, `<span style="font-size:1.15rem"><b>${titre}</b></span><br>🌡️ Ce matin : <b>${deg(auj.t)}</b> à ${inf.heure}${ev ? " (" + ev + ")" : ""}. ${detail}${plus}`);
}
// ---------- jour d'ovulation de chaque cycle + moyenne ----------
// corrections à la main (config n°28 : { ov: { "début du cycle": "date d'ovulation" } })
const ovCorr = () => cfg(28).ov || {};
function ovulationsCycles() {
  const rg = regles().filter((d) => d <= today()), corr = ovCorr();
  const pics = rows("tests_ovulation").filter((r) => String(r["Résultat"] || "").startsWith("🥚 Pic")).map((r) => r.Date)
    .concat(rows("cycle_temperature").filter((r) => r["Cycle Status"] === "🥚 Test d'Ovulation Positif").map((r) => r.Date)).sort();
  return rg.map((debut, i) => {
    const fin = rg[i + 1] || null, j = (d) => diffDays(d, debut) + 1;
    let o = ovulationDuCycle(debut, fin);
    const m = corr[debut];
    if (m) o = { ...o, statut: "confirmée", ovul: m, ovulFin: null, manuel: true };
    const pic = pics.find((d) => d >= debut && (!fin || d < fin));
    return { n: i + 1, debut, fin, duree: fin ? diffDays(fin, debut) : null, o, pic, jOv: o.statut ? j(o.ovul) : null, jOvFin: o.statut && o.ovulFin ? j(o.ovulFin) : null };
  });
}
function ovulationsBlock() {
  const L = ovulationsCycles(); if (!L.length) return "";
  const vus = L.filter((c) => c.o.statut === "confirmée"), moy = vus.length ? avg(vus.map((c) => c.jOv)) : null;
  const durees = L.filter((c) => c.duree && c.duree >= 15 && c.duree <= 90).map((c) => c.duree);
  const jTxt = (c) => "J" + c.jOv + (c.jOvFin ? "-" + c.jOvFin : "");
  const liste = L.map((c) => {
    const lib = `<b>Cycle ${c.n}</b> <span class="muted">(${fr2(c.debut)}${c.fin ? " → " + fr2(addDays(c.fin, -1)) + ", " + c.duree + " j" : ", en cours"})</span> : `;
    let v;
    if (c.o.manuel) v = `🥚 <b>${jTxt(c)}</b> (le ${fr2(c.o.ovul)}, ✏️ corrigé par toi)`;
    else if (c.o.statut === "confirmée") v = `🥚 <b>${jTxt(c)}</b> (vers le ${fr2(c.o.ovul)})`;
    else if (c.o.statut === "probable") v = `🌡️ ${jTxt(c)} peut-être (pas encore confirmée)`;
    else if (c.o.n < 7) v = `<span class="muted">pas assez de températures (${c.o.n})</span>`;
    else v = c.fin ? "❌ pas de montée vue sur la courbe (cycle peut-être sans ovulation)" : "⏳ pas encore de montée";
    return lib + v + (c.pic ? ` <span class="muted">· test positif le ${fr2(c.pic)}</span>` : "");
  }).join("<br>");
  let h = `<h4>📋 Jour d'ovulation de chaque cycle</h4><div class="box info">📊 <b>Moyenne : ovulation vers le J${moy !== null ? Math.round(moy) : "?"}</b>${vus.length ? ` <span class="muted">(sur ${vus.length} cycle(s) confirmé(s)${vus.length > 1 ? `, du J${Math.min(...vus.map((c) => c.jOv))} au J${Math.max(...vus.map((c) => c.jOv))}` : ""})</span>` : ' <span class="muted">(aucune ovulation confirmée pour l\'instant)</span>'}`;
  if (durees.length) h += `<br>🔁 Durée moyenne d'un cycle : <b>${Math.round(avg(durees))} jours</b> <span class="muted">(sur ${durees.length} cycle(s) terminé(s)${durees.length > 1 ? `, de ${Math.min(...durees)} à ${Math.max(...durees)} jours` : ""})</span>`;
  const ecart = vus.length > 1 ? Math.max(...vus.map((c) => c.jOv)) - Math.min(...vus.map((c) => c.jOv)) : 0;
  h += `<br>🌸 <b>Avec le SOPK, chaque cycle est différent</b> : la moyenne est un repère, pas une prévision.${ecart >= 4 ? ` Tes ovulations varient de ${ecart} jours d'un cycle à l'autre.` : ""} Pour savoir où tu en es <b>ce cycle-ci</b>, fie-toi à ta courbe de ce mois et à tes tests d'ovulation, pas à la moyenne.`;
  h += `</div>` + fold(`🥚 Voir chaque cycle (${L.length})`, liste, false) + `<p class="muted">J1 = premier jour des règles. Le jour d'ovulation est le dernier matin bas avant la montée de température. Pour qu'un cycle soit compté, note bien chaque « 🩸 Début des Règles ».</p>`;
  const opts = L.map((c) => `Cycle ${c.n} (début le ${fr2(c.debut)})`), corr = ovCorr();
  h += fold("✏️ Corriger le jour d'ovulation d'un cycle", `<p class="muted">Si tu sais quand tu as ovulé (test positif, échographie, ou courbe que tu lis autrement), écris la date : elle remplace le calcul de l'appli et compte dans la moyenne.</p>
  <div class="row">${sel("ovcCycle", "Quel cycle ?", opts, opts[0])}${dateField("ovcDate", "🥚 Date d'ovulation", L[0].o.ovul || L[0].debut, today())}</div>
  ${btn("💾 Enregistrer la correction", "ovcsave")}${Object.keys(corr).length ? btn("↩️ Remettre le calcul de l'appli pour ce cycle", "ovcdel", "sec") : ""}`, false);
  return h;
}
// ---------- saisie rapide des anciens jours (une ligne par jour) ----------
function impLire(txt) {
  const t = today(), ok = [], err = [], deja = new Set(rows("cycle_temperature").map((r) => r.Date)), vus = new Set();
  String(txt || "").split(/\r?\n/).forEach((ligne) => {
    const l = ligne.trim(); if (!l) return;
    let d = null, m;
    if ((m = l.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) d = parseFr(`${m[3]}/${m[2]}/${m[1]}`);
    else if ((m = l.match(/(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/))) {
      let y = m[3] ? +m[3] : +t.slice(0, 4); if (y < 100) y += 2000;
      d = parseFr(`${m[1]}/${m[2]}/${y}`);
      if (d && !m[3] && d > t) d = parseFr(`${m[1]}/${m[2]}/${y - 1}`); // sans année : l'année d'avant si la date est dans le futur
    }
    if (!d) return err.push(l + " (date pas comprise)");
    if (d > t) return err.push(l + " (date dans le futur)");
    const reste = m ? l.replace(m[0], " ") : l, tm = reste.match(/(3[4-9])[.,](\d{1,2})/), temp = tm ? parseFloat(tm[1] + "." + tm[2]) : null;
    const low = reste.toLowerCase();
    const statut = /fin/.test(low) ? "❌ Fin des Règles" : /r[eè]gle|🩸/.test(low) ? "🩸 Début des Règles" : /spot/.test(low) ? "💧 Spotting (Pertes)" : /test|pic|lh/.test(low) ? "🥚 Test d'Ovulation Positif" : "Aucun Status";
    if (temp === null && statut === "Aucun Status") return err.push(l + " (pas de température)");
    if (deja.has(d) || vus.has(d)) return err.push(`${fr2(d)} déjà enregistré, ignoré`);
    vus.add(d);
    ok.push({ Date: d, "Cycle Status": statut, "Température": temp, "Rapport Sexuel": /rapport|💞/.test(low) ? "Oui" : "Non", Note: "Ajouté en saisie rapide", "Mode Parcours": "Essai Bébé" });
  });
  ok.sort((a, b) => a.Date.localeCompare(b.Date));
  return { ok, err };
}
const ovulTxt = (o) => (o.ovulFin ? `entre le <b>${fr(o.ovul)}</b> et le <b>${fr(o.ovulFin)}</b>` : `vers le <b>${fr(o.ovul)}</b>`);

function renderCycleEssai() {
  const cyc = rows("cycle_temperature");
  let h = `<h2>🌸 Suivi de Cycle, Courbe &amp; Probabilité SOPK</h2>
  ${field("cDate", "🗓️ Date de l'événement", "date", today())}
  <div class="row">${sel("cStatus", "Statut du jour", ["Aucun Status", "🩸 Début des Règles", "❌ Fin des Règles", "💧 Spotting (Pertes)", "🥚 Test d'Ovulation Positif"])}
  ${field("cTemp", "Température basale (°C)", "number", "36.5", 'step="0.05" min="35" max="41"')}</div>
  <div class="row">${field("cHeure", "🕗 Heure de prise", "text", HEURE_T, 'placeholder="8:30" inputmode="numeric" autocomplete="off"')}<div class="fg"><label class="f">&nbsp;</label>${chk("cNuit", "😴 Mauvaise nuit (réveillée, peu dormi…)")}</div></div>
  ${sel("cSansT", "🚫 Pas de température ce jour-là ?", [PRISE_T, ...SANS_T])}
  ${chk("cRap", "💞 Rapport sexuel ce jour-là")}
  ${field("cNote", "Notes particulières")}
  ${btn("📊 Enregistrer cette journée", "savecycle")}
  ${fold("📥 Ajouter mes anciens cycles d'un coup", `<p class="muted">Colle ou écris une ligne par jour : <b>la date</b>, puis <b>la température</b>. Ajoute le mot <b>règles</b> le 1er jour des règles, <b>fin</b> le dernier jour, <b>rapport</b> si tu as eu un rapport. L'année est facultative.<br>Exemple :<br><code>21/09 36,10 règles</code><br><code>22/09 36,05</code><br><code>25/09 36,12 fin</code><br><code>17/10 36,40 rapport</code><br>Les jours déjà enregistrés ne sont pas ajoutés une 2e fois.</p>
  <div class="fg"><label class="f" for="impTxt">Mes anciens jours</label><textarea id="impTxt" rows="8" placeholder="21/09 36,10 règles&#10;22/09 36,05&#10;23/09 36,08"></textarea></div>
  ${btn("👀 Vérifier avant d'ajouter", "impvoir", "sec")}<div id="impOut"></div>`, false)}<hr>
  <h3>🥚 Mes tests d'ovulation</h3>`;

  const rg = regles();
  if (rg.length) {
    const cm = cycleMoyen(), der = rg[rg.length - 1];
    const deb = addDays(der, 9), fin = addDays(der, Math.max(cm.val - 10, 14)), jc = diffDays(today(), der) + 1;
    h += `<p><b>📅 Quand faire les tests ?</b><br>• Tu es au <b>jour ${jc}</b> de ton cycle (cycle moyen estimé : <b>${cm.val} jours</b>${cm.n ? "" : ", valeur par défaut faute d'historique"}).<br>• <b>Période conseillée :</b> du <b>${fr(deb)}</b> (jour 10) au <b>${fr(fin)}</b>, ou jusqu'au premier pic.</p>`;
    if (today() < deb) h += box("info", `⏳ Pas encore : commence dans ${diffDays(deb, today())} jour(s).`);
    else if (today() <= fin) h += box("ok", "✅ C'est la période des tests : fais-en un aujourd'hui (une fois par jour, toujours à la même heure).");
    else h += box("info", "La période conseillée est passée. Si tu n'as pas eu de pic, continue ta courbe de température et parles-en à ton médecin si tes cycles sont très longs.");
  } else h += box("info", "💡 Enregistre un jour avec le statut « 🩸 Début des Règles » pour que l'appli calcule tes dates de tests. En attendant : commence vers le jour 10 de ton cycle.");

  h += `<details><summary>ℹ️ Comment bien faire le test et reconnaître un pic</summary><ul>
  <li><b>Une fois par jour</b>, toujours à la même heure, plutôt <b>entre 10 h et 20 h</b>. Évite la première urine du matin.</li>
  <li><b>Bois peu pendant les 2 heures avant</b> le test.</li>
  <li>Lis le résultat <b>dans le délai du mode d'emploi</b> (souvent 5 minutes).</li>
  <li>Quand la ligne test se rapproche du contrôle, fais <b>2 tests par jour</b>.</li>
  <li><b>Pic (positif)</b> : ligne test aussi foncée ou plus foncée que le contrôle. Ovulation en général <b>12 à 36 h</b> après. Rapports le jour du pic et le lendemain.</li>
  <li><b>Avec un SOPK</b>, la LH est souvent élevée en permanence : lignes foncées possibles <b>sans ovulation</b>. La <b>courbe de température</b> confirme l'ovulation après coup.</li></ul></details>
  <div class="row">${field("tDate", "🗓️ Date du test", "date", today(), `max="${today()}"`)}${field("tHeure", "Heure du test", "text", "", 'placeholder="15:00"')}</div>
  <h4>📸 Photo du test (facultatif) : l'appli estime si c'est un pic</h4>
  <p class="muted">Recadre la photo sur la fenêtre de lecture, avec les deux lignes bien visibles, en pleine lumière, sans reflet ni ombre. Le résultat est une estimation : vérifie toujours à l'œil.</p>
  ${sel("tPos", "Sur ta photo, où est la ligne de contrôle (C) ?", ["En haut", "En bas", "À droite", "À gauche"], S.tPos || "En haut")}
  <div class="row"><div><label class="f" for="tFile">📁 Importer une photo</label><input id="tFile" type="file" accept="image/*"></div>
  <div><label class="f" for="tCam">📷 Prendre la photo avec l'appareil</label><input id="tCam" type="file" accept="image/*" capture="environment"></div></div>
  <div id="tPhotoOut"></div>
  ${sel("tRes", "Résultat du test (tu peux corriger l'estimation)", RESULTATS_TEST)}
  <div id="tAdvice"></div>
  ${field("tNote", "Note (facultatif)")}
  ${btn("🥚 Enregistrer ce test", "savetest")}`;

  const tests = rows("tests_ovulation");
  if (tests.length) {
    const sorted = [...tests].sort((a, b) => b.Date.localeCompare(a.Date)), avecPhoto = sorted.filter((r) => String(r.Photo || "").length > 10);
    h += `<h4>📋 Mes tests</h4>`;
    if (tests.filter((r) => num(r.Ratio) !== null).length >= 2) h += `<div class="chart" style="height:220px"><canvas id="chTests"></canvas></div><p class="muted">Zone rouge = ligne test aussi foncée que le contrôle (pic). Au-dessus ou dans la zone = pic.</p>`;
    h += fold(`Tous mes tests (${tests.length})`, table(["Date", "Heure", "Résultat", "Ratio", "Interprétation", "Note"], sorted) + `<div class="row"><div>${sel("tDel", "Supprimer un test", sorted.map((r) => `${r.Date} ${r.Heure || ""} (n°${r.id})`))}${btn("🚨 Supprimer ce test", "deltest", "del")}</div></div>`);
    if (avecPhoto.length) h += fold("📸 Revoir une photo", sel("tPh", "Choisir un test", avecPhoto.map((r) => `${r.Date} ${r.Heure || ""} (n°${r.id})`)) + `<img id="tPhImg" alt="Photo du test" style="max-width:300px;border-radius:12px;margin-top:8px" src="data:image/jpeg;base64,${avecPhoto[0].Photo}">`);
  }
  h += `<hr>`;

  if (cyc.length) {
    h += `<h3>🌡️ Ma courbe de température</h3><div id="cycNav" style="display:flex;align-items:center;gap:.5rem"></div><div class="chart"><canvas id="chCycle"></canvas></div>${courbeDuJour()}<div id="chCmpWrap"></div>
    <h3>🔮 Analyse de ton Cycle &amp; Fertilité SOPK</h3>`;
    const o = ovulationEstimee();
    h += `<h4>🌡️ Ovulation estimée selon ta courbe</h4>`;
    const jc = (d) => diffDays(d, o.debut) + 1;
    if (o.statut === "confirmée") {
      const jh = diffDays(today(), o.hausse) + 1, regMin = addDays(o.hausse, 10), regMax = addDays(o.hausse, 15), test = addDays(o.hausse, 16);
      h += box("ok", `🥚 <b>Ovulation confirmée par ta courbe</b> : elle a eu lieu ${ovulTxt(o)} (jour ${jc(o.ovul)}${o.ovulFin ? "-" + jc(o.ovulFin) : ""} de ton cycle).<br>
      🌡️ Ta température est passée au-dessus de ${String(o.base.toFixed(2)).replace(".", ",")} °C le ${fr(o.hausse)} et y reste depuis (${jh} jour(s) de phase haute).<br>
      🩸 Règles attendues entre le <b>${fr(regMin)}</b> et le <b>${fr(regMax)}</b> : la température redescend en général juste avant.<br>
      🧪 Si ta température reste haute et que tes règles ne sont pas venues le <b>${fr(test)}</b>, fais un test de grossesse.`);
    } else if (o.statut === "probable") h += box("info", `🌡️ <b>Montée de température en cours</b> depuis le ${fr(o.hausse)} : l'ovulation a peut-être eu lieu ${ovulTxt(o)}. Il faut encore ${o.hauts >= 3 ? "1 matin" : "1 ou 2 matins"} au-dessus de ${String(o.base.toFixed(2)).replace(".", ",")} °C pour la confirmer.`);
    else if (o.n < 7) h += box("info", `Depuis tes dernières règles (${fr(o.debut)}), il faut au moins 7 températures pour voir une montée. Tu en as ${o.n}.`);
    else h += box("info", `Pas encore de montée nette depuis tes dernières règles (${fr(o.debut)}). Continue à prendre ta température chaque matin, au réveil, à la même heure. Avec un SOPK, l'ovulation peut arriver tard.`);
    h += ovulationsBlock();
    h += `<p class="muted">Comment l'appli décide : elle compare chaque matin aux 6 matins d'avant (en ignorant une valeur isolée). L'ovulation est confirmée quand 3 matins de suite sont plus hauts, dont le 3e d'au moins 0,2 °C. Une mesure manquante ou une petite baisse isolée sont tolérées.</p>`;

    const tri = cyc.filter((r) => num(r["Température"]) !== null).sort((a, b) => a.Date.localeCompare(b.Date));
    const lim = addDays(today(), -5);
    const pic = tests.some((r) => r.Date >= lim && String(r["Résultat"]).startsWith("🥚 Pic"));
    const testRecent = tri.slice(-5).some((r) => r["Cycle Status"] === "🥚 Test d'Ovulation Positif") || pic;
    const rapRecent = tri.slice(-3).some((r) => r["Rapport Sexuel"] === "Oui");
    // rapports placés par rapport à l'ovulation repérée sur la courbe (les spermatozoïdes vivent jusqu'à 5 jours)
    const rapEntre = (a, b) => cyc.some((r) => r["Rapport Sexuel"] === "Oui" && r.Date >= a && r.Date <= b);
    let chance = ["—", "Phase d'attente"];
    if (o.statut === "confirmée" && rapEntre(addDays(o.ovul, -2), o.ovulFin || o.ovul)) chance = ["20% - 30%", "Rapport pendant les jours les plus fertiles"];
    else if (o.statut === "confirmée" && rapEntre(addDays(o.ovul, -5), addDays(o.ovul, -3))) chance = ["5% - 15%", "Rapport quelques jours avant l'ovulation"];
    else if (o.statut === "confirmée") chance = ["Faibles", "Pas de rapport noté pendant les jours fertiles"];
    else if (testRecent && rapRecent) chance = ["20% - 30%", "Rapport au moment du pic de LH"];
    h += `<div class="metrics">${metric("Chances de conception estimées", chance[0] + `<br><small>${chance[1]}</small>`)}</div>`;

    h += `<h4>📅 Mon Calendrier Prédictif du Cycle</h4>`;
    if (rg.length) {
      const der = rg[rg.length - 1]; let pr, df, ff, jt;
      if (o.statut === "confirmée") { pr = addDays(o.hausse, 13); jt = addDays(o.hausse, 16); const cm = cycleMoyen().val; df = addDays(pr, cm - 19); ff = addDays(pr, cm - 13); }
      else { pr = addDays(der, 35); df = addDays(pr, -18); ff = addDays(pr, -14); jt = pr; }
      h += `<ul><li>🩸 <b>Prochaines règles estimées :</b> autour du <b>${fr(pr)}</b>.</li><li>🥚 <b>Prochaine fenêtre de fertilité :</b> du <b>${fr(df)}</b> au <b>${fr(ff)}</b>.</li><li>🧪 <b>Date idéale test de grossesse :</b> à partir du <b>${fr(jt)}</b>.</li></ul>`;
    } else h += `<p class="muted">💡 Ajoute un événement « 🩸 Début des Règles » pour activer les prédictions.</p>`;
  }
  return h;
}

// courbe : UN seul cycle à la fois (le cycle en cours par défaut), flèches pour voir les autres
function dessineCourbe() {
  const cyc = rows("cycle_temperature").map((r) => ({ d: r.Date, t: num(r["Température"]), i: tInfos(r.Note) })).filter((r) => r.t !== null && r.t > 34 && r.t < 39).sort((a, b) => a.d.localeCompare(b.d));
  if (!$("chCycle") || !cyc.length) return;
  const rg = regles(), nOf = (d) => rg.filter((x) => x <= d).length;
  const nums = [...new Set(cyc.map((r) => nOf(r.d)))].sort((a, b) => a - b);
  if (!nums.includes(S.cycVue)) S.cycVue = nums[nums.length - 1];
  const n = S.cycVue, k = nums.indexOf(n), pts = cyc.filter((r) => nOf(r.d) === n);
  const debut = n ? rg[n - 1] : pts[0].d, fin = rg[n] || null;
  const oc = n ? ovulationsCycles().find((c) => c.debut === debut) : null, o = oc ? oc.o : { statut: null };
  // mauvaise nuit = point orange plus gros ; l'heure et la mauvaise nuit s'affichent au toucher du point
  const ds = [{ label: "Température", data: pts.map((r) => ({ x: dayNum(r.d), y: r.t })), borderColor: "#7b5cc4", backgroundColor: "#7b5cc4", pointBackgroundColor: pts.map((r) => (r.i.nuit ? "#ff7f0e" : "#7b5cc4")), pointRadius: pts.map((r) => (r.i.nuit ? 7 : 4)), tension: 0, borderWidth: 2.5 }];
  const vl = n ? [{ x: dayNum(debut), label: "🩸" }] : [];
  if (o.statut) {
    vl.push({ x: dayNum(o.ovul), label: "🥚" });
    if (o.base) ds.push({ label: "Ligne de base", data: [{ x: dayNum(debut), y: o.base }, { x: dayNum(pts[pts.length - 1].d), y: o.base }], borderColor: "#e377c2", backgroundColor: "#e377c2", borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 });
  }
  const ts = pts.map((r) => r.t), ymin = Math.floor((Math.min(...ts, o.base || 99) - 0.2) * 5) / 5, ymax = Math.ceil((Math.max(...ts, o.base || 0) + 0.2) * 5) / 5;
  const tip = (it) => { if (it.datasetIndex) return it.dataset.label; const r = pts[it.dataIndex]; return [`${String(r.t.toFixed(2)).replace(".", ",")} °C${r.i.heure ? " à " + r.i.heure : ""}`, ...(r.i.nuit ? ["😴 Mauvaise nuit"] : [])]; };
  lineChart("chCycle", ds, { ymin, ymax, ytitle: "°C Basale", vlines: vl, tipLabel: tip });
  charts.chCycle.options.plugins.legend.display = false; charts.chCycle.update();
  const titre = n ? `Cycle ${n}` : "Avant le 1er cycle noté", per = n ? ` (${fr2(debut)}${fin ? " → " + fr2(addDays(fin, -1)) : ", en cours"})` : "";
  const ov = o.statut ? ` · 🥚 J${diffDays(o.ovul, debut) + 1}` : "";
  if ($("cycNav")) $("cycNav").innerHTML = `${k > 0 ? btn("◀", "cycprev", "sec") : ""}<b style="flex:1;text-align:center">${titre}<span class="muted">${per}</span>${ov}</b>${k < nums.length - 1 ? btn("▶", "cycnext", "sec") : ""}`;
  S.cycNums = nums;
}
function afterCycle() {
  const adv = () => {
    const v = val("tRes"); let t = "";
    if (v.startsWith("🥚 Pic")) t = box("ok", "🎉 Pic détecté ! Ovulation attendue dans les 12 à 36 heures : rapports aujourd'hui et demain. Note aussi ta température chaque matin.");
    else if (v.startsWith("Presque")) t = box("warn", "⏳ Presque : refais un test dans 4 à 6 heures (ou ce soir).");
    else if (v.startsWith("Ligne test visible")) t = box("info", "📈 La LH monte. Continue les tests, 2 fois par jour maintenant.");
    else t = `<p class="muted">Pas de pic pour le moment. Continue les tests à la même heure chaque jour.</p>`;
    if ($("tAdvice")) $("tAdvice").innerHTML = t;
  };
  if ($("tRes")) { adv(); $("tRes").addEventListener("change", adv); }
  if (S.photo) showPhoto();
  if (typeof afterGrossesse === "function") afterGrossesse();
  const tn = rows("tests_ovulation").filter((r) => num(r.Ratio) !== null).sort((a, b) => (a.Date + (a.Heure || "")).localeCompare(b.Date + (b.Heure || "")));
  if ($("chTests") && tn.length >= 2) {
    lineChart("chTests", [{ label: "Ligne test / contrôle", data: tn.map((r, i) => ({ x: dayNum(r.Date) + i * 0.001, y: num(r.Ratio) })), borderColor: "#9467bd", backgroundColor: "#9467bd", tension: 0.3, pointRadius: 5 }], { ymin: 0, ytitle: "Ratio", bands: [{ from: 1, to: 5, color: "rgba(220,60,80,.13)", label: "pic", text: "#b71c1c" }] });
    charts.chTests.options.plugins.legend.display = false; charts.chTests.update();
  }

  const cyc = rows("cycle_temperature").map((r) => ({ d: r.Date, t: num(r["Température"]) })).filter((r) => r.t !== null).sort((a, b) => a.d.localeCompare(b.d));
  if (!$("chCycle") || !cyc.length) return;
  const rg = regles(), nOf = (d) => rg.filter((x) => x <= d).length;
  const label = (n) => (n === 0 ? "Avant le 1er cycle noté" : `Cycle ${n} (début ${fr2(rg[n - 1])})`);
  const groups = {};
  cyc.forEach((r) => { const n = nOf(r.d); (groups[n] = groups[n] || []).push(r); });
  dessineCourbe();
  const cmp = Object.entries(groups).filter(([n]) => +n >= 1).map(([n]) => +n);
  if (cmp.length >= 2) {
    // cycle en cours + UN autre cycle choisi (par défaut le précédent)
    const cur = cmp[cmp.length - 1], autres = cmp.slice(0, -1).reverse();
    if (!autres.includes(S.cmpAutre)) S.cmpAutre = autres[0];
    S.cmpData = { groups, rg, cur, label };
    $("chCmpWrap").innerHTML = `<details><summary>🔍 Comparer mon cycle en cours avec un autre</summary>
      <label>Comparer avec : <select id="cmpSel">${autres.map((n) => `<option value="${n}"${n === S.cmpAutre ? " selected" : ""}>${label(n)}</option>`).join("")}</select></label>
      <p class="muted" id="cmpInfo"></p><div class="chart"><canvas id="chCmp"></canvas></div></details>`;
    dessineCmp();
  }
}
function dessineCmp() {
  const c = S.cmpData; if (!c || !$("chCmp")) return;
  // les 2 courbes sont calées sur le jour d'ovulation (0 = ovulation) quand on le connaît pour les deux cycles
  const ovs = {}; ovulationsCycles().forEach((x) => { if (x.jOv) ovs[x.n] = x.jOv; });
  const surOv = !!(ovs[c.cur] && ovs[S.cmpAutre]);
  const serie = (n, coul, w, rad) => ({ label: (n === c.cur ? "En cours · " : "") + c.label(n) + (surOv ? ` · 🥚 J${ovs[n]}` : ""), data: c.groups[n].map((r) => ({ x: diffDays(r.d, c.rg[n - 1]) + 1 - (surOv ? ovs[n] : 0), y: r.t })), borderColor: coul, backgroundColor: coul, borderWidth: w, tension: 0, pointRadius: rad });
  const ds = [serie(c.cur, "#7e57c2", 3, 4), serie(S.cmpAutre, "#ff9f43", 2, 3)];
  const ys = ds.flatMap((d) => d.data.map((p) => p.y));
  lineChart("chCmp", ds, { ymin: Math.floor((Math.min(...ys) - 0.1) * 10) / 10, ymax: Math.ceil((Math.max(...ys) + 0.1) * 10) / 10, ytitle: "°C Basale", xnum: true, vlines: surOv ? [{ x: 0, label: "🥚" }] : [] });
  const sx = charts.chCmp && charts.chCmp.options.scales.x;
  if (sx) { sx.title = { display: true, text: surOv ? "Jours avant (−) / après (+) l'ovulation" : "Jour du cycle" }; charts.chCmp.update(); }
  if ($("cmpInfo")) $("cmpInfo").innerHTML = surOv ? "🥚 Les deux ovulations sont alignées sur la ligne du milieu (0) : à gauche avant l'ovulation, à droite après." : "⚠️ Ovulation pas connue pour l'un des deux cycles : les courbes sont alignées sur le jour 1 des règles.";
}

// ---------- Rendez-vous ----------
// statuts : À venir (ouvert) ; effectué, décalé, oublié, annulé (fermés)
const RDV_STATUTS = ["À venir", "✅ Effectué", "🔁 Décalé", "😕 Oublié / manqué", "❌ Annulé"];
const RDV_QUOI = ["✅ Il a eu lieu", "🔁 Décalé (changé de date)", "😕 Pas fait : oublié ou manqué", "❌ Annulé"];
const RDV_STATUT_DE = { [RDV_QUOI[0]]: "✅ Effectué", [RDV_QUOI[1]]: "🔁 Décalé", [RDV_QUOI[2]]: "😕 Oublié / manqué", [RDV_QUOI[3]]: "❌ Annulé" };
const rdvOuvert = (r) => !RDV_STATUTS.slice(1).includes(r.Statut);
function renderRdv() {
  const rp = rows("rdv_a_prendre"), rdv = rows("rdv_medicaux").map((r) => ({ ...r, Statut: r.Statut || "À venir" })).sort((a, b) => a.Date.localeCompare(b.Date));
  const lbl = (r) => `${r.Date} - ${r["Médecin / Spécialité"] || ""} (n°${r.id})`;
  let h = `<h2>📅 Gestion de tes Rendez-vous</h2>${questionsRapides()}<hr><h3>📞 RDV à reprendre</h3>
  <p class="muted">Les rendez-vous que tu dois encore prendre (kiné, échographie cardiaque...). Une étape à la fois.</p>
  <div class="row">${sel("rpSpec", "Spécialité", ["Kiné", "Échographie cardiaque / cardiologue", "Gynécologue / équipe PMA", "Endocrinologue / diabétologue", "Médecin traitant", "Autre"])}${field("rpTel", "Téléphone (facultatif)")}</div>
  ${field("rpAutre", "Si « Autre », précise la spécialité")}${field("rpPourquoi", "Pour quoi ? (ordonnance, contrôle...)")}
  ${btn("➕ Ajouter à ma liste", "addrp")}
  ${rp.length ? `<p class="muted">Change « Statut » : À appeler, Appelé, RDV pris, Fait.</p>${editable("rdv_a_prendre", rp, { choix: { Statut: ["À appeler", "Appelé", "RDV pris", "Fait"] } })}` : ""}<hr>
  <div class="row">${field("rDate", "Date du RDV", "date", today())}${field("rTime", "Heure", "text", "", 'placeholder="14:30"')}</div>
  ${field("rDoc", "Médecin / Spécialité", "text", "", 'placeholder="Gynécologue"')}${field("rPlace", "🏢 Lieu / Adresse du RDV")}
  ${btn("📌 Ajouter ce rendez-vous", "addrdv")}`;
  if (rdv.length) {
    h += fold(`📋 Mes rendez-vous (${rdv.length})`, table(["Date", "Heure", "Médecin / Spécialité", "Lieu", "Notes", "Statut", "Compte-rendu"], rdv), true);
    const av = rdv.filter(rdvOuvert);
    h += `<h4>📌 Que s'est-il passé pour mon rendez-vous ?</h4>`;
    if (!av.length) h += `<p class="muted">Aucun rendez-vous en attente : tous ont un statut (effectué, décalé, oublié ou annulé).</p>`;
    else h += `${sel("vSel", "Quel rendez-vous ?", av.map(lbl))}${sel("vQuoi", "Que s'est-il passé ?", RDV_QUOI, RDV_QUOI[0])}
    <div id="vNewWrap" hidden>${box("info", "📅 Tu as déjà une nouvelle date ? Écris-la : le nouveau rendez-vous sera ajouté tout seul. Sinon, laisse vide et coche la case pour le mettre dans « RDV à reprendre ».")}
    <div class="row">${field("vNewDate", "📅 Décalé à quand ? (nouvelle date)", "date", "")}${field("vNewTime", "Nouvelle heure", "text", "", 'placeholder="14:30"')}</div>
    ${chk("vReprendre", "📞 Pas encore de nouvelle date : l'ajouter à « RDV à reprendre »")}</div>
    ${area("vCr", "📝 Compte-rendu ou raison (ce que le médecin a dit, pourquoi c'est décalé ou annulé…)")}${btn("💾 Enregistrer", "rdvdone")}`;
    h += `<p class="muted">Pour corriger ou supprimer un rendez-vous, utilise l'onglet « Historique &amp; Corrections ».</p>`;
  }
  h += `<details><summary>🧳 Préparer mon rendez-vous (questions, documents, besoins)</summary><p><b>🎒 À emporter :</b></p>
  ${["Carte vitale et carte de mutuelle", "Ordonnances et liste de mes traitements", "Derniers résultats (prises de sang, échographies, comptes rendus)", "Ma fiche pour les médecins", "Mon carnet de glycémie et de température", "De l'eau, une collation et mon téléphone chargé"].map((t, i) => chk("prep" + i, t)).join("")}
  ${cfg(4).besoins ? `<p><b>🗣️ Ce que je veux dire au médecin :</b></p>${box("info", esc(cfg(4).besoins))}` : `<p class="muted">Écris tes besoins dans l'onglet « Fiche pour mes médecins » : ils s'afficheront ici.</p>`}
  <hr>${questionsBlock("t3")}</details>`;
  return h;
}

const ACT_CYCLE = {
  async sanst(a) { // bouton rapide sous la courbe : pas de température ce matin
    const st = SANS_T[+a.dataset.r];
    const ok = await ins("cycle_temperature", { Date: today(), "Cycle Status": "Aucun Status", "Température": null, "Rapport Sexuel": "Non", Note: SANS_PREF + st, "Mode Parcours": "Essai Bébé" });
    if (ok) { toast("👍 Noté : pas de température aujourd'hui"); render(); }
  },
  cycprev() { const a = S.cycNums || [], k = a.indexOf(S.cycVue); if (k > 0) { S.cycVue = a[k - 1]; dessineCourbe(); } },
  cycnext() { const a = S.cycNums || [], k = a.indexOf(S.cycVue); if (k >= 0 && k < a.length - 1) { S.cycVue = a[k + 1]; dessineCourbe(); } },
  async savecycle() {
    const st = val("cSansT"), sans = st && st !== PRISE_T, note = val("cNote");
    const hm = val("cHeure").trim().replace(/[hH]/, ":").replace(/:$/, ":00");
    if (!sans && hm && !/^\d{1,2}:\d{2}$/.test(hm)) return toast("Heure de prise : écris-la ainsi 8:30");
    const infos = sans ? [] : [hm ? HEURE_PREF + hm : "", ck("cNuit") ? NUIT_TXT : ""];
    const ok = await ins("cycle_temperature", { Date: val("cDate"), "Cycle Status": val("cStatus"), "Température": sans ? null : parseFloat(val("cTemp")), "Rapport Sexuel": ck("cRap") ? "Oui" : "Non", Note: sans ? SANS_PREF + st + (note ? " · " + note : "") : [...infos, note].filter(Boolean).join(" · "), "Mode Parcours": "Essai Bébé" });
    if (ok) { toast("🎉 Sauvegardé !"); render(); }
  },
  impvoir() {
    const { ok, err } = impLire(val("impTxt"));
    let h = ok.length ? box("ok", `✅ <b>${ok.length} jour(s)</b> prêts à ajouter, du ${fr2(ok[0].Date)} au ${fr2(ok[ok.length - 1].Date)}.`) + `<div class="tw"><table><thead><tr><th>Date</th><th>Température</th><th>Statut</th><th>Rapport</th></tr></thead><tbody>${ok.map((r) => `<tr><td>${fr(r.Date)}</td><td>${r["Température"] !== null ? String(r["Température"].toFixed(2)).replace(".", ",") + " °C" : "—"}</td><td>${esc(r["Cycle Status"])}</td><td>${r["Rapport Sexuel"] === "Oui" ? "💞" : ""}</td></tr>`).join("")}</tbody></table></div>${btn(`📥 Ajouter ces ${ok.length} jour(s)`, "impgo")}` : box("info", "Aucune ligne à ajouter pour l'instant.");
    if (err.length) h += box("warn", "⚠️ Lignes non ajoutées :<br>" + err.map(esc).join("<br>"));
    $("impOut").innerHTML = h;
  },
  async impgo() {
    const { ok } = impLire(val("impTxt")); if (!ok.length) return toast("Rien à ajouter.");
    const { error } = await sb.from("cycle_temperature").insert(ok);
    if (error) return toast("Erreur : " + error.message);
    await loadTables(["cycle_temperature"]);
    DIRTY.delete("#impTxt"); toast(`🎉 ${ok.length} jour(s) ajoutés`); render();
  },
  async ovcsave() {
    const L = ovulationsCycles(), c = L[Math.max(0, $("ovcCycle").selectedIndex)], d = dval("ovcDate");
    if (!c || !d) return toast("Choisis le cycle et la date.");
    if (d < c.debut || (c.fin && d >= c.fin) || d > today()) return toast(`La date doit être dans le cycle ${c.n} (à partir du ${fr2(c.debut)}${c.fin ? " jusqu'au " + fr2(addDays(c.fin, -1)) : ""}).`);
    if (await saveCfg(28, { ov: { ...ovCorr(), [c.debut]: d } })) { toast(`🥚 Cycle ${c.n} : ovulation le ${fr2(d)}`); render(); }
  },
  async ovcdel() {
    const L = ovulationsCycles(), c = L[Math.max(0, $("ovcCycle").selectedIndex)], ov = { ...ovCorr() };
    if (!c || !ov[c.debut]) return toast("Ce cycle n'a pas de correction.");
    delete ov[c.debut];
    if (await saveCfg(28, { ov })) { toast("↩️ Calcul de l'appli remis"); render(); }
  },
  async savetest() {
    const an = S.photo?.an;
    const ok = await ins("tests_ovulation", { Date: val("tDate"), Heure: val("tHeure"), "Résultat": val("tRes"), Ratio: an && an.ratio !== null ? String(an.ratio) : "", "Interprétation": an ? an.message : "", Photo: S.photo?.b64 || "", Note: val("tNote") });
    if (ok) { S.photo = null; S.photoFile = null; toast("🎉 Test enregistré !"); render(); }
  },
  async deltest() { const m = val("tDel").match(/n°(\d+)/); if (m && confirm("Supprimer ce test ?") && await del("tests_ovulation", [+m[1]])) render(); },
  async addrp() {
    const spec = val("rpSpec") === "Autre" && val("rpAutre").trim() ? val("rpAutre").trim() : val("rpSpec");
    if (await ins("rdv_a_prendre", { "Spécialité": spec, "Pour quoi": val("rpPourquoi"), "Téléphone": val("rpTel"), Statut: "À appeler", "Date appel": "", Note: "" })) render();
  },
  async addrdv() {
    if (await ins("rdv_medicaux", { Date: val("rDate"), Heure: val("rTime"), "Médecin / Spécialité": val("rDoc"), Lieu: val("rPlace"), Notes: "" })) { toast("🎉 Rendez-vous ajouté !"); render(); }
  },
  async rdvdone() {
    const m = val("vSel").match(/n°(\d+)\)$/); if (!m) return;
    const r = rows("rdv_medicaux").find((x) => x.id === +m[1]); if (!r) return;
    const quoi = val("vQuoi"), statut = RDV_STATUT_DE[quoi] || "✅ Effectué", cr = val("vCr").trim();
    if (statut === "✅ Effectué") {
      if (await upd("rdv_medicaux", r.id, { Statut: statut, "Compte-rendu": cr })) { await loadTables(["rdv_medicaux"]); toast("✅ Rendez-vous marqué comme effectué !"); render(); }
      return;
    }
    const nd = val("vNewDate"), nh = val("vNewTime").trim();
    if (nd && nd <= r.Date && statut === "🔁 Décalé") return toast("La nouvelle date doit être après le " + fr(r.Date) + ".");
    if (statut === "🔁 Décalé" && !nd && !ck("vReprendre")) return toast("Écris la nouvelle date, ou coche « l'ajouter à RDV à reprendre ».");
    const suite = nd ? ` → nouveau RDV le ${fr(nd)}${nh ? " à " + nh : ""}` : ck("vReprendre") ? " → à reprendre" : "";
    const notes = [r.Notes, `${quoi.replace(/^\S+\s/, "")} le ${fr(today())}${suite}`].filter(Boolean).join(" · ");
    if (!(await upd("rdv_medicaux", r.id, { Statut: statut, Notes: notes, "Compte-rendu": cr || r["Compte-rendu"] || "" }))) return;
    if (nd) await ins("rdv_medicaux", { Date: nd, Heure: nh || r.Heure || "", "Médecin / Spécialité": r["Médecin / Spécialité"] || "", Lieu: r.Lieu || "", Notes: `${statut === "🔁 Décalé" ? "Décalé" : "Repris"} (prévu avant le ${fr(r.Date)})`, Statut: "À venir" });
    else if (ck("vReprendre")) await ins("rdv_a_prendre", { "Spécialité": r["Médecin / Spécialité"] || "Rendez-vous", "Pour quoi": `${quoi.replace(/^\S+\s/, "")} le ${fr(r.Date)}${cr ? " : " + cr : ""}`, "Téléphone": "", Statut: "À appeler", "Date appel": "", Note: "" });
    await loadTables(["rdv_medicaux", "rdv_a_prendre"]);
    toast(nd ? `${statut} : nouveau rendez-vous le ${fr(nd)} ajouté` : `${statut} : noté`); render();
  },
  async addq(el) {
    const p = el.dataset.p; if (!val(p + "q").trim()) return toast("Écris d'abord ta question.");
    if (await ins("questions_medecin", { Date: today(), Question: val(p + "q").trim(), Pour: val(p + "qp"), "Posée": "Non", "Réponse": "" })) render();
  },
};

// ---------- lecture de la photo du test ----------
const INDEX_RATIO = (r) => (r < 0.15 ? 0 : r < 0.6 ? 1 : r < 1 ? 2 : 3);
function rolling(a, win, fn) { const h = Math.floor(win / 2); return a.map((_, i) => fn(a.slice(Math.max(0, i - h), Math.min(a.length, i + h + 1)))); }
const median = (v) => { const s = [...v].sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function analyserBandelette(bmp, pos) {
  const ang = { "À droite": 0, "À gauche": 180, "En haut": 90, "En bas": -90 }[pos] ?? 0;
  const sc = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), bw = Math.round(bmp.width * sc), bh = Math.round(bmp.height * sc);
  const swap = Math.abs(ang) === 90, w = swap ? bh : bw, h = swap ? bw : bh;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const ctx = cv.getContext("2d");
  ctx.translate(w / 2, h / 2); ctx.rotate((ang * Math.PI) / 180); ctx.drawImage(bmp, -bw / 2, -bh / 2, bw, bh);
  if (w < 60 || h < 10) return { ok: false, message: "Photo trop petite ou mal cadrée.", ratio: null, profil: null };
  const px = ctx.getImageData(0, 0, w, h).data, y0 = Math.floor(h * 0.3), y1 = Math.floor(h * 0.7), prof0 = [];
  for (let x = 0; x < w; x++) { let s = 0; for (let y = y0; y < y1; y++) s += px[(y * w + x) * 4 + 1]; prof0.push(s / (y1 - y0)); }
  const lisse = rolling(prof0, 5, avg), fond = rolling(lisse, Math.max(31, Math.floor(w / 5)), median);
  const prof = fond.map((f, i) => Math.max(0, f - lisse[i])), marge = Math.max(3, Math.floor(w * 0.04));
  for (let i = 0; i < marge; i++) { prof[i] = 0; prof[w - 1 - i] = 0; }
  const seuil = Math.max(4, 0.03 * avg(fond)), maxl = rolling(prof, 15, (v) => Math.max(...v));
  const cand = []; for (let i = 0; i < w; i++) if (prof[i] >= seuil && prof[i] === maxl[i]) cand.push(i);
  let pics = []; cand.forEach((i) => { if (pics.length && i - pics[pics.length - 1] < 15) { if (prof[i] > prof[pics[pics.length - 1]]) pics[pics.length - 1] = i; } else pics.push(i); });
  if (pics.length > 2) pics = [...pics].sort((a, b) => prof[b] - prof[a]).slice(0, 2).sort((a, b) => a - b);
  const aire = (i) => prof.slice(Math.max(0, i - 8), i + 9).reduce((x, y) => x + y, 0);
  if (!pics.length) return { ok: false, message: "Aucune ligne détectée : photo trop floue, trop sombre, mal cadrée, ou test invalide.", ratio: null, profil: prof };
  if (pics.length === 1) return pics[0] > w * 0.5 ? { ok: true, message: "Une seule ligne détectée (côté contrôle) : pas de ligne test visible, donc test négatif.", ratio: 0, profil: prof } : { ok: false, message: "Une seule ligne détectée, côté test, sans ligne de contrôle : test invalide ou photo mal cadrée (vérifie le côté de la ligne de contrôle).", ratio: null, profil: prof };
  const at = aire(pics[0]), ac = aire(pics[1]); if (ac <= 0) return { ok: false, message: "Ligne de contrôle illisible.", ratio: null, profil: prof };
  const ratio = Math.round((at / ac) * 100) / 100;
  return { ok: true, message: `Ligne test = ${Math.round(ratio * 100)} % de la ligne de contrôle.`, ratio, profil: prof };
}
function miniature(bmp) {
  const sc = Math.min(1, 600 / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height); return cv.toDataURL("image/jpeg", 0.7).split(",")[1];
}
async function processPhoto(file) {
  if (file) S.photoFile = file; if (!S.photoFile) return;
  try { const bmp = await createImageBitmap(S.photoFile, { imageOrientation: "from-image" }); S.photo = { b64: miniature(bmp), an: analyserBandelette(bmp, val("tPos")) }; showPhoto(true); }
  catch (e) { toast("Analyse impossible : " + e.message); }
}
function showPhoto(setSel) {
  const o = $("tPhotoOut"); if (!o || !S.photo) return; const { b64, an } = S.photo;
  o.innerHTML = `<img src="data:image/jpeg;base64,${b64}" alt="Photo du test" style="max-width:300px;border-radius:12px">` +
    (an.ok ? box("info", `🔎 Estimation de l'appli : ${esc(an.message)} → <b>${esc(RESULTATS_TEST[INDEX_RATIO(an.ratio)])}</b>`) : box("warn", "🔎 " + esc(an.message))) +
    (an.profil ? fold("📈 Voir comment la photo a été lue", `<p class="muted">Les pics = les deux lignes. Plus le pic est haut, plus la ligne est foncée.</p><div class="chart" style="height:200px"><canvas id="chProf"></canvas></div>`) : "");
  if (setSel && an.ok && $("tRes")) { $("tRes").selectedIndex = INDEX_RATIO(an.ratio); $("tRes").dispatchEvent(new Event("change")); }
  if (an.profil && $("chProf")) { const d = an.profil.map((y, x) => ({ x, y })); drawChart("chProf", { type: "line", data: { datasets: [{ data: d, borderColor: "#9467bd", pointRadius: 0, fill: true, backgroundColor: "rgba(148,103,189,.2)" }] }, options: { parsing: false, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { type: "linear" } } } }); }
}
const CHG_CYCLE = {
  vQuoi(el) { if ($("vNewWrap")) $("vNewWrap").hidden = el.value === RDV_QUOI[0]; },
  cmpSel(el) { S.cmpAutre = +el.value; dessineCmp(); },
  tFile(el) { processPhoto(el.files[0]); }, tCam(el) { processPhoto(el.files[0]); },
  tPos(el) { S.tPos = el.value; processPhoto(); },
  tPh(el) { const m = el.value.match(/n°(\d+)/), r = rows("tests_ovulation").find((x) => m && x.id === +m[1]); if (r) $("tPhImg").src = "data:image/jpeg;base64," + r.Photo; },
};
