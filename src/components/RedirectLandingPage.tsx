import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildWhatsAppUrl,
  digitsOnly,
  fireMetaPixelEvent,
  formatPhoneDisplay,
  generateEventId,
  isValidPhoneDigits,
  isValidSlugFormat,
  maskBrazilianPhoneInput,
  sha256Hex,
} from '../lib/phoneAndMeta';
import { PublicLink } from '../types';

interface RedirectLandingPageProps {
  slug: string;
  isPreview?: boolean;
  onExitToDashboard?: () => void;
}

const COUNTRY_CODES = [
  { code: '55', label: 'BR +55' },
  { code: '351', label: 'PT +351' },
  { code: '1', label: 'US +1' },
];

const PlanetaEmblem: React.FC = () => (
  <div className="w-16 h-16 rounded-full bg-[#090D12] border-2 border-emerald-500/80 flex items-center justify-center shrink-0 relative overflow-hidden">
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" stroke="#22C55E" strokeOpacity="0.35" strokeWidth="1.5" />
      <path
        d="M12 37C16 29 24 25 34 25C43 25 49 28 53 34"
        stroke="#22C55E"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M15 39H49L45.5 32.5C44.8 31.2 43.4 30.4 41.9 30.4H24.2C22.4 30.4 20.8 31.4 20 33L15 39Z"
        fill="#22C55E"
        fillOpacity="0.22"
        stroke="#4ADE80"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="40.5" r="3.2" fill="#090D12" stroke="#4ADE80" strokeWidth="1.8" />
      <circle cx="42.5" cy="40.5" r="3.2" fill="#090D12" stroke="#4ADE80" strokeWidth="1.8" />
    </svg>
  </div>
);

export const RedirectLandingPage: React.FC<RedirectLandingPageProps> = ({
  slug,
  isPreview = false,
  onExitToDashboard,
}) => {
  const [link, setLink] = useState<PublicLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [countryCode, setCountryCode] = useState('55');
  const [phoneInput, setPhoneInput] = useState('');
  const [leadName, setLeadName] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [redirectState, setRedirectState] = useState<{
    done: boolean;
    waUrl: string;
    recordedPhone: string;
    pixelFired: boolean;
    eventId: string;
  } | null>(null);

  const directExecutedRef = useRef(false);

  const searchParams = new URLSearchParams(window.location.search);
  const utmSource = (searchParams.get('utm_source') || '').slice(0, 100);
  const utmMedium = (searchParams.get('utm_medium') || '').slice(0, 100);
  const utmCampaign = (searchParams.get('utm_campaign') || '').slice(0, 120);
  const fbclid = (searchParams.get('fbclid') || '').slice(0, 200);

  useEffect(() => {
    let active = true;
    async function fetchLink() {
      if (!isValidSlugFormat(slug)) {
        if (active) {
          setNotFound(true);
          setLoading(false);
        }
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'publicLinks', slug));
        if (!active) return;
        if (!snap.exists()) {
          setNotFound(true);
        } else {
          setLink(snap.data() as PublicLink);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `publicLinks/${slug}`);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchLink();
    return () => {
      active = false;
    };
  }, [slug]);

  const executeRedirectLog = async (
    targetLink: PublicLink,
    phoneDigits: string,
    captureType: 'lead_phone' | 'destination_direct',
    nameValue: string
  ) => {
    const eventId = generateEventId();
    const phoneSha256 = await sha256Hex(phoneDigits);
    const pixelFired = fireMetaPixelEvent({
      pixelId: targetLink.pixelId,
      eventName: targetLink.metaEventName,
      eventId,
      phoneDigits,
      linkTitle: targetLink.title,
      linkSlug: targetLink.slug,
    });

    const payload = {
      linkSlug: targetLink.slug,
      linkTitle: targetLink.title.slice(0, 120),
      ownerId: targetLink.ownerId,
      phoneNumber: phoneDigits,
      phoneSha256,
      leadName: nameValue.trim().slice(0, 100),
      destinationPhone: targetLink.destinationPhone,
      captureType,
      pixelId: targetLink.pixelId || '',
      metaEventName: targetLink.metaEventName || 'Lead',
      eventId,
      pixelFired,
      utmSource,
      utmMedium,
      utmCampaign,
      fbclid,
      exportedToMeta: false,
      notes: '',
      createdAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'redirects'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'redirects');
    }

    const waUrl = buildWhatsAppUrl(
      targetLink.destinationPhone,
      targetLink.defaultMessage,
      captureType === 'lead_phone' ? phoneDigits : undefined,
      nameValue
    );

    const inIframe = window.self !== window.top;

    setRedirectState({
      done: true,
      waUrl,
      recordedPhone: phoneDigits,
      pixelFired,
      eventId,
    });

    if (!inIframe) {
      setTimeout(() => {
        window.location.assign(waUrl);
      }, 150);
    }
  };

  useEffect(() => {
    if (
      link &&
      link.isActive &&
      link.captureMode === 'direct_redirect' &&
      !directExecutedRef.current
    ) {
      directExecutedRef.current = true;
      executeRedirectLog(link, link.destinationPhone, 'destination_direct', '').catch(
        (err) => console.error(err)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError('');
    if (countryCode === '55') {
      setPhoneInput(maskBrazilianPhoneInput(e.target.value));
    } else {
      setPhoneInput(digitsOnly(e.target.value).slice(0, 15));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link || !link.isActive) return;

    const rawDigits = digitsOnly(phoneInput);
    const fullDigits =
      rawDigits.startsWith(countryCode) && rawDigits.length >= 12
        ? rawDigits
        : `${countryCode}${rawDigits}`;

    if (!isValidPhoneDigits(fullDigits) || rawDigits.length < 8) {
      setFormError('Informe um número de WhatsApp válido com DDD.');
      return;
    }
    if (leadName.trim().length < 2) {
      setFormError('Informe seu nome para continuar.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      await executeRedirectLog(link, fullDigits, 'lead_phone', leadName);
    } catch {
      setFormError('Não foi possível registrar o contato. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070A0D] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#11161D] border border-white/10 rounded-2xl p-8 space-y-4">
          <div className="h-16 w-16 rounded-full bg-white/5 animate-pulse" />
          <div className="h-6 w-3/4 bg-white/5 rounded animate-pulse" />
          <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
          <div className="h-11 w-full bg-white/5 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (notFound || !link || !link.isActive) {
    return (
      <div className="min-h-screen bg-[#070A0D] flex items-center justify-center p-4 text-slate-100">
        <div className="w-full max-w-md bg-[#11161D] border border-white/10 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-white/5 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <MessageCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-white mb-2">
            {link && !link.isActive ? 'Link temporariamente pausado' : 'Link não encontrado'}
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            {link && !link.isActive
              ? 'Este link de atendimento foi desativado pelo administrador.'
              : 'O endereço acessado não existe ou foi removido.'}
          </p>
          {onExitToDashboard && (
            <button
              type="button"
              onClick={onExitToDashboard}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-950 text-sm font-semibold rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar ao painel
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070A0D] bg-[radial-gradient(ellipse_at_top,rgba(34,197,94,0.16),transparent_58%)] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6">
      {onExitToDashboard && (
        <div className="w-full max-w-md mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onExitToDashboard}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao painel
          </button>
          <span className="text-xs text-slate-400">
            {isPreview ? 'Pré-visualização ativa' : 'Página pública'}
          </span>
        </div>
      )}

      <main className="w-full max-w-md bg-[#11161D] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Brand Identity Header inspired by @planeta.multimarcas */}
        <div className="flex items-center gap-4 pb-5 border-b border-white/10">
          <PlanetaEmblem />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-bold text-white tracking-tight truncate">
                Planeta Multimarcas
              </span>
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            </div>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              @planeta.multimarcas · Loja de carro e moto
            </p>
            <p className="inline-flex items-center gap-1 text-xs text-emerald-400 mt-1">
              <MapPin className="w-3 h-3 shrink-0" />
              <span>Paraíso do Tocantins - TO</span>
            </p>
          </div>
        </div>

        {/* Highlights from Instagram Bio */}
        <ul className="grid grid-cols-1 gap-1.5 text-xs text-slate-300 pb-1">
          <li className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
            <span>Compra, venda e troca · Carros e motos novos e seminovos</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
            <span>Financiamento facilitado · Atendimento direto via WhatsApp</span>
          </li>
        </ul>

        {link.captureMode === 'direct_redirect' ? (
          <div className="space-y-4 py-2">
            <h1 className="text-2xl font-bold text-white leading-tight text-balance">
              {link.title}
            </h1>
            {link.subtitle && (
              <p className="text-sm text-slate-300 leading-relaxed">{link.subtitle}</p>
            )}
            <div className="pt-2 space-y-3">
              <p className="text-sm text-emerald-400 font-medium">
                Conectando ao WhatsApp da Planeta Multimarcas...
              </p>
              {redirectState?.done && (
                <a
                  href={redirectState.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 inline-flex items-center justify-center gap-2 px-5 bg-emerald-500 text-slate-950 text-sm font-bold rounded-xl hover:bg-emerald-400 transition-colors whitespace-nowrap"
                >
                  Abrir conversa no WhatsApp
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight text-balance">
                {link.title}
              </h1>
              {link.subtitle && (
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  {link.subtitle}
                </p>
              )}
            </div>

            <div className="space-y-3.5 pt-1">
              <div>
                <label
                  htmlFor="lead-whatsapp"
                  className="block text-xs font-semibold text-slate-200 mb-1.5"
                >
                  Seu WhatsApp (com DDD)
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Código do país"
                    value={countryCode}
                    onChange={(e) => {
                      setCountryCode(e.target.value);
                      setPhoneInput('');
                    }}
                    className="h-12 px-2.5 bg-[#090D12] border border-white/15 rounded-xl text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shrink-0"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="lead-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      placeholder={countryCode === '55' ? '(63) 99999-9999' : '999999999'}
                      value={phoneInput}
                      onChange={handlePhoneChange}
                      className="w-full h-12 pl-10 pr-3.5 bg-[#090D12] border border-white/15 rounded-xl text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="lead-name"
                  className="block text-xs font-semibold text-slate-200 mb-1.5"
                >
                  Seu nome
                </label>
                <input
                  id="lead-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Ex: João Silva"
                  value={leadName}
                  onChange={(e) => {
                    setFormError('');
                    setLeadName(e.target.value);
                  }}
                  className="w-full h-11 px-3.5 bg-[#090D12] border border-white/15 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>

            {link.defaultMessage && (
              <p className="text-xs text-slate-400 leading-relaxed">
                Mensagem automática:{' '}
                <span className="text-slate-200">“{link.defaultMessage}”</span>
              </p>
            )}

            {formError && (
              <p role="alert" className="text-xs font-medium text-red-400">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 inline-flex items-center justify-center gap-2 px-5 bg-emerald-500 text-slate-950 text-sm font-bold rounded-xl hover:bg-emerald-400 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              {submitting || redirectState?.done
                ? 'Redirecionando para o WhatsApp...'
                : link.buttonText || 'Continuar para o WhatsApp'}
              <ArrowRight className="w-4 h-4" />
            </button>

            {redirectState?.done && window.self !== window.top && (
              <a
                href={redirectState.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <span>Abrir conversa no WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>WhatsApp oficial</span>
              </span>
              <span className="font-mono text-slate-400">
                {formatPhoneDisplay(link.destinationPhone)}
              </span>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
