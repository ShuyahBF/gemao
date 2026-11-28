import { BoutonIcone } from "./Pico.jsx";
import { useToast } from "./Toasts.jsx";

// En-tête de page : grand titre léger + bouton « Actualiser » en pictogramme (règle 17 : toast « en cours » puis résultat chiffré).
export default function Entete({ titre, surtitre = "GeMAO", charger, children, unite = "élément(s)" }) {
  const toast = useToast();
  const actualiser = async () => {
    toast(`Actualisation de « ${titre} » en cours…`);
    try { const n = await charger(); toast(`${titre} : ${n ?? 0} ${unite} relu(s).`, "ok"); }
    catch (e) { toast(`Échec de l'actualisation : ${e.message}`, "erreur"); }
  };
  return (
    <div className="entete-page">
      <div><div className="surtitre">{surtitre}</div><h1>{titre}</h1></div>
      <div className="actions">{children}{charger && <BoutonIcone nom="actualiser" titre="Actualiser" variante="contour" onClick={actualiser} />}</div>
    </div>
  );
}
