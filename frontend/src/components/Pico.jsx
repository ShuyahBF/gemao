import { Activity, AtSign, Barcode, Calendar, CalendarCheck, Clock, Download, ExternalLink, Factory, FileText, Gauge, Hash, History, Image, ImagePlus, Images, Info, MapPin, Package, Repeat, Search, StickyNote, Tag, Tags, TriangleAlert, Upload, User, ArrowLeft, Ban, BadgeCheck, Boxes, Building2, CalendarClock, ChevronDown, CircleCheck, CircleUser, CircleX, ClipboardList, Cog, Copy, Eye, EyeOff, Fingerprint,
  Flame, Globe, Hourglass, KeyRound, LayoutDashboard, Link2, LockKeyhole, LogIn, LogOut, Mail, Menu, MessageCircle, Pause, Pencil, Play, Plus, RefreshCw, Save, Send, Settings,
  ShieldCheck, Smartphone, Trash2, UserCheck, Users, Wrench, X, Circle, Contact, LocateFixed, CalendarDays, Rows3, ChevronLeft, ChevronRight, Map } from "lucide-react";

// Pictogrammes de GeMAO (règle 15 : chaque action porte un pictogramme ; règle du propriétaire : pictogrammes expressifs plutôt que gros boutons).
const ICONES = {
  tableau: LayoutDashboard, interventions: Wrench, equipements: Cog, stock: Boxes, preventif: CalendarClock, utilisateurs: Users, whatsapp: MessageCircle,
  parametres: Settings, clients: Building2, compte: CircleUser, retour: ArrowLeft, interdit: Ban, valide: BadgeCheck, bas: ChevronDown, ok: CircleCheck, non: CircleX,
  liste: ClipboardList, copier: Copy, voir: Eye, masquer: EyeOff, empreinte: Fingerprint, urgent: Flame, monde: Globe, attente: Hourglass, cle: KeyRound,
  lien: Link2, verrou: LockKeyhole, entrer: LogIn, sortir: LogOut, courrier: Mail, menu: Menu, pause: Pause, demarrer: Play, ajouter: Plus, actualiser: RefreshCw,
  serie: Barcode, fabricant: Factory, modele: Tag, lieu: MapPin, categories: Tags, criticite: Gauge, etat: Activity, date: Calendar, dateok: CalendarCheck,
  photo: Image, photoajout: ImagePlus, photos: Images, document: FileText, televerser: Upload, historique: History, piece: Package, info: Info, note: StickyNote,
  personne: User, horloge: Clock, telecharger: Download, ouvrir: ExternalLink, attention: TriangleAlert, arobase: AtSign, cycle: Repeat, chercher: Search, ref: Hash,
  enregistrer: Save, envoyer: Send, bouclier: ShieldCheck, telephone: Smartphone, supprimer: Trash2, modifier: Pencil, affecter: UserCheck, fermer: X,
  clientele: Contact, cible: LocateFixed, calendrier: CalendarDays, gantt: Rows3, precedent: ChevronLeft, suivant: ChevronRight, carte: Map,
};

export function Pico({ nom, taille = 18, ...reste }) {
  const Icone = ICONES[nom] || Circle;
  return <Icone size={taille} strokeWidth={1.75} aria-hidden="true" {...reste} />;
}

// Bouton ICÔNE seule : info-bulle (title) + libellé d'accessibilité (aria-label) obligatoires.
export function BoutonIcone({ nom, titre, variante = "", className = "", type = "button", taille = 18, ...reste }) {
  return <button type={type} className={`bi ${variante} ${className}`.trim()} title={titre} aria-label={titre} {...reste}><Pico nom={nom} taille={taille} /></button>;
}

// Bouton « pilule » COMPACT (pictogramme + libellé court), pour les actions qui demandent une légende.
export function Bouton({ nom, children, variante = "", type = "button", ...reste }) {
  return <button type={type} className={`btn ${variante}`} {...reste}>{nom && <Pico nom={nom} taille={16} />}{children}</button>;
}

// Logo Google (bouton « Se connecter avec Google »), tracé simplifié aux couleurs officielles.
export function LogoGoogle({ taille = 20 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}
