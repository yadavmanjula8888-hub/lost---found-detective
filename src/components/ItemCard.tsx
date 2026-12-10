import { CheckCircle2, Clock, Flag, Languages, PackageSearch, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { ItemRecord, LanguageCode } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatItemStatus, statusColorClass } from '../lib/i18n.ts';

interface ItemCardProps {
  item: ItemRecord;
  language: LanguageCode;
  onInspect?: (item: ItemRecord) => void;
  onReportAbuse?: (item: ItemRecord) => void;
}

export function ItemCard({ item, language, onInspect, onReportAbuse }: ItemCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [translated, setTranslated] = useState<{
    name: string;
    description: string;
    features: string;
    lang: LanguageCode;
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');

  const handleTranslate = async () => {
    setTranslating(true);
    setTranslateError('');
    try {
      const res = await api.translateItem({
        itemName: item.itemName,
        description: item.description,
        uniqueFeatures: item.uniqueFeatures,
        targetLanguage: language,
      });
      setTranslated({
        name: res.translatedName,
        description: res.translatedDescription,
        features: res.translatedFeatures,
        lang: language,
      });
    } catch (err) {
      setTranslateError((err as Error).message);
    } finally {
      setTranslating(false);
    }
  };

  const displayName = translated ? translated.name : item.itemName;
  const displayDesc = translated ? translated.description : item.description;

  const StatusIcon =
    item.status === 'recovered' || item.status === 'approved_for_handover'
      ? CheckCircle2
      : item.status === 'under_admin_review' || item.status === 'verification_pending'
      ? ShieldAlert
      : Clock;

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {item.imageUrl && !imgFailed ? (
          <img
            src={item.imageUrl}
            alt={`${item.type === 'lost' ? 'Lost' : 'Found'} ${item.itemName} in ${item.city}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-50 px-6 text-center">
            <PackageSearch className="mb-2 h-8 w-8 text-indigo-400" />
            <p className="text-sm font-medium text-slate-700">{item.itemName}</p>
            <p className="text-xs text-slate-500">No photograph uploaded</p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* Zero-pill unboxed metadata with typographic separators */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span
            className={`font-semibold uppercase tracking-wide ${
              item.type === 'lost' ? 'text-violet-700' : 'text-blue-700'
            }`}
          >
            {item.type}
          </span>
          <span aria-hidden="true">·</span>
          <span>{item.category}</span>
          <span aria-hidden="true">·</span>
          <span>{item.color}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{item.date}</span>
        </div>

        <h3 className="font-display text-lg font-semibold leading-snug text-slate-900">
          {displayName}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {displayDesc}
        </p>

        <div className="mt-3 text-xs text-slate-500">
          <span>
            {item.location}, {item.city}, {item.country}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium">
          <StatusIcon className={`h-3.5 w-3.5 ${statusColorClass(item.status)}`} />
          <span className={statusColorClass(item.status)}>
            {formatItemStatus(item.status)}
          </span>
          {item.brand && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-500 font-normal">Brand: {item.brand}</span>
            </>
          )}
        </div>

        {translateError && (
          <p className="mt-2 text-xs text-rose-600">{translateError}</p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4 mt-4">
          <div className="flex items-center gap-3">
            {onInspect && (
              <button
                type="button"
                onClick={() => onInspect(item)}
                className="cursor-pointer text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Inspect details
              </button>
            )}
            <button
              type="button"
              disabled={translating}
              onClick={handleTranslate}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{translating ? 'Translating...' : 'Translate'}</span>
            </button>
          </div>

          {onReportAbuse && (
            <button
              type="button"
              onClick={() => onReportAbuse(item)}
              title="Report suspicious listing"
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-400 hover:text-rose-600 whitespace-nowrap"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>Report</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
