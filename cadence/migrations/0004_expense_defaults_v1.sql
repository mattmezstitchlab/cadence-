-- Référentiel officiel CADENCE v1 — 16 décembre 2026.
-- Nomenclature nouvelle, commune aux 12 types d'événements.
-- Ce n'est pas une récupération de l'ancienne base : ce catalogue n'y a pas été lu.
-- Aucun montant et aucune ligne de dépense. Seulement des catégories et des motifs.
-- Le moteur actuel teste ces motifs avec new RegExp(pattern, 'i'), dans l'ordre des positions.
-- La première correspondance gagne. Sans motif, la dépense prend la dernière catégorie.
-- Ne pas réexécuter 0001, 0002 ni 0003. À appliquer une seule fois sur une table vide.

comment on table public.expense_defaults is
  'Référentiel officiel CADENCE v1. Nomenclature nouvelle, pas un export de l’ancienne base.';

do $guard$
begin
  if exists (select 1 from public.expense_defaults) then
    raise exception 'expense_defaults contient déjà des lignes. Référentiel v1 non appliqué.';
  end if;
end
$guard$;

insert into public.expense_defaults (id, name, pattern, position) values
  ('photo', 'Photo et vidéo', 'photographe|photographie|photo|vidéaste|videaste|captation|drone|caméra|camera', 1),
  ('beaute', 'Tenues et beauté', 'coiffure|maquillage|habillage|retouche|tenue|costume|robe|alliance|esthéti|estheti', 2),
  ('decoration', 'Fleurs et décoration', 'fleur|floral|décoration|decoration|bouquet|centre de table|scénographie|scenographie', 3),
  ('musique', 'Musique et animation', '\bdj\b|dj set|saxophone|orchestre|musique|musiciens?|dansant|danse|\bbal\b|animation|surprise|jeux|duo acoustique', 4),
  ('technique', 'Son, lumière et régie', 'sonorisation|sono|\bson\b|lumière|lumiere|régie|regie|micro|balance|vidéoprojecteur|videoprojecteur|écran led|ecran led', 5),
  ('scene', 'Scène et cachets', 'scène|scene|concert|tête d.affiche|tete d.affiche|première partie|premiere partie|artiste|plateau|cachet', 6),
  ('conferences', 'Conférences et ateliers', 'conférence|conference|plénière|pleniere|atelier|formation|table ronde|intervenant|restitution collective|présentation|presentation', 7),
  ('protocole', 'Cérémonie et protocole', 'cérémonie|ceremonie|baptême|bapteme|mariage civil|laïque|laique|religieu|cortège|cortege|discours|ruban|protocole|remise des prix|entrée en salle|entree en salle|répétition|repetition', 8),
  ('restauration', 'Restauration et boissons', 'traiteur|repas|dîner|diner|déjeuner|dejeuner|petit-déjeuner|petit-dejeuner|brunch|cocktail|apéritif|aperitif|gâteau|gateau|pièce montée|piece montee|vin d|boisson|\bbar\b|catering|food truck|café|cafe|buffet|verre|ravitaillement', 9),
  ('exposition', 'Exposition et médiation', 'accrochage|galerie|exposition|médiation|mediation|visite guidée|visite guidee|œuvre|oeuvre|éclairage|eclairage', 10),
  ('sport', 'Épreuves sportives', 'dossard|balisage|échauffement|echauffement|épreuve|epreuve|podium|arbitre|chronométrage|chronometrage|\bcourse\b', 11),
  ('papeterie', 'Papeterie et signalétique', 'faire-part|papeterie|impression|badge|signalétique|signaletique|plan de table', 12),
  ('transport', 'Transport et navettes', 'navette|transport|voiture|chauffeur|taxi|\bbus\b', 13),
  ('hebergement', 'Hébergement', 'hébergement|hebergement|hôtel|hotel|chambre|logement|airbnb', 14),
  ('lieu', 'Lieu et location', 'lieu|salle|domaine|tente|chapiteau|loyer', 15),
  ('accueil', 'Accueil et billetterie', 'accueil|billetterie|billet|porte|hôtesse|hotesse|vestiaire|arrivée|arrivee|ouverture du site', 16),
  ('securite', 'Sécurité et assurances', 'sécurité|securite|assurance|secours|médical|medical', 17),
  ('cadeaux', 'Cadeaux et attentions', 'cadeau|dragée|dragee|souvenir|faveur', 18),
  ('logistique', 'Production et logistique', 'logistique|démontage|demontage|montage|chargement|livraison|nettoyage|rangement|bénévole|benevole|mise en place|restitution|installation', 19),
  ('autres', 'Autres dépenses', null, 20);
