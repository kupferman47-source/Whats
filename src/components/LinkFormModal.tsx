import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  digitsOnly,
  isValidPhoneDigits,
  isValidSlugFormat,
  normalizePhoneDigits,
  slugifyText,
} from '../lib/phoneAndMeta';
import { CaptureMode, MetaEventName, PublicLink } from '../types';

interface LinkFormModalProps {
  ownerId: string;
  editingLink: PublicLink | null;
  defaultPixelId?: string;
  defaultWhatsapp?: string;
  onClose: () => void;
  onSaved: () => void;
}

const META_EVENTS: MetaEventName[] = [
  'Lead',
  'Contact',
  'CompleteRegistration',
  'InitiateCheckout',
  'Purchase',
  'ViewContent',
];

export const LinkFormModal: React.FC<LinkFormModalProps> = ({
  ownerId,
  editingLink,
  defaultPixelId = '',
  defaultWhatsapp = '',
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState(editingLink?.title || '');
  const [slug, setSlug] = useState(editingLink?.slug || '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(editingLink));
  const [subtitle, setSubtitle] = useState(
    editingLink?.subtitle || 'Informe seu WhatsApp abaixo para falar com nossa equipe em Paraíso do Tocantins.'
  );
  const [destinationPhone, setDestinationPhone] = useState(
    editingLink?.destinationPhone || defaultWhatsapp || '5563984035771'
  );
  const [defaultMessage, setDefaultMessage] = useState(
    editingLink?.defaultMessage ||
      'Olá, tudo bem? Vim pelo Instagram, gostaria de adquirir um veículo!'
  );
  const [captureMode, setCaptureMode] = useState<CaptureMode>(
    editingLink?.captureMode || 'capture_lead'
  );
  const [buttonText, setButtonText] = useState(
    editingLink?.buttonText || 'Continuar para o WhatsApp'
  );
  const [pixelId, setPixelId] = useState(editingLink?.pixelId || defaultPixelId || '');
  const [metaEventName, setMetaEventName] = useState<MetaEventName>(
    editingLink?.metaEventName || 'Lead'
  );
  const [isActive, setIsActive] = useState(editingLink?.isActive ?? true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!editingLink && !slugManuallyEdited) {
      setSlug(slugifyText(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanSlug = slugifyText(slug);
    const cleanDestPhone = normalizePhoneDigits(destinationPhone);
    const cleanPixel = digitsOnly(pixelId).slice(0, 32);

    if (!title.trim() || title.trim().length > 120) {
      setError('Informe um título de até 120 caracteres.');
      return;
    }
    if (!isValidSlugFormat(cleanSlug)) {
      setError('O slug deve ter entre 2 e 64 caracteres (apenas letras minúsculas, números e hífen).');
      return;
    }
    if (!isValidPhoneDigits(cleanDestPhone)) {
      setError('Informe um número de WhatsApp de destino válido com DDI e DDD (ex: 5511999999999).');
      return;
    }
    if (!buttonText.trim() || buttonText.trim().length > 60) {
      setError('O texto do botão deve ter entre 1 e 60 caracteres.');
      return;
    }

    setSaving(true);
    try {
      if (editingLink) {
        const ref = doc(db, 'publicLinks', editingLink.slug);
        await updateDoc(ref, {
          title: title.trim().slice(0, 120),
          subtitle: subtitle.trim().slice(0, 280),
          destinationPhone: cleanDestPhone,
          defaultMessage: defaultMessage.trim().slice(0, 500),
          captureMode,
          buttonText: buttonText.trim().slice(0, 60),
          pixelId: cleanPixel,
          metaEventName,
          isActive,
          updatedAt: serverTimestamp(),
        });
      } else {
        const ref = doc(db, 'publicLinks', cleanSlug);
        await setDoc(ref, {
          slug: cleanSlug,
          ownerId,
          title: title.trim().slice(0, 120),
          subtitle: subtitle.trim().slice(0, 280),
          destinationPhone: cleanDestPhone,
          defaultMessage: defaultMessage.trim().slice(0, 500),
          captureMode,
          buttonText: buttonText.trim().slice(0, 60),
          pixelId: cleanPixel,
          metaEventName,
          isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions')) {
        setError('Slug já utilizado por outro link ou permissão negada. Tente outro slug.');
      } else {
        handleFirestoreError(
          err,
          editingLink ? OperationType.UPDATE : OperationType.CREATE,
          `publicLinks/${cleanSlug}`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl my-8 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">
            {editingLink ? 'Editar Link de Redirecionamento' : 'Novo Link de Redirecionamento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nome da Campanha / Título na Página
              </label>
              <input
                type="text"
                required
                maxLength={120}
                placeholder="Ex: Planeta Multimarcas — Atendimento Veículos"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Slug do Link (URL curta)
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingLink)}
                maxLength={64}
                placeholder="oferta-vip"
                value={slug}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-xs text-slate-500 mt-1 font-mono truncate">
                ?r={slug || 'seu-slug'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                WhatsApp de Destino (DDI + DDD + Número)
              </label>
              <input
                type="tel"
                required
                maxLength={20}
                placeholder="5511999999999"
                value={destinationPhone}
                onChange={(e) => setDestinationPhone(digitsOnly(e.target.value))}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-xs text-slate-500 mt-1">
                Destino WhatsApp:{' '}
                <span className="font-mono text-slate-700">
                  wa.me/{normalizePhoneDigits(destinationPhone) || '5563984035771'}
                </span>
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Modo de Registro do Número
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCaptureMode('capture_lead')}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  captureMode === 'capture_lead'
                    ? 'border-emerald-600 bg-emerald-50/60'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Capturar WhatsApp do Visitante
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Solicita o número do lead antes de redirecionar e salva para Meta Pixel / Públicos.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setCaptureMode('direct_redirect')}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  captureMode === 'direct_redirect'
                    ? 'border-emerald-600 bg-emerald-50/60'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Redirecionamento Direto
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Abre o WhatsApp imediatamente e registra o número de destino, UTMs e fbclid.
                </p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Meta Pixel ID <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={32}
                placeholder="Ex: 123456789012345"
                value={pixelId}
                onChange={(e) => setPixelId(digitsOnly(e.target.value))}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Evento do Meta Pixel
              </label>
              <select
                value={metaEventName}
                onChange={(e) => setMetaEventName(e.target.value as MetaEventName)}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {META_EVENTS.map((ev) => (
                  <option key={ev} value={ev}>
                    {ev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Subtítulo da Página
            </label>
            <input
              type="text"
              maxLength={280}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Texto do Botão
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={buttonText}
                onChange={(e) => setButtonText(e.target.value)}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span className="text-sm font-medium text-slate-800">
                  Link ativo para redirecionamento
                </span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Mensagem Pré-preenchida no WhatsApp
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={defaultMessage}
              onChange={(e) => setDefaultMessage(e.target.value)}
              className="w-full p-3 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-xs text-slate-500">Sugestões rápidas:</span>
              {[
                'Olá, tudo bem? Vim pelo Instagram, gostaria de adquirir um veículo!',
                'Olá, tudo bem? Vi o anúncio de um veículo e gostaria de saber valores e condições.',
                'Olá! Gostaria de fazer uma simulação para adquirir um veículo.',
              ].map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setDefaultMessage(preset)}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200 transition-colors text-left"
                >
                  {idx === 0 ? 'Instagram + Veículo' : idx === 1 ? 'Interesse em anúncio' : 'Simulação'}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {saving ? 'Salvando...' : editingLink ? 'Salvar Alterações' : 'Criar Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
