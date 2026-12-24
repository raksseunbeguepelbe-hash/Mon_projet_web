// ===== IMPORTS =====
// Importe Express, le framework qui crée le serveur web
const express = require("express");
// Importe "path", un outil Node pour manipuler les chemins de fichiers
const path = require("path");
// Importe le client Prisma pour parler à la base de données
const { PrismaClient } = require("@prisma/client");

// Crée la connexion à la base
const prisma = new PrismaClient();
// Crée l'application serveur
const app = express();
// Port d'écoute : celui imposé par l'environnement, sinon 3000
const PORT = process.env.PORT || 3000;

// ===== MIDDLEWARES (traitements appliqués à chaque requête) =====
// Permet au serveur de lire le JSON envoyé par le navigateur
app.use(express.json());
// Sert automatiquement les fichiers du dossier "public" (index.html, style.css, script.js)
app.use(express.static(path.join(__dirname, "public")));

// ===== OUTILS =====
// Enveloppe une route : si une erreur inattendue survient, on répond proprement par une erreur 500
const route = fn => (req, res) =>
  // Exécute la fonction de la route (qui est asynchrone)
  fn(req, res).catch(e => {
    // Affiche l'erreur dans le terminal pour le développeur
    console.error(e);
    // Répond au navigateur avec le code 500 et un message
    res.status(500).json({ erreur: "Erreur du serveur." });
  });

// Transforme un livre de la base en objet simple envoyé au navigateur
function formater(l) {
  // Emprunt en cours : le premier (et seul) emprunt non rendu, s'il existe
  const e = l.emprunts[0];
  // Retourne l'objet final
  return {
    // Identifiant du livre
    id: l.id,
    // Titre du livre
    titre: l.titre,
    // Auteur du livre
    auteur: l.auteur,
    // Catégorie du livre
    categorie: l.categorie,
    // Nom de l'emprunteur, ou null si le livre est disponible
    emprunteur: e ? e.emprunteur : null,
    // Date de retour prévue, ou null
    retourPrevu: e ? e.dateRetourPrevue : null,
    // Vrai si la date de retour est dépassée
    enRetard: e ? e.dateRetourPrevue < new Date() : false
  };
}

// Option Prisma : charger avec le livre uniquement les emprunts non rendus (dateRetour vide)
const avecEmpruntEnCours = { emprunts: { where: { dateRetour: null } } };

// ===== ROUTE 1 : liste des livres =====
// Répond aux requêtes GET sur /api/livres
app.get("/api/livres", route(async (req, res) => {
  // Lit tous les livres dans la base, triés par identifiant
  const livres = await prisma.livre.findMany({
    // Charge aussi l'emprunt en cours de chaque livre
    include: avecEmpruntEnCours,
    // Tri croissant sur l'identifiant
    orderBy: { id: "asc" }
  });
  // Envoie la liste au navigateur au format JSON
  res.json(livres.map(formater));
}));

// ===== ROUTE 2 : ajouter un livre =====
// Répond aux requêtes POST sur /api/livres
app.post("/api/livres", route(async (req, res) => {
  // Lit le titre envoyé, le convertit en texte et enlève les espaces autour
  const titre = String(req.body.titre || "").trim();
  // Même chose pour l'auteur
  const auteur = String(req.body.auteur || "").trim();
  // Même chose pour la catégorie ("Autre" par défaut)
  const categorie = String(req.body.categorie || "Autre").trim();

  // Validation : titre et auteur obligatoires
  if (!titre || !auteur) {
    // Code 400 = requête incorrecte
    return res.status(400).json({ erreur: "Titre et auteur obligatoires." });
  }
  // Tente de créer le livre
  try {
    // Insère le livre dans la base
    const livre = await prisma.livre.create({
      // Données du nouveau livre
      data: { titre, auteur, categorie },
      // Charge aussi les emprunts (vides pour un nouveau livre)
      include: avecEmpruntEnCours
    });
    // Code 201 = créé, on renvoie le livre
    res.status(201).json(formater(livre));
  // Si la création échoue
  } catch (e) {
    // Le code P2002 signifie "valeur unique déjà présente" : le titre existe déjà
    if (e.code === "P2002") {
      // Code 409 = conflit
      return res.status(409).json({ erreur: "Ce titre existe deja." });
    }
    // Toute autre erreur est transmise à la fonction "route"
    throw e;
  }
}));

