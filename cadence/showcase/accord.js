import { clock, demonstration, projectRoles } from '../src/four-views.js';

const roles = [
  ['organizer', '01 — Organisateurs', 'Le planning entier. La cérémonie de 15:00 y figure avec tout le reste.'],
  ['guest', '02 — Participants', 'Le programme autorisé. Les préparatifs privés n’y sont pas.'],
  ['provider', '03 — Prestataires', 'Les interventions du photographe, dont la couverture de la même cérémonie.'],
  ['team', '04 — Équipe', 'La mission attribuée pour tenir cette cérémonie. Pas celles des autres.'],
];

const labels = {
  organizer: [['all', 'Planning']],
  guest: [['programme', 'Programme'], ['table', 'Ma table'], ['repas', 'Mon repas']],
  provider: [['liste', 'Liste'], ['chrono', 'Chronologie'], ['journee', 'Journée']],
  team: [['missions', 'Mes missions'], ['planning', 'Planning']],
};

function rows(items) {
  return items.map((item) => `<article class="accord-row"><span>${item.start == null ? '—' : clock(item.start)}</span><div><b>${item.name}</b><p>${item.coverage || item.place || 'Domaine des Ormes'}</p></div></article>`).join('');
}

function body(role, section) {
  const views = projectRoles(demonstration);
  if (role === 'organizer') return rows(views.organizer);
  if (role === 'guest') {
    if (section === 'table') return '<article class="accord-row"><div><b>Table d’honneur</b><p>Votre place seulement.</p></div></article>';
    if (section === 'repas') return '<article class="accord-row"><div><b>Végétarien</b><p>Votre préférence. Celles des autres invités ne sont pas ici.</p></div></article>';
    return rows(views.guest);
  }
  if (role === 'provider') {
    if (section === 'journee') {
      return [8, 10, 12, 14, 15, 16, 18].map((hour) => {
        const hit = views.provider.filter((moment) => Math.floor(moment.start / 60) === hour);
        return `<article class="accord-row"><span>${String(hour).padStart(2, '0')}:00</span><div>${hit.map((moment) => `<b>${moment.name}</b>`).join('') || '<p>—</p>'}</div></article>`;
      }).join('');
    }
    return rows(views.provider);
  }
  if (section === 'planning') return rows(views.guest);
  return rows(views.team);
}

export function mount(root) {
  if (!root) return;
  let role = 'organizer';
  let section = 'all';
  const draw = () => {
    const meta = roles.find((item) => item[0] === role);
    const nav = labels[role];
    if (!nav.some((item) => item[0] === section)) section = nav[0][0];
    root.innerHTML = `<div class="accord">
      <p class="accord-note">Démonstration locale. Aucune authentification, aucune base, aucune écriture. Le changement de rôle n’est pas un accès réel.</p>
      <div class="accord-roles">${roles.map(([id, label]) => `<button type="button" aria-pressed="${id === role}" data-role="${id}">${label}</button>`).join('')}</div>
      <h3>${meta[1]}</h3>
      <p>${meta[2]}</p>
      <div class="accord-nav">${nav.map(([id, label]) => `<button type="button" aria-current="${id === section ? 'page' : 'false'}" data-section="${id}">${label}</button>`).join('')}</div>
      <div class="accord-device"><div class="accord-screen">${body(role, section)}</div></div>
    </div>`;
    root.querySelectorAll('[data-role]').forEach((button) => button.addEventListener('click', () => { role = button.dataset.role; section = labels[role][0][0]; draw(); }));
    root.querySelectorAll('[data-section]').forEach((button) => button.addEventListener('click', () => { section = button.dataset.section; draw(); }));
  };
  draw();
}

const host = document.querySelector('#accord-root');
if (host) mount(host);
