import { ArrowRight, CheckCircle2, Globe2, Lock, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import type {
  EnrichedMatch,
  FeedbackRecord,
  ItemRecord,
  LanguageCode,
} from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { LANGUAGE_OPTIONS, UI_COPY } from '../lib/i18n.ts';
import { ItemCard } from './ItemCard.tsx';
import type { AppPage } from './Navbar.tsx';

interface HomeViewProps {
  items: ItemRecord[];
  matches: EnrichedMatch[];
  feedback: FeedbackRecord[];
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onNavigate: (page: AppPage) => void;
  onInspectItem: (item: ItemRecord) => void;
  onInspectMatch: (match: EnrichedMatch) => void;
  onReportAbuse: (item: ItemRecord) => void;
  onFeedbackAdded: (fb: FeedbackRecord) => void;
}

export function HomeView({
  items,
  matches,
  feedback,
  language,
  onLanguageChange,
  onNavigate,
  onInspectItem,
  onInspectMatch,
  onReportAbuse,
  onFeedbackAdded,
}: HomeViewProps) {
  const t = UI_COPY[language] || UI_COPY.en;

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);
  const [fbMessage, setFbMessage] = useState('');
  const [fbError, setFbError] = useState('');

  const lostCount = items.filter((i) => i.type === 'lost').length;
  const foundCount = items.filter((i) => i.type === 'found').length;
  const highMatchesCount = matches.filter((m) => m.overallScore >= 60).length;
  const citiesCount = new Set(items.map((i) => i.city.toLowerCase())).size;

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFbError('');
    setFbMessage('');
    setSubmittingFb(true);
    try {
      const res = await api.submitFeedback(rating, comment);
      onFeedbackAdded(res.feedback);
      setComment('');
      setFbMessage('Thank you! Your feedback has been recorded.');
    } catch (err) {
      setFbError((err as Error).message);
    } finally {
      setSubmittingFb(false);
    }
  };

  return (
    <div className="bg-slate-50">
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
                Global AI Lost &amp; Found Network
              </p>
              <h1
                className="mt-3 max-w-2xl font-display font-bold tracking-tight text-slate-900"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.35rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                {t.heroHeadline}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                {t.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('report-lost')}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                >
                  <span>{t.reportLostBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('report-found')}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-violet-300 bg-violet-50 px-5 py-3 text-sm font-semibold text-violet-800 hover:bg-violet-100 transition-colors"
                >
                  <span>{t.reportFoundBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('search')}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Search className="h-4 w-4" />
                  <span>{t.navSearch}</span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span>Airports &amp; Railway Stations</span>
                <span aria-hidden="true">·</span>
                <span>Universities</span>
                <span aria-hidden="true">·</span>
                <span>Shopping Malls</span>
                <span aria-hidden="true">·</span>
                <span>Hotels &amp; Civic Desks</span>
              </div>
            </motion.div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_recovery_hub_1796878677142.jpg"
                  alt="Modern international railway station lost property recovery desk"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 text-white">
                  <p className="text-xs font-medium text-blue-200">
                    Multimodal AI Scoring · Human Verification Required
                  </p>
                  <p className="mt-1 text-sm font-medium text-white">
                    Image, description, location, and date signals reviewed transparently before handover.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Live Network Metrics Strip */}
          <div className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-200 pt-8 sm:grid-cols-4">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">{lostCount}</p>
              <p className="mt-0.5 text-xs text-slate-500">Active Lost Reports</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">{foundCount}</p>
              <p className="mt-0.5 text-xs text-slate-500">Active Found Reports</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-indigo-700">
                {highMatchesCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">AI Possible Matches</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">{citiesCount}</p>
              <p className="mt-0.5 text-xs text-slate-500">Global Cities Covered</p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
            How It Works
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            From report filing to verified handover in four transparent stages.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono-tabular text-xs font-semibold text-blue-700">01. Report</p>
            <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
              Submit Lost or Found Details
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Upload an item photograph, enter city and venue details, and add private verification hints hidden from public listings.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono-tabular text-xs font-semibold text-violet-700">02. AI Analysis</p>
            <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
              Visual &amp; Semantic Matching
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Gemini Vision extracts colors, zippers, and marks while semantic matching links equivalent descriptions across phrasing differences.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono-tabular text-xs font-semibold text-blue-700">03. Score</p>
            <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
              Weighted Coordinator Ranking
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Scores combine 40% image, 30% description, 20% location proximity, and 10% date relevance—never treating appearance alone as proof.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono-tabular text-xs font-semibold text-emerald-700">04. Verify</p>
            <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
              Private Verification &amp; Handover
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Claimants answer tailored questions reviewed by an authorized human administrator before safe public counter handover.
            </p>
          </div>
        </div>
      </section>

      {/* Core Capabilities Bento Grid */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
              Platform Safeguards &amp; AI Agents
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Built for real-world privacy, multilingual reach, and human oversight.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <ShieldCheck className="h-4 w-4" />
                <span>Multi-Agent Matching Coordinator (40 / 30 / 20 / 10)</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                Explainable similarity scoring instead of black-box guesses
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                Every candidate pair displays separate visual, description, geographical distance, and timeline scores. Unrelated items from distant countries or incompatible categories are filtered down automatically, and duplicate report detection warns users before filing redundant reports.
              </p>
              {matches.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {matches.slice(0, 2).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onInspectMatch(m)}
                      className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-blue-300 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase text-violet-700">
                          {m.priority} Priority
                        </span>
                        <span className="font-mono-tabular text-sm font-bold text-blue-700">
                          {m.overallScore}%
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        {m.lostItem?.itemName} ↔ {m.foundItem?.itemName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {m.lostItem?.city}, {m.lostItem?.country} · {m.lostItem?.date}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-violet-700">
                  <Lock className="h-4 w-4" />
                  <span>Privacy-First Verification</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
                  Zero public contact leaks
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Private verification hints, email addresses, and phone numbers are never shown in public search listings. Safe contact requests include automated contact-pattern moderation.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-blue-700" />
                  <span>AI translation across English, Spanish, French, Hindi &amp; German</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Public Listings */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Recent Listings
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
              Active lost and found reports worldwide
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="cursor-pointer text-sm font-semibold text-blue-700 hover:text-blue-800"
          >
            Browse all listings →
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 6).map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              language={language}
              onInspect={onInspectItem}
              onReportAbuse={onReportAbuse}
            />
          ))}
        </div>
      </section>

      {/* About Us, Community Feedback & Contact */}
      <section id="about-section" className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                About The Lost &amp; Found Detective
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
                Designed for transit authorities, campuses, and everyday travelers.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Millions of items are misplaced each year in railway stations, airports, colleges, hotels, and public parks. Traditional lost-and-found boards rely on exact keyword matches and leave owners guessing. Our platform combines multimodal Gemini AI with structured human ownership verification so belongings return safely to their rightful owners.
              </p>

              <div className="mt-8 space-y-4">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Community Feedback
                </h3>
                {feedback.length === 0 ? (
                  <p className="text-sm text-slate-500">No feedback submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {feedback.slice(0, 3).map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{fb.userName}</span>
                          <span className="font-mono-tabular">Rating: {fb.rating}/5</span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700">{fb.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Share Platform Feedback or Contact Support
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Your ratings and notes are reviewed by our administration team.
                </p>

                {fbError && (
                  <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {fbError}
                  </div>
                )}
                {fbMessage && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{fbMessage}</span>
                  </div>
                )}

                <form onSubmit={handleFeedbackSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Experience rating
                    </label>
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value={5}>5 — Excellent</option>
                      <option value={4}>4 — Very Good</option>
                      <option value={3}>3 — Good</option>
                      <option value={2}>2 — Fair</option>
                      <option value={1}>1 — Needs Work</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Message or feedback
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Tell us about your search, match accuracy, or handover experience..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingFb}
                    className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {submittingFb ? 'Submitting...' : 'Submit Feedback'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">
              The Lost &amp; Found Detective
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Global AI-assisted recovery network · Human verification required before handover
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="footer-lang" className="text-xs font-medium text-slate-600">
              Language
            </label>
            <select
              id="footer-lang"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </footer>
    </div>
  );
}
