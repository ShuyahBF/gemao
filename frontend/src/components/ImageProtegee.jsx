import { useEffect, useState } from "react";
import { urlFichier } from "../lib/api.js";

// Image d'un fichier protégé : téléchargée avec le jeton de session puis affichée (voir urlFichier).
export default function ImageProtegee({ id, alt = "" }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let vivant = true; urlFichier(id).then((u) => vivant && setUrl(u)).catch(() => {}); return () => { vivant = false; }; }, [id]);
  return url ? <img src={url} alt={alt} loading="lazy" /> : <span aria-hidden>…</span>;
}
