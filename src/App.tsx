import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ArrowRight,
  Database,
  Link2,
  MessageCircle,
  Share2,
} from 'lucide-react';
import { Dashboard } from './components/Dashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RedirectLandingPage } from './components/RedirectLandingPage';
import { auth, signInWithGoogle } from './lib/firebase';

function detectSlugFromLocation(): { slug: string | null; isPreview: boolean } {
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('r');
  const isPreview = params.get('preview') === '1';
  if (querySlug && querySlug.trim()) {
    return { slug: querySlug.trim().toLowerCase(), isPreview };
  }
  const pathMatch = window.location.pathname.match(/^\/r\/([a-z0-9-]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    return { slug: pathMatch[1].toLowerCase(), isPreview };
  }
  return { slug: null, isPreview: false };
}

function AppContent() {
  const initialRoute = detectSlugFromLocation();
  const [activeRedirectSlug, setActiveRedirectSlug] = useState<string | null>(
    initialRoute.slug
  );
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(
    initialRoute.isPreview
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const next = detectSlugFromLocation();
      setActiveRedirectSlug(next.slug);
      setIsPreviewMode(next.isPreview);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenTestRedirect = (slug: string) => {
    const nextUrl = `/?r=${encodeURIComponent(slug)}&preview=1`;
    window.history.pushState({}, '', nextUrl);
    setActiveRedirectSlug(slug);
    setIsPreviewMode(true);
  };

  const handleExitToDashboard = () => {
    window.history.pushState({}, '', '/');
    setActiveRedirectSlug(null);
    setIsPreviewMode(false);
  };

  // Public redirect route works immediately without requiring login
  if (activeRedirectSlug) {
    return (
      <RedirectLandingPage
        slug={activeRedirectSlug}
        isPreview={isPreviewMode}
        onExitToDashboard={user ? handleExitToDashboard : undefined}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-6 w-32 bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-12 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ZapTrack
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#como-funciona" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Como Funciona
            </a>
            <a href="#recursos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Recursos Meta Pixel
            </a>
          </nav>
          <button
            type="button"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true);
              setAuthError('');
              try {
                await signInWithGoogle();
              } catch {
                setAuthError('Login cancelado ou bloqueado pelo navegador.');
              } finally {
                setSigningIn(false);
              }
            }}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Conectando...' : 'Entrar com Google'}
          </button>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-16 lg:py-24 space-y-16">
          <section className="max-w-2xl space-y-6">
            <p className="text-sm font-semibold text-emerald-700">
              Redirecionamento WhatsApp com Rastreamento de Conversões
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-[1.1] text-balance">
              Registre cada número antes do WhatsApp e alimente o Meta Pixel
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Crie links de redirecionamento personalizados para suas campanhas. Cada clique registra o número em formato E.164 e hash SHA-256 no banco de dados interno, dispara eventos do Meta Pixel e gera listas prontas para Públicos Personalizados e Conversions API.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={signingIn}
                onClick={async () => {
                  setSigningIn(true);
                  setAuthError('');
                  try {
                    await signInWithGoogle();
                  } catch {
                    setAuthError('Não foi possível concluir o login com Google.');
                  } finally {
                    setSigningIn(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {signingIn ? 'Acessando painel...' : 'Acessar Painel com Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              {authError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {authError}
                </p>
              )}
            </div>
          </section>

          <section
            id="como-funciona"
            className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 pt-12"
          >
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Link2 className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                01. Link de Redirecionamento
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Configure seu número de WhatsApp de destino, mensagem inicial, slug curto e ID do Meta Pixel por campanha.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Database className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                02. Registro Automático no Banco
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Em todo redirecionamento, o número é validado, salvo com UTMs e fbclid, e convertido em hash SHA-256.
              </p>
            </div>

            <div id="recursos" className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Share2 className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                03. Meta Pixel &amp; Públicos
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Dispare o evento Lead com Advanced Matching na hora e exporte CSV ou JSON CAPI para Públicos Personalizados.
              </p>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200 bg-white py-5 px-6 lg:px-12 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>ZapTrack · Redirecionamento e Rastreamento WhatsApp</span>
          </div>
          <span>Banco de dados seguro por usuário</span>
        </footer>
      </div>
    );
  }

  return <Dashboard user={user} onTestLink={handleOpenTestRedirect} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
