import { Flag, MessageSquare, PackageSearch, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ItemRecord, PublicUser } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatItemStatus } from '../lib/i18n.ts';

interface ItemDetailModalProps {
  item: ItemRecord | null;
  user: PublicUser | null;
  onClose: () => void;
  onActionFeedback: (msg: string) => void;
}

export function ItemDetailModal({
  item,
  user,
  onClose,
  onActionFeedback,
}: ItemDetailModalProps) {
  const [showAbuseForm, setShowAbuseForm] = useState(false);
  const [reason, setReason] = useState('Suspicious or fake listing');
  const [details, setDetails] = useState('');

  const [showContactForm, setShowContactForm] = useState(false);
  const [contactMsg, setContactMsg] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  const isOwn = user?.id === item.userId;
  const isSample = item.userId.startsWith('catalog_sample_');

  const handleSubmitAbuse = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.submitComplaint({ targetItemId: item.id, reason, details });
      onActionFeedback('Report submitted to moderators for review.');
      setShowAbuseForm(false);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendContact = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.sendContactRequest({ itemId: item.id, initialMessage: contactMsg });
      onActionFeedback('Safe contact request sent without exposing your email.');
      setShowContactForm(false);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close item details"
          className="absolute right-4 top-4 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-xs font-semibold uppercase tracking-wider text-violet-700">
          {item.type} Report · {item.category}
        </div>
        <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
          {item.itemName}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Status: <strong className="text-slate-800">{formatItemStatus(item.status)}</strong> ·{' '}
          <span className="font-mono-tabular">{item.date}</span>
        </p>

        <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={item.itemName}
              referrerPolicy="no-referrer"
              className="max-h-72 w-full object-cover"
            />
          ) : (
            <div className="flex h-44 flex-col items-center justify-center text-slate-500">
              <PackageSearch className="h-8 w-8 text-slate-400" />
              <span className="mt-1 text-xs">No photograph attached</span>
            </div>
          )}
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-500">Color &amp; Brand</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {item.color}
              {item.brand ? ` · ${item.brand}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Location</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {item.location}, {item.city}
              {item.state ? `, ${item.state}` : ''}, {item.country}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-slate-500">Description</dt>
            <dd className="mt-0.5 text-slate-700">{item.description}</dd>
          </div>
          {item.uniqueFeatures && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Unique Features</dt>
              <dd className="mt-0.5 text-slate-700">{item.uniqueFeatures}</dd>
            </div>
          )}
          {item.aiVisualProfile && (
            <div className="sm:col-span-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3.5">
              <dt className="text-xs font-semibold text-indigo-800">
                Gemini Vision Visual Profile
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-slate-700">
                {item.aiVisualProfile.summary}
                {item.aiVisualProfile.visibleFeatures.length > 0 && (
                  <span>
                    {' '}
                    Observed features: {item.aiVisualProfile.visibleFeatures.join(', ')}.
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          {!isOwn && !isSample && (
            <button
              type="button"
              onClick={() => {
                setShowContactForm((p) => !p);
                setShowAbuseForm(false);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Send Safe Contact Request</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowAbuseForm((p) => !p);
              setShowContactForm(false);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Flag className="h-3.5 w-3.5 text-rose-600" />
            <span>Report Suspicious Listing</span>
          </button>
        </div>

        {showContactForm && (
          <form onSubmit={handleSendContact} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-600">
              Your email and phone stay private. Avoid typing email addresses or phone numbers in your message.
            </p>
            <textarea
              required
              rows={3}
              value={contactMsg}
              onChange={(e) => setContactMsg(e.target.value)}
              placeholder="Explain why you believe this report relates to your item and suggest an official desk handover..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {submitting ? 'Sending...' : 'Send Moderated Request'}
            </button>
          </form>
        )}

        {showAbuseForm && (
          <form onSubmit={handleSubmitAbuse} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="Suspicious or fake listing">Suspicious or fake listing</option>
                <option value="Inappropriate content or spam">Inappropriate content or spam</option>
                <option value="Exposes private personal information">
                  Exposes private personal information
                </option>
                <option value="Duplicate listing">Duplicate listing</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide brief details for the administrator..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              {submitting ? 'Submitting...' : 'Submit Abuse Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
