let eleveActuel = null;
let catalogueLocal = { matieres: [], chapitres: [], exercices: [] };
let matiereCourante = "";
let chapitreCourant = null;

function obtenirIdAppareil() {
  let id = localStorage.getItem("ID_APPAREIL_TECH");
  if (!id) {
    id = "DEV-" + Math.random().toString(36).substring(2, 10).toUpperCase();
    localStorage.setItem("ID_APPAREIL_TECH", id);
  }
  return id;
}

async function appelerServeur(payload) {
  payload.token = CONFIG_FRONT.API_TOKEN;
  payload.idAppareil = obtenirIdAppareil();
  const reponse = await fetch(CONFIG_FRONT.URL_SERVEUR, {
    method: "POST",
    body: JSON.stringify(payload)
  });
  return await reponse.json();
}

function afficherEcran(idEcran) {
  ["ecran-auth", "ecran-matieres", "ecran-chapitres", "ecran-etude"].forEach(id => {
    document.getElementById(id).classList.add("cache");
  });
  document.getElementById(idEcran).classList.remove("cache");
}

function basculerAuth(mode) {
  ["bloc-connexion", "bloc-inscription", "bloc-oubli"].forEach(id => {
    document.getElementById(id).classList.add("cache");
  });
  document.getElementById("bloc-" + mode).classList.remove("cache");
  document.getElementById("msg-auth").classList.add("cache");
}

function afficherMessageAuth(texte, estErreur = true) {
  const el = document.getElementById("msg-auth");
  el.textContent = texte;
  el.className = "alerte " + (estErreur ? "erreur" : "succes");
  el.classList.remove("cache");
}

async function sInscrire() {
  const nom = document.getElementById("reg-nom").value.trim();
  const pseudo = document.getElementById("reg-pseudo").value.trim();
  const filiere = document.getElementById("reg-filiere").value;
  const whatsapp = document.getElementById("reg-whatsapp").value.trim();

  if (!nom || !pseudo || !whatsapp) return afficherMessageAuth("Remplis tous les champs.");
  afficherMessageAuth("Création de ton dossier en cours...", false);

  try {
    const res = await appelerServeur({
      action: "INSCRIPTION", nomComplet: nom, pseudo: pseudo, idFiliere: filiere, whatsapp: whatsapp
    });
    if (res.statut === "SUCCES" || res.statut === "EXISTANT") {
      document.getElementById("input-code").value = res.code;
      basculerAuth("connexion");
      afficherMessageAuth(`Code prêt : ${res.code} (Note-le bien !). Clique sur Entrer en salle d'étude.`, false);
    } else {
      afficherMessageAuth(res.message);
    }
  } catch (e) {
    afficherMessageAuth("Erreur de connexion au serveur.");
  }
}

async function recupererMonCode() {
  const whatsapp = document.getElementById("recup-whatsapp").value.trim();
  if (!whatsapp) return afficherMessageAuth("Entre ton numéro WhatsApp.");
  afficherMessageAuth("Recherche en cours...", false);
  const res = await appelerServeur({ action: "CODE_OUBLIE", whatsapp: whatsapp });
  if (res.statut === "SUCCES") {
    afficherMessageAuth(`Ton code retrouvé est : ${res.code}`, false);
  } else {
    afficherMessageAuth(res.message);
  }
}

async function seConnecter() {
  const code = document.getElementById("input-code").value.trim().toUpperCase();
  if (!code) return afficherMessageAuth("Entre ton code.");
  afficherMessageAuth("Vérification de l'accès...", false);

  try {
    const res = await appelerServeur({ action: "CONNEXION", codeEleve: code });
    if (res.statut === "SUCCES") {
      eleveActuel = res.eleve;
      localStorage.setItem("CACHE_ELEVE", JSON.stringify(eleveActuel));
      initialiserSession();
      await synchroniserCours();
    } else {
      afficherMessageAuth(res.message);
    }
  } catch (e) {
    const cacheEleve = localStorage.getItem("CACHE_ELEVE");
    const cacheCours = localStorage.getItem("CACHE_COURS");
    if (cacheEleve && cacheCours) {
      eleveActuel = JSON.parse(cacheEleve);
      catalogueLocal = JSON.parse(cacheCours);
      initialiserSession();
      afficherMatieres();
    } else {
      afficherMessageAuth("Pas de connexion internet pour la première ouverture.");
    }
  }
}

function initialiserSession() {
  document.getElementById("barre-info").classList.remove("cache");
  document.getElementById("info-eleve").textContent = `${eleveActuel.pseudo} (${eleveActuel.code})`;
  const badge = document.getElementById("info-statut");
  badge.textContent = eleveActuel.statutPaiement;
  if (eleveActuel.statutPaiement === "PAYE") {
    badge.classList.add("paye");
    document.getElementById("alerte-paiement").classList.add("cache");
  } else {
    document.getElementById("alerte-paiement").classList.remove("cache");
  }
}

async function synchroniserCours() {
  const res = await appelerServeur({ action: "CHARGER_COURS", idFiliere: eleveActuel.idFiliere });
  if (res.statut === "SUCCES") {
    catalogueLocal = res;
    localStorage.setItem("CACHE_COURS", JSON.stringify(res));
    afficherMatieres();
  }
}

