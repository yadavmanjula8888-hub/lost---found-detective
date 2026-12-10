import { CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { VerificationRequest } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface VerificationModalProps {
  verification: VerificationRequest | null;
  onClose: () => void;
  onSubmitted: (updated: VerificationRequest) => void;
}

export function VerificationModal({
  verification,
  onClose,
  onSubmitted,
}: VerificationModalProps) {
  const [answers, setAnswers] = useState<string[]>(
    verification?.questions.map((_, i) => verification.answers[i] ?? '') ?? []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!verification) return null;

  const isCompleted = verification.status !== 'pending_answers';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (answers.some((a) => !a || a.trim().length < 2)) {
      setError('Please answer all verification questions before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitVerification(verification.id, answers);
      onSubmitted(res.verificationRequest);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close verification modal"
          className="absolute right-4 top-4 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
          Ownership Verification Agent
        </p>
        <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
          Private Ownership Verification
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Your answers remain strictly private to authorized human reviewers and are never shown publicly.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {isCompleted ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
              {verification.status === 'approved' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              )}
              <div>
                <p className="font-semibold uppercase">
                  Status: {verification.status.replace(/_/g, ' ')}
                </p>
                {verification.aiConsistencyAssessment && (
                  <p className="mt-1 leading-relaxed">
                    {verification.aiConsistencyAssessment}
                  </p>
                )}
                {verification.adminNotes && (
                  <p className="mt-1.5 font-medium">
                    Reviewer Notes: {verification.adminNotes}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {verification.questions.map((q, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs font-semibold text-slate-800">{q}</p>
                  <p className="mt-1 text-sm text-slate-700">
                    {verification.answers[idx] || '—'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {verification.questions.map((q, idx) => (
              <div key={idx}>
                <label className="block text-xs font-semibold text-slate-800">
                  {idx + 1}. {q}
                </label>
                <textarea
                  required
                  rows={2}
                  value={answers[idx] ?? ''}
                  onChange={(e) => {
                    const next = [...answers];
                    next[idx] = e.target.value;
                    setAnswers(next);
                  }}
                  placeholder="Enter specific private identifying details..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            ))}

            <button
              type="submit"
              disabled={submitting}
              className="w-full cursor-pointer rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting
                ? 'Evaluating & Routing for Review...'
                : 'Submit Answers for Human Review'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
