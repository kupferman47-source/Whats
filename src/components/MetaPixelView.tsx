import React, { useMemo, useState } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { Check, Copy, Download, FileSpreadsheet, Code2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildMetaCapiPayload,
  downloadTextFile,
  generateMetaCsv,
} from '../lib/phoneAndMeta';
import { PublicLink, RedirectRecord } from '../types';

interface MetaPixelViewProps {
  records: RedirectRecord[];
  links: PublicLink[];
  onRefresh: () => void;
}

export const MetaPixelView: React.FC<MetaPixelViewProps> = ({
  records,
  links,
  onRefresh,
}) => {
  const [selectedLink, setSelectedLink] = useState<string>('all');
  const [onlyPending, setOnlyPending] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [markingExported, setMarkingExported] = useState(false);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (selectedLink !== 'all' && r.linkSlug !== selectedLink) return false;
      if (onlyPending && r.exportedToMeta) return false;
      return true;
    });
  }, [records, selectedLink, onlyPending]);

  const capiPayload = useMemo(
    () => JSON.stringify(buildMetaCapiPayload(filteredRecords.slice(0, 50)), null, 2),
    [filteredRecords]
  );

  const handleDownloadCsv = (mode: 'audience_raw' | 'audience_hashed' | 'offline_events') => {
    if (filteredRecords.length === 0) return;
    const csv = generateMetaCsv(filteredRecords, mode);
    const suffix =
      mode === 'audience_raw'
        ? 'publico_meta_e164'
        : mode === 'audience_hashed'
          ? 'publico_meta_sha256'
          : 'eventos_offline_meta';
    downloadTextFile(
      `zaptrack_${suffix}_${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const handleCopyCapi = async () => {
    await navigator.clipboard.writeText(capiPayload);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleMarkAsExported = async () => {
    const pending = filteredRecords.filter((r) => !r.exportedToMeta);
    if (pending.length === 0) return;
    setMarkingExported(true);
    try {
      // Firestore batch supports up to 500 writes
      const chunk = pending.slice(0, 450);
      const batch = writeBatch(db);
      for (const rec of chunk) {
        batch.update(doc(db, 'redirects', rec.id), {
          exportedToMeta: true,
        });
      }
      await batch.commit();
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'redirects');
    } finally {
      setMarkingExported(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Exportação para Meta Pixel &amp; Públicos Personalizados
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Todos os números salvos já possuem normalização E.164 e hash SHA-256 compatíveis com o Gerenciador de Anúncios da Meta.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedLink}
              onChange={(e) => setSelectedLink(e.target.value)}
              className="h-10 px-3 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todos os links ({records.length})</option>
              {links.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.title}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyPending}
                onChange={(e) => setOnlyPending(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Apenas não exportados</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5">
          <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                CSV Lista de Clientes (E.164)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Formato padrão com coluna <code className="font-mono text-slate-800">phone</code> (ex: 5511999999999) para subir em Públicos Personalizados no Meta Ads.
              </p>
            </div>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => handleDownloadCsv('audience_raw')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar CSV ({filteredRecords.length})
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                CSV Pré-Hasheado (SHA-256)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Números criptografados em SHA-256 com <code className="font-mono text-slate-800">event_id</code> para correspondência segura sem expor dígitos.
              </p>
            </div>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => handleDownloadCsv('audience_hashed')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar SHA-256 ({filteredRecords.length})
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                CSV Eventos Offline (Meta)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Inclui <code className="font-mono text-slate-800">match_keys.phone</code>, <code className="font-mono text-slate-800">event_name</code>, <code className="font-mono text-slate-800">event_time</code> e <code className="font-mono text-slate-800">fbc</code> para atribuição de conversões.
              </p>
            </div>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => handleDownloadCsv('offline_events')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar Offline Events
            </button>
          </div>
        </div>

        {filteredRecords.some((r) => !r.exportedToMeta) && (
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-xs text-slate-600">
              {filteredRecords.filter((r) => !r.exportedToMeta).length} registros filtrados ainda não marcados como exportados.
            </span>
            <button
              type="button"
              disabled={markingExported}
              onClick={handleMarkAsExported}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              {markingExported ? 'Atualizando...' : 'Marcar filtrados como exportados'}
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Payload JSON para Meta Conversions API (CAPI)
            </h3>
          </div>
          <button
            type="button"
            disabled={filteredRecords.length === 0}
            onClick={handleCopyCapi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {copiedJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedJson ? 'JSON Copiado' : 'Copiar JSON CAPI'}
          </button>
        </div>

        <p className="text-xs text-slate-600 mb-3">
          Pronto para envio via POST em{' '}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
            https://graph.facebook.com/v21.0/SEU_PIXEL_ID/events
          </code>{' '}
          (mostrando até os 50 registros mais recentes do filtro).
        </p>

        <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
          {filteredRecords.length > 0
            ? capiPayload
            : 'Nenhum registro disponível no filtro atual.'}
        </pre>
      </div>
    </div>
  );
};