// ===== ROUTE 3 : emprunter un livre =====
// Répond aux requêtes POST sur /api/livres/NUMERO/emprunter
app.post("/api/livres/:id/emprunter", route(async (req, res) => {
  // Lit le numéro du livre dans l'adresse et le convertit en nombre
  const id = Number(req.params.id);
  // Lit le nom de l'emprunteur
  const emprunteur = String(req.body.emprunteur || "").trim();
  // Lit la durée et la convertit en nombre entier
  const jours = parseInt(req.body.jours, 10);

  // Validation : nom obligatoire
  if (!emprunteur) {
    return res.status(400).json({ erreur: "Nom de l'emprunteur obligatoire." });
  }
  // Validation : durée entre 1 et 60 jours
  if (!(jours >= 1 && jours <= 60)) {
    return res.status(400).json({ erreur: "Duree entre 1 et 60 jours." });
  }

  // Cherche le livre avec son emprunt en cours
  const livre = await prisma.livre.findUnique({ where: { id }, include: avecEmpruntEnCours });
  // Livre inexistant : erreur 404
  if (!livre) return res.status(404).json({ erreur: "Livre introuvable." });
  // Livre déjà emprunté : on refuse
  if (livre.emprunts.length > 0) {
    return res.status(409).json({ erreur: "Ce livre est deja emprunte." });
  }

  // Crée l'emprunt dans la base
  await prisma.emprunt.create({
    data: {
      // Livre concerné
      livreId: id,
      // Nom de l'emprunteur
      emprunteur,
      // Date de retour = maintenant + nombre de jours (en millisecondes)
      dateRetourPrevue: new Date(Date.now() + jours * 24 * 60 * 60 * 1000)
    }
  });
  // Confirmation envoyée au navigateur
  res.json({ message: "Emprunt enregistre." });
}));

// ===== ROUTE 4 : retourner un livre =====
// Répond aux requêtes POST sur /api/livres/NUMERO/retour
app.post("/api/livres/:id/retour", route(async (req, res) => {
  // Numéro du livre
  const id = Number(req.params.id);

  // Cherche l'emprunt en cours de ce livre (dateRetour vide)
  const emprunt = await prisma.emprunt.findFirst({ where: { livreId: id, dateRetour: null } });
  // Aucun emprunt en cours : le livre n'est pas emprunté
  if (!emprunt) {
    return res.status(409).json({ erreur: "Ce livre n'est pas emprunte." });
  }

  // Renseigne la date de retour (on garde la ligne pour l'historique)
  await prisma.emprunt.update({ where: { id: emprunt.id }, data: { dateRetour: new Date() } });
  // Confirmation
  res.json({ message: "Retour enregistre." });
}));

// ===== ROUTE 5 : supprimer un livre =====
// Répond aux requêtes DELETE sur /api/livres/NUMERO
app.delete("/api/livres/:id", route(async (req, res) => {
  // Numéro du livre
  const id = Number(req.params.id);

  // Cherche le livre et son emprunt en cours
  const livre = await prisma.livre.findUnique({ where: { id }, include: avecEmpruntEnCours });
  // Livre inexistant
  if (!livre) return res.status(404).json({ erreur: "Livre introuvable." });
  // Règle de gestion : on ne supprime pas un livre emprunté
  if (livre.emprunts.length > 0) {
    return res.status(409).json({ erreur: "Impossible : l'ouvrage est emprunte." });
  }

  // Supprime le livre (ses anciens emprunts partent avec lui)
  await prisma.livre.delete({ where: { id } });
  // Confirmation
  res.json({ message: "Ouvrage supprime." });
}));

// ===== DÉMARRAGE DU SERVEUR =====
// Le serveur écoute sur le port choisi
app.listen(PORT, () => {
  // Message affiché dans le terminal une fois le serveur prêt
  console.log("Serveur demarre : http://localhost:" + PORT);
});