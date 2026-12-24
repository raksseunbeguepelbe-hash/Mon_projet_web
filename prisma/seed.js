// Importe la classe PrismaClient depuis la bibliothèque installée
const { PrismaClient } = require("@prisma/client");
// Crée la connexion à la base de données
const prisma = new PrismaClient();

// Fonction qui retourne la date d'aujourd'hui + n jours (n peut être négatif)
function jour(n) {
  // Date actuelle en millisecondes + n jours convertis en millisecondes
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000);
}

// Fonction principale (async car les accès à la base sont asynchrones)
async function main() {
  // Compte les livres déjà présents ; s'il y en a, on n'ajoute rien
  if ((await prisma.livre.count()) > 0) {
    // Message d'information
    console.log("Base deja remplie : rien a faire.");
    // Quitte la fonction
    return;
  }

  // Liste des livres à créer : [titre, auteur, catégorie]
  const titres = [
    ["Java : les bases", "A. Martin", "Informatique"],
    ["HTML & CSS pour tous", "S. Diallo", "Informatique"],
    ["Algorithmique", "T. Moussa", "Informatique"],
    ["Physique generale", "P. Curie", "Sciences"],
    ["Le Pagne noir", "B. Dadie", "Litterature"]
  ];
  // Tableau qui recevra les livres créés (avec leur identifiant)
  const livres = [];
  // Parcourt chaque ligne de la liste ci-dessus
  for (const [titre, auteur, categorie] of titres) {
    // Crée le livre dans la base et le range dans le tableau
    livres.push(await prisma.livre.create({ data: { titre, auteur, categorie } }));
  }

  // Emprunt dans les temps : le 3e livre, à rendre dans 7 jours
  await prisma.emprunt.create({
    data: { livreId: livres[2].id, emprunteur: "Ali Zakaria", dateRetourPrevue: jour(7) }
  });
  // Emprunt en retard : le 4e livre, à rendre il y a 3 jours
  await prisma.emprunt.create({
    data: { livreId: livres[3].id, emprunteur: "Teinbaye M.", dateRetourPrevue: jour(-3) }
  });
  // Confirmation
  console.log("Base remplie avec les donnees de demonstration.");
}

// Lance la fonction principale
main()
  // En cas d'erreur : l'affiche et arrête le programme avec un code d'erreur
  .catch(e => { console.error(e); process.exit(1); })
  // Dans tous les cas : ferme la connexion à la base
  .finally(() => prisma.$disconnect());