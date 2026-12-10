import { ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { EnrichedMatch, PublicUser, VerificationRequest } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface MatchInspectorModalProps {
  match: EnrichedMatch | null;
  user: PublicUser | null;
  onClose: () => void;
  onVerificationStarted: (vr: VerificationRequest) => void;
  onActionSuccess: (msg: string) => void;
}

export function MatchInspectorModal({
  match,
  user,
  onClose,
  onVerificationStarted,
  onActionSuccess,
}: MatchInspectorModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [message, setMessage] = useState('');

  if (!match) return null;

  const handleStartVerification = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.requestVerification(match.id);
      onVerificationStarted(res.verificationRequest);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRecovery = async () => {
    if (!match.foundItem) return;
    setError('');
    setLoading(true);
    try {
      await api.requestRecovery(match.foundItem.id, match.id);
      onActionSuccess(
        'Recovery handover request submitted for administrator approval. Follow safe counter handover instructions in your Dashboard.'
      );
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendContact = async (e: FormEvent) => {
    e.preventDefault();
    if (!match.foundItem) return;
    setError('');
    setLoading(true);
    try {
      await api.sendContactRequest({
        matchId: match.id,
        itemId: match.foundItem.id,
        initialMessage: message,
      });
      onActionSuccess('Safe contact request sent to the finder.');
      setContactOpen(false);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const scoreRows = [
    {
      label: 'Image Similarity (40%)',
      score: match.imageScore,
      detail: match.imageComparison,
    },
    {
      label: 'Description Similarity (30%)',
      score: match.descriptionScore,
      detail: match.descriptionComparison,
    },
    {
      label: 'Location Proximity (20%)',
      score: match.locationScore,
      detail: match.locationComparison,
    },
    {
      label: 'Date Relevance (10%)',
      score: match.dateScore,
      detail: match.dateComparison,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close match inspector"
          className="absolute right-4 top-4 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 pr-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
              AI Matching Coordinator Report · {match.priority} Priority
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {match.lostItem?.itemName} ↔ {match.foundItem?.itemName}
            </h2>
          </div>
          <div className="text-right">
            <p className="font-mono-tabular text-3xl font-bold text-blue-700">
              {match.overallScore}%
            </p>
            <p className="text-[11px] text-slate-500">Similarity Threshold Score</p>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <strong className="text-slate-800">Verification Safeguard:</strong> This score is a weighted similarity threshold, not proof of ownership. An authorized human review is required before approving handover.
        </div>

        {/* Side by Side Item Summary */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            { title: 'Lost Report', item: match.lostItem, accent: 'text-violet-700' },
            { title: 'Found Report', item: match.foundItem, accent: 'text-blue-700' },
          ].map(({ title, item, accent }) => (
            <div key={title} className="rounded-lg border border-slate-200 bg-white p-4">
              <p className={`text-xs font-semibold uppercase ${accent}`}>{title}</p>
              {item?.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.itemName}
                  referrerPolicy="no-referrer"
                  className="mt-2 h-36 w-full rounded-md object-cover"
                />
              )}
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                {item?.itemName}
              </h3>
              <p className="mt-1 text-xs text-slate-600">{item?.description}</p>
              <p className="mt-2 text-xs text-slate-500">
                {item?.location}, {item?.city} ·{' '}
                <span className="font-mono-tabular">{item?.date}</span>
              </p>
            </div>
          ))}
        </div>

        {/* Weighted Agent Breakdown */}
        <div className="mt-5 space-y-3">
          {scoreRows.map((row) => (
            <div key={row.label} className="rounded-lg border border-slate-200 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span>{row.label}</span>
                <span className="font-mono-tabular text-blue-700">{row.score}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${row.score}%` }}
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{row.detail}</p>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={handleStartVerification}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{loading ? 'Preparing...' : 'Verify Ownership'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleRequestRecovery}
            className="cursor-pointer rounded-lg border border-violet-300 bg-violet-50 px-4 py-2.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-50"
          >
            Request Recovery Handover
          </button>
          {match.foundItem &&
            !match.foundItem.userId.startsWith('catalog_sample_') &&
            user?.id !== match.foundItem.userId && (
              <button
                type="button"
                onClick={() => setContactOpen((p) => !p)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Safe Contact Request
              </button>
            )}
        </div>

        {contactOpen && (
          <form onSubmit={handleSendContact} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <textarea
              required
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a brief message without sharing email addresses or phone numbers..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Send Moderated Message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
