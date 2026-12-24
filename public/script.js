// ===== DONNÉES =====
// Liste des livres reçue du serveur
let livres = [];
// Identifiant du livre en cours d'emprunt (null = aucun)
let courant = null;

// ===== OUTILS =====
// Raccourci : $("monId") remplace document.getElementById("monId")
const $ = id => document.getElementById(id);

// Neutralise le HTML dans un texte (sécurité)
function esc(t) {
  // Crée un élément <div> temporaire
  const d = document.createElement("div");
  // Y met le texte comme texte simple (le HTML n'est pas interprété)
  d.textContent = t;
  // Retourne le texte sécurisé
  return d.innerHTML;
}

// Convertit une date du serveur en format français (25/12/2026)
function fmt(iso) { return new Date(iso).toLocaleDateString("fr-FR"); }

// Affiche un message temporaire
function toast(msg) {
  // Récupère l'élément du message
  const t = $("toast");
  // Y écrit le texte
  t.textContent = msg;
  // Ajoute la classe "show" : le message devient visible
  t.classList.add("show");
  // Annule un éventuel minuteur précédent
  clearTimeout(toast.h);
  // Cache le message après 2400 millisecondes
  toast.h = setTimeout(() => t.classList.remove("show"), 2400);
}

// Envoie une requête au serveur et retourne sa réponse
// Paramètres : adresse, méthode (GET par défaut), données à envoyer
async function api(url, methode = "GET", corps) {
  // Envoie la requête avec fetch et attend la réponse
  const reponse = await fetch(url, {
    // Méthode HTTP : GET, POST ou DELETE
    method: methode,
    // Indique que l'on envoie du JSON
    headers: { "Content-Type": "application/json" },
    // Transforme les données en texte JSON, s'il y en a
    body: corps ? JSON.stringify(corps) : undefined
  });
  // Lit la réponse en JSON ({} si elle est vide)
  const donnees = await reponse.json().catch(() => ({}));
  // Si le serveur a répondu par une erreur, on lance une exception avec son message
  if (!reponse.ok) throw new Error(donnees.erreur || "Erreur.");
  // Sinon on retourne les données
  return donnees;
}

// ===== CHARGEMENT ET AFFICHAGE =====
// Demande la liste des livres au serveur puis rafraîchit l'écran
async function charger() {
  // try/catch : gère le cas où le serveur est arrêté
  try {
    // Appelle la route GET /api/livres
    livres = await api("/api/livres");
    // Met à jour le tableau et les statistiques
    afficher();
  } catch (e) {
    // Affiche un message d'erreur
    toast("Serveur injoignable : " + e.message);
  }
}

// Reconstruit le tableau et les statistiques
function afficher() {
  // Texte recherché, en minuscules et sans espaces autour
  const q = $("recherche").value.trim().toLowerCase();
  // Filtre choisi : tous, dispo ou emprunte
  const f = $("filtre").value;

  // Garde seulement les livres qui respectent la recherche ET le filtre
  const vus = livres.filter(l =>
    // La recherche doit se trouver dans le titre ou l'auteur
    (l.titre + " " + l.auteur).toLowerCase().includes(q) &&
    // Le filtre : tous, ou disponible, ou emprunté
    (f === "tous" || (f === "dispo" && !l.emprunteur) || (f === "emprunte" && l.emprunteur))
  );

  // S'il y a des livres, on construit les lignes ; sinon on affiche un message
  $("liste").innerHTML = vus.length ? vus.map(l => {
    // Contenu de la colonne "État"
    const etat = l.emprunteur
      // Si emprunté : badge orange, nom de l'emprunteur et date de retour (rouge si retard)
      ? `<span class="badge out">Emprunté</span><br>
         <small class="${l.enRetard ? "late" : ""}">
           ${esc(l.emprunteur)} – retour le ${fmt(l.retourPrevu)}${l.enRetard ? " (retard)" : ""}
         </small>`
      // Sinon : badge vert "Disponible"
      : `<span class="badge ok">Disponible</span>`;

    // Bouton principal de la ligne
    const act = l.emprunteur
      // Livre emprunté : bouton "Retour"
      ? `<button class="small ghost" data-a="retour" data-id="${l.id}">Retour</button>`
      // Livre disponible : bouton "Emprunter"
      : `<button class="small" data-a="emprunt" data-id="${l.id}">Emprunter</button>`;

    // Retourne la ligne HTML complète de ce livre
    return `<tr>
      <td><b>${esc(l.titre)}</b></td>
      <td>${esc(l.auteur)}</td>
      <td>${esc(l.categorie)}</td>
      <td>${etat}</td>
      <td><div class="actions">${act}
        <button class="small del" data-a="suppr" data-id="${l.id}">Supprimer</button>
      </div></td>
    </tr>`;
  // Assemble toutes les lignes en un seul texte
  }).join("") : `<tr><td colspan="5" class="empty">Aucun ouvrage trouvé.</td></tr>`;

  // Compte les livres empruntés
  const emp = livres.filter(l => l.emprunteur).length;
  // Affiche le nombre total de livres
  $("sTotal").textContent = livres.length;
  // Affiche le nombre de disponibles
  $("sDispo").textContent = livres.length - emp;
  // Affiche le nombre d'empruntés
  $("sEmpr").textContent = emp;
  // Affiche le nombre d'emprunts en retard
  $("sRetard").textContent = livres.filter(l => l.enRetard).length;
}

// ===== AJOUT D'UN OUVRAGE =====
// Au clic sur le bouton "Ajouter" (fonction async car elle attend le serveur)
$("btnAjout").onclick = async () => {
  // try/catch : affiche l'erreur du serveur le cas échéant
  try {
    // Envoie le nouveau livre au serveur (POST /api/livres)
    await api("/api/livres", "POST", {
      // Titre saisi
      titre: $("fTitre").value,
      // Auteur saisi
      auteur: $("fAuteur").value,
      // Catégorie choisie
      categorie: $("fCat").value
    });
    // Vide le champ titre
    $("fTitre").value = "";
    // Vide le champ auteur
    $("fAuteur").value = "";
    // Message de confirmation
    toast("Ouvrage ajouté.");
    // Recharge la liste depuis le serveur
    charger();
  } catch (e) {
    // Affiche le message d'erreur envoyé par le serveur
    toast(e.message);
  }
};

// ===== BOUTONS DU TABLEAU (Emprunter / Retour / Supprimer) =====
// Un seul écouteur sur le tableau : il gère tous les boutons, même ceux créés plus tard
$("liste").onclick = async e => {
  // Cherche le bouton sur lequel on a cliqué
  const b = e.target.closest("button");
  // Si le clic n'est pas sur un bouton, on s'arrête
  if (!b) return;
  // Lit l'identifiant du livre dans l'attribut data-id
  const id = Number(b.dataset.id);
  // Retrouve le livre dans la liste
  const l = livres.find(x => x.id === id);

  // Cas 1 : clic sur "Emprunter"
  if (b.dataset.a === "emprunt") {
    // Mémorise le livre concerné
    courant = id;
    // Met le titre du livre dans la fenêtre
    $("dlgTitre").textContent = "Emprunter : " + l.titre;
    // Vide le champ du nom
    $("dNom").value = "";
    // Remet la durée par défaut à 14 jours
    $("dJours").value = 14;
    // Ouvre la fenêtre de dialogue
    $("dlg").showModal();
    // Fin : l'emprunt sera envoyé au clic sur "Valider"
    return;
  }

  // Cas 2 et 3 : retour ou suppression
  try {
    // Clic sur "Retour"
    if (b.dataset.a === "retour") {
      // Appelle la route POST /api/livres/ID/retour
      await api("/api/livres/" + id + "/retour", "POST");
      // Confirmation
      toast("Retour enregistré.");
    // Clic sur "Supprimer"
    } else if (b.dataset.a === "suppr") {
      // Appelle la route DELETE /api/livres/ID
      await api("/api/livres/" + id, "DELETE");
      // Confirmation
      toast("Ouvrage supprimé.");
    }
    // Recharge la liste depuis le serveur
    charger();
  } catch (err) {
    // Affiche l'erreur du serveur (ex. : livre emprunté, impossible de supprimer)
    toast(err.message);
  }
};

// ===== FENÊTRE D'EMPRUNT =====
// Bouton "Annuler" : ferme la fenêtre sans rien enregistrer
$("dAnnuler").onclick = () => $("dlg").close();

// Bouton "Valider" : envoie l'emprunt au serveur
$("dOk").onclick = async () => {
  try {
    // Appelle la route POST /api/livres/ID/emprunter avec le nom et la durée
    await api("/api/livres/" + courant + "/emprunter", "POST", {
      // Nom saisi
      emprunteur: $("dNom").value,
      // Durée saisie
      jours: $("dJours").value
    });
    // Ferme la fenêtre
    $("dlg").close();
    // Confirmation
    toast("Emprunt enregistré.");
    // Recharge la liste
    charger();
  } catch (e) {
    // Affiche l'erreur (nom vide, durée invalide...)
    toast(e.message);
  }
};

// ===== RECHERCHE ET FILTRE =====
// À chaque lettre tapée, on réaffiche le tableau (sans appeler le serveur)
$("recherche").oninput = afficher;
// À chaque changement du filtre, on réaffiche le tableau
$("filtre").onchange = afficher;

// ===== DÉMARRAGE =====
// Charge les livres depuis le serveur dès l'ouverture de la page
charger();