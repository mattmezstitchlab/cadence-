import { useEffect, useState } from 'react';
import { participantQueryAllowed } from '../server/projection.js';
import { RoleDesk, type DeskRole, type DeskStatus } from './RoleDesks';
import { SiteCanvas, type SiteViewData } from './SiteView';
import { errText, request, teamKey } from './model';

function refused() {
  return <p className="desk-state" role="alert">Ce lien de partage n’ouvre pas un espace participant, prestataire ou équipe.</p>;
}

export function Spaces({ role }: { role: DeskRole }) {
  const params = new URLSearchParams(window.location.search);
  if (!participantQueryAllowed(params)) return refused();
  if (role === 'participant') return <LiveParticipant site={params.get('site') || ''} invite={params.get('invite') || ''} />;
  return <LiveDesk role={role} />;
}

function LiveParticipant({ site, invite }: { site: string; invite: string }) {
  const [view, setView] = useState<SiteViewData | null>();
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (!site) return;
    let live = true;
    const query = new URLSearchParams({ key: site });
    if (invite) query.set('invite', invite);
    fetch(`/api/site?${query}`)
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error || 'Invitation introuvable.');
        if (live) setView(body);
      })
      .catch((error: unknown) => {
        if (!live) return;
        setProblem(error instanceof Error ? error.message : 'Invitation introuvable.');
        setView(null);
      });
    return () => {
      live = false;
    };
  }, [site, invite]);
  if (!site) return <RoleDesk role="participant" section="evenements" status="empty" />;
  if (problem) return <p className="desk-state" role="alert">{problem}</p>;
  if (!view) return <RoleDesk role="participant" section="invitations" status="loading" />;
  return (
    <main className="role-desk">
      <p className="desk-boundary">Invitation ouverte avec son laissez-passer. Ce n’est pas encore l’identité Point Zéro.</p>
      <SiteCanvas view={view} preview={!invite} reply={invite ? async (status) => {
        const response = await fetch('/api/site', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: site, invite, status }),
        });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.ok) throw new Error(body?.error || 'Réponse impossible.');
      } : undefined} />
    </main>
  );
}

function LiveDesk({ role }: { role: 'provider' | 'team' }) {
  const [status, setStatus] = useState<DeskStatus>(teamKey ? 'loading' : 'empty');
  const [title, setTitle] = useState('');
  useEffect(() => {
    if (!teamKey) return;
    let live = true;
    request<{ title?: string; role?: string }>(`day?equipe=${encodeURIComponent(teamKey)}`)
      .then((data) => {
        if (!live) return;
        if (role === 'provider' && data.role !== 'vendor') {
          setStatus('revoked');
          return;
        }
        if (role === 'team' && data.role === 'vendor') {
          setStatus('revoked');
          return;
        }
        setTitle(data.title || '');
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!live) return;
        setTitle(errText(error));
        setStatus(error instanceof Error && /révoqu|refus/i.test(error.message) ? 'revoked' : 'error');
      });
    return () => {
      live = false;
    };
  }, [role]);
  if (status !== 'ready') return <RoleDesk role={role} section="evenements" status={status} />;
  return (
    <main className="role-desk">
      <p className="desk-boundary">Événement autorisé : {title}. Les données affichées viennent du contrôle serveur, pas d’un masquage local. L’aperçu détaillé reste dans le Jour J déjà en place.</p>
      <p className="desk-state">Ouvert. Les contrats, paiements et missions des autres personnes ne sont pas demandés par cet écran.</p>
    </main>
  );
}