function afficherMatieres() {
  const conteneur = document.getElementById("liste-matieres");
  conteneur.innerHTML = "";
  catalogueLocal.matieres.forEach(matiere => {
    const div = document.createElement("div");
    div.className = "item-liste";
    div.innerHTML = `<strong>${matiere}</strong> <span>Ouvrir →</span>`;
    div.onclick = () => ouvrirMatiere(matiere);
    conteneur.appendChild(div);
  });
  afficherEcran("ecran-matieres");
}

function ouvrirMatiere(matiere) {
  matiereCourante = matiere;
  document.getElementById("titre-matiere-active").textContent = matiere;
  const conteneur = document.getElementById("liste-chapitres");
  conteneur.innerHTML = "";

  const chaps = catalogueLocal.chapitres
    .filter(c => c.matiere === matiere)
    .sort((a, b) => a.numero - b.numero);

  chaps.forEach(chap => {
    const verrouille = (eleveActuel.statutPaiement !== "PAYE" && chap.numero > 1);
    const div = document.createElement("div");
    div.className = "item-liste";
    div.innerHTML = `<span>Chapitre ${chap.numero} : <strong>${chap.titre}</strong></span> 
                     <span>${verrouille ? "🔒 Réservé" : "Étudier →"}</span>`;
    div.onclick = () => {
      if (verrouille) {
        alert("Ce chapitre est réservé aux élèves inscrits. Débloque le programme complet.");
      } else {
        ouvrirChapitre(chap);
      }
    };
    conteneur.appendChild(div);
  });
  afficherEcran("ecran-chapitres");
}

function ouvrirChapitre(chap) {
  chapitreCourant = chap;
  document.getElementById("titre-chapitre-actif").textContent = `Ch.${chap.numero} - ${chap.titre}`;
  document.getElementById("contenu-fiche-memo").textContent = chap.ficheMemo || "Aucune fiche mémo.";

  const zone = document.getElementById("zone-exercices");
  zone.innerHTML = "";
  const exos = catalogueLocal.exercices.filter(e => e.idChapitre === chap.idChapitre);

  if (exos.length === 0) {
    zone.innerHTML = "<p>Aucun exercice disponible pour ce chapitre.</p>";
  }

  exos.forEach((exo, index) => {
    const a = Math.floor(Math.random() * 19) + 2;
    const b = Math.floor(Math.random() * 19) + 2;
    const enonceFinal = String(exo.enonceModele).replace(/{a}/g, a).replace(/{b}/g, b);
    
    let formule = String(exo.formuleReponse).replace(/{a}/g, a).replace(/{b}/g, b);
    let valeurAttendue = 0;
    try { valeurAttendue = Function('"use strict";return (' + formule + ')')(); } catch(e) {}

    const bloc = document.createElement("div");
    bloc.className = "carte";
    bloc.innerHTML = `
      <span class="badge">${exo.niveau}</span>
      <p><strong>Exercice ${index + 1} :</strong> ${enonceFinal}</p>
      <input type="number" step="any" id="rep-${index}" placeholder="Entre ta réponse numérique">
      <button onclick="verifierExo(${index}, ${valeurAttendue}, '${encodeURIComponent(exo.explicationErreur || "Vérifie ta formule.")}')">Valider ma réponse</button>
      <div id="feedback-${index}" class="alerte cache"></div>
    `;
    zone.appendChild(bloc);
  });

  afficherEcran("ecran-etude");
}

function verifierExo(index, attendu, explicationEncodee) {
  const saisie = parseFloat(document.getElementById(`rep-${index}`).value);
  const fb = document.getElementById(`feedback-${index}`);
  if (isNaN(saisie)) {
    fb.textContent = "Entre un nombre valide.";
    fb.className = "alerte erreur";
    fb.classList.remove("cache");
    return;
  }

  if (Math.abs(saisie - attendu) <= 0.01) {
    fb.textContent = `Exact ! La réponse est bien ${attendu.toFixed(2)}.`;
    fb.className = "alerte succes";
  } else {
    fb.textContent = `Incorrect. ${decodeURIComponent(explicationEncodee)}`;
    fb.className = "alerte erreur";
  }
  fb.classList.remove("cache");
}

function contacterPourPayer() {
  const msg = encodeURIComponent(`Bonjour M. Moïse, je suis l'élève ${eleveActuel.nom} (Code: ${eleveActuel.code}). Je souhaite débloquer tout le programme (${CONFIG_FRONT.PRIX_FORMATION}).`);
  window.open(`https://wa.me{CONFIG_FRONT.WHATSAPP_PROF}?text=${msg}`, "_blank");
}

function envoyerBrouillonWhatsApp() {
  const msg = encodeURIComponent(`Bonjour M. Moïse, élève ${eleveActuel.code}, voici la photo de mon brouillon sur le chapitre : ${chapitreCourant.titre}.`);
  window.open(`https://wa.me{CONFIG_FRONT.WHATSAPP_PROF}?text=${msg}`, "_blank");
}
