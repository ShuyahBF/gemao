// Préparation des fichiers AVANT l'envoi : les photos sont réduites dans le navigateur (1600 px au plus, JPEG) pour rester légères.
const versBase64 = (blob) => new Promise((ok, ko) => {
  const l = new FileReader();
  l.onload = () => ok(String(l.result).split(",")[1]);
  l.onerror = () => ko(new Error("Lecture du fichier impossible."));
  l.readAsDataURL(blob);
});

// Photo : réduite à 1600 px, recompressée en JPEG (qualité 0,82). Rend { nom, type_mime, contenu }.
export async function preparerPhoto(fichier) {
  const bitmap = await createImageBitmap(fichier);
  const echelle = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * echelle); c.height = Math.round(bitmap.height * echelle);
  c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  return { nom: fichier.name.replace(/\.[^.]+$/, "") + ".jpg", type_mime: "image/jpeg", contenu: await versBase64(blob) };
}

// Document (brochure, documentation) : envoyé tel quel, PDF ou image, 8 Mo au plus (contrôlé aussi par le serveur).
export async function preparerDocument(fichier) {
  if (fichier.size > 8 * 1024 * 1024) throw new Error("Fichier trop volumineux (8 Mo au plus).");
  return { nom: fichier.name, type_mime: fichier.type, contenu: await versBase64(fichier) };
}

export const tailleLisible = (o) => (o > 1048576 ? `${(o / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);
