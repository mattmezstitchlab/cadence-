import { Fragment } from 'react';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LoaderCircle } from 'lucide-react';
import { getLocal } from './model';
import { browserAuth, claimLegacy } from './session';
import { Logo } from './ui';
import { Landing } from './Landing';
import { publicFormats } from './catalog';
import { accountHref, postAuthHref, galleryModelId, validEventIntent } from './landing-routing.js';

type Mode = 'connexion' | 'inscription' | 'recuperation';

export function Authenticated({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [problem, setProblem] = useState('');
  const [hash, setHash] = useState(() => window.location.hash);
  const accountPage = new URLSearchParams(window.location.search).has('compte');
  const home = hash === '#accueil' || hash === '#/accueil';
  useEffect(() => {
    const sync = () => queueMicrotask(() => setHash(window.location.hash));
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    let live = true;
    let unsubscribe = () => {};
    browserAuth()
      .then(async (client) => {
        const { data } = await client.auth.getSession();
        if (!live) return;
        setSession(data.session);
        const listener = client.auth.onAuthStateChange((event, next) => {
          if (event === 'PASSWORD_RECOVERY' && !new URLSearchParams(window.location.search).has('compte'))
            window.location.assign('/?compte');
          setSession(next);
        });
        unsubscribe = () => listener.data.subscription.unsubscribe();
      })
      .catch((error: unknown) => {
        if (!live) return;
        setProblem(error instanceof Error ? error.message : 'Authentification indisponible.');
        setSession(null);
      });
    return () => {
      live = false;
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    const legacy = getLocal('espace');
    if (!session?.access_token || !legacy) return;
    claimLegacy(session.access_token, legacy)
      .then(() => localStorage.removeItem('cadence.espace'))
      .catch((error: unknown) => {
        localStorage.setItem(
          'cadence.claim-error',
          error instanceof Error ? error.message : 'Reprise de l’ancien espace impossible.',
        );
      });
  }, [session]);
  if (session === undefined)
    return (
      <main className="app-state">
        <Logo />
        <LoaderCircle className="spin accent" size={25} />
        <p>Chargement du planning…</p>
      </main>
    );
  if (!session && !accountPage) return <Landing />;
  if (!session && problem)
    return (
      <main className="app-state">
        <Logo />
        <h1>Connexion indisponible</h1>
        <p role="alert">{problem}</p>
        <a className="accent" href="/">Retour à l’accueil</a>
      </main>
    );
  if (!session || accountPage) return <Account session={session} />;
  if (home) return <Landing />;
  return <Fragment key={session.user.id}>{children}</Fragment>;
}

function Account({ session }: { session: Session | null }) {
  const eventIntent = validEventIntent(
    new URLSearchParams(window.location.search).get('event'),
    publicFormats.map((format) => format.id),
  );
  const destination = new URLSearchParams(window.location.search).get('destination');
  const accountReturn = accountHref(eventIntent,destination);
  const workspaceReturn = postAuthHref(eventIntent,destination);
  const [mode, setMode] = useState<Mode>(
    new URLSearchParams(window.location.search).get('intent') === 'inscription' ? 'inscription' : 'connexion',
  );
  const [email, setEmail] = useState(session?.user.email || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    setNotice('');
    try {
      const client = await browserAuth();
      if (session) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setPassword('');
        setNotice('Mot de passe mis à jour.');
      } else if (mode === 'recuperation') {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}${accountReturn}`,
        });
        if (error) throw error;
        setNotice('Si ce compte existe, un message de récupération vient d’être envoyé.');
      } else if (mode === 'inscription') {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${location.origin}${workspaceReturn}` },
        });
        if (error) throw error;
        if (!data.session) setNotice('Compte créé. Confirmez l’adresse reçue par e-mail avant de vous connecter.');
        else window.location.assign(workspaceReturn);
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.assign(workspaceReturn);
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="app-state">
      <Logo />
      <h1>{session ? 'Compte' : mode === 'inscription' ? 'Créer un compte' : mode === 'recuperation' ? 'Mot de passe oublié' : 'Connexion'}</h1>
      <form className="account-form" onSubmit={submit}>
        {!session && (
          <input
            type="email"
            autoComplete="email"
            required
            placeholder="Adresse e-mail"
            aria-label="Adresse e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        {mode !== 'recuperation' && (
          <input
            type="password"
            autoComplete={mode === 'connexion' && !session ? 'current-password' : 'new-password'}
            required
            minLength={8}
            placeholder="Mot de passe"
            aria-label="Mot de passe"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {problem && <p role="alert">{problem}</p>}
        {notice && <p>{notice}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={16} /> : null}
          {session ? 'Enregistrer le mot de passe' : mode === 'inscription' ? 'Créer le compte' : mode === 'recuperation' ? 'Envoyer le lien' : 'Se connecter'}
        </button>
      </form>
      {session ? (
        <>
          <p>{session.user.email}</p>
          {localStorage.getItem('cadence.claim-error') && (
            <p role="alert">{localStorage.getItem('cadence.claim-error')}</p>
          )}
          <button
            className="btn"
            onClick={() =>
              void browserAuth().then((client) => client.auth.signOut().then(() => window.location.assign('/')))
            }
          >
            Se déconnecter
          </button>
          <a className="accent" href={workspaceReturn}>
            {destination&&galleryModelId("#"+destination)?"Reprendre mon modèle":"Retour à mes espaces"}
          </a>
        </>
      ) : (
        <p>
          {mode !== 'connexion' && (
            <button className="inline-action accent" onClick={() => setMode('connexion')}>
              Connexion
            </button>
          )}
          {mode !== 'inscription' && (
            <button className="inline-action accent" onClick={() => setMode('inscription')}>
              Créer un compte
            </button>
          )}
          {mode !== 'recuperation' && (
            <button className="inline-action accent" onClick={() => setMode('recuperation')}>
              Mot de passe oublié
            </button>
          )}
        </p>
      )}
    </main>
  );
}

export default Account;
