import type { OneModel } from '../server/one-catalogue.js';
import type { IdentityFields } from './identity';
import type { SiteFamilyId } from './site-families';

// Illustrate the site's visitor actions; never enable a booking or payment in a gallery.
export function previewActions(family:SiteFamilyId,model:OneModel):readonly [string,string] {
 if(family==='event')return model.group==='invitations'||model.id==='format-mariage'?['Confirmer ma présence','Voir le programme']:['Voir le programme','S’inscrire'];
 if(family==='boutique')return ['Voir le catalogue','Commander'];
 if(family==='lieu')return ['Réserver','Découvrir le lieu'];
 if(family==='collectif')return ['Nous rejoindre','Nous contacter'];
 if(family==='portfolio')return model.id==='metier-musicien'||model.id==='metier-dj'?['Demander un devis','Vérifier la disponibilité']:['Voir les réalisations','Demander un devis'];
 return ['Demander un devis','Prendre rendez-vous'];
}
export function previewContent(family:SiteFamilyId,model:OneModel,card?:IdentityFields|null){
 return {
  title:card?.name||model.name,
  subtitle:card?[card.activity,card.city].filter(Boolean).join(' · '):'',
  description:card?.bio||model.description,
  pages:model.pages.filter(p=>p.id!=='accueil'&&p.id!=='demande').map(p=>p.name).slice(0,3),
  actions:previewActions(family,model),
 };
}
