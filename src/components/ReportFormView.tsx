import { AlertTriangle, CheckCircle2, MapPin, Upload, X } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ITEM_CATEGORIES,
  type DuplicateWarning,
  type ItemCategory,
  type ItemRecord,
  type PublicUser,
} from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface ReportFormViewProps {
  mode: 'lost' | 'found';
  editingItem?: ItemRecord | null;
  user: PublicUser | null;
  onSuccess: (item: ItemRecord, matchesFound: number, aiNotice?: string) => void;
  onCancel?: () => void;
}

export function ReportFormView({
  mode,
  editingItem,
  user,
  onSuccess,
  onCancel,
}: ReportFormViewProps) {
  const isEdit = Boolean(editingItem);
  const effectiveType = editingItem?.type ?? mode;

  const [itemName, setItemName] = useState(editingItem?.itemName ?? '');
  const [category, setCategory] = useState<ItemCategory>(
    editingItem?.category ?? 'Bags'
  );
  const [color, setColor] = useState(editingItem?.color ?? '');
  const [brand, setBrand] = useState(editingItem?.brand ?? '');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [uniqueFeatures, setUniqueFeatures] = useState(
    editingItem?.uniqueFeatures ?? ''
  );
  const [privateHint, setPrivateHint] = useState(
    editingItem?.privateVerificationHint ?? ''
  );
  const [date, setDate] = useState(
    editingItem?.date ?? new Date().toISOString().slice(0, 10)
  );
  const [country, setCountry] = useState(editingItem?.country ?? user?.country ?? '');
  const [state, setState] = useState(editingItem?.state ?? '');
  const [city, setCity] = useState(editingItem?.city ?? user?.city ?? '');
  const [location, setLocation] = useState(editingItem?.location ?? '');
  const [lat, setLat] = useState<string>(
    editingItem?.lat != null ? String(editingItem.lat) : ''
  );
  const [lng, setLng] = useState<string>(
    editingItem?.lng != null ? String(editingItem.lng) : ''
  );
  const [additionalInfo, setAdditionalInfo] = useState(
    editingItem?.additionalInfo ?? ''
  );

  const [imageDataUrl, setImageDataUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState(editingItem?.imageUrl ?? '');
  const [duplicateWarnings, setDuplicateWarnings] = useState<DuplicateWarning[]>([]);
  const [checkedDuplicates, setCheckedDuplicates] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photograph size must be under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setImageDataUrl(result);
      setPreviewUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
      },
      () => {
        setError('Location permission denied; enter your city and venue manually.');
      }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (description.trim().length < 8) {
      setError('Please enter a detailed description (at least 8 characters).');
      return;
    }

    setLoading(true);
    try {
      // Duplicate detection check before creating a new report
      if (!isEdit && !checkedDuplicates) {
        const dupRes = await api.checkDuplicates({
          type: effectiveType,
          itemName,
          category,
          color,
          description,
          city,
          country,
          date,
        });
        if (dupRes.warnings.length > 0) {
          setDuplicateWarnings(dupRes.warnings);
          setCheckedDuplicates(true);
          setLoading(false);
          return;
        }
      }

      const parsedLat = lat.trim() ? Number(lat) : null;
      const parsedLng = lng.trim() ? Number(lng) : null;

      if (isEdit && editingItem) {
        const res = await api.updateItem(editingItem.id, {
          itemName,
          category,
          color,
          brand,
          description,
          uniqueFeatures,
          privateVerificationHint: privateHint,
          country,
          state,
          city,
          location,
          date,
          additionalInfo,
          ...(imageDataUrl ? { imageDataUrl } : {}),
        });
        onSuccess(res.item, 0);
      } else {
        const res = await api.createItem(effectiveType, {
          itemName,
          category,
          color,
          brand,
          description,
          uniqueFeatures,
          privateVerificationHint: privateHint,
          imageDataUrl: imageDataUrl || undefined,
          country,
          state,
          city,
          location,
          lat: Number.isFinite(parsedLat) ? parsedLat : null,
          lng: Number.isFinite(parsedLng) ? parsedLng : null,
          date,
          additionalInfo,
        });
        onSuccess(res.item, res.matchesFound, res.aiNotice);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
              {isEdit
                ? 'Edit Report'
                : effectiveType === 'lost'
                ? 'Lost Property Intake'
                : 'Found Property Intake'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {isEdit
                ? `Update "${editingItem?.itemName}"`
                : effectiveType === 'lost'
                ? 'Report a Lost Item'
                : 'Report a Found Item'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {effectiveType === 'lost'
                ? 'Provide clear visual and descriptive details so AI agents can scan incoming found reports.'
                : 'Public listings hide your email and private verification hints to keep recovery safe.'}
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {error && (
          <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {duplicateWarnings.length > 0 && (
          <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-900">
                  Possible duplicate report detected
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Similar active {effectiveType} report(s) already exist in {city}:
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-amber-900">
                  {duplicateWarnings.map((w) => (
                    <li key={w.itemId}>
                      <strong>{w.itemName}</strong> ({w.date}) — {w.similarityScore}% similar: {w.reason}
                    </li>
                  ))}
                </ul>
                <p className="mt-2.5 text-xs font-medium text-amber-900">
                  Click the Submit button again if this is a separate item and you still want to file it.
                </p>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Item Name *
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => {
                  setItemName(e.target.value);
                  setCheckedDuplicates(false);
                }}
                placeholder="e.g. Blue Backpack, Black Leather Wallet"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Primary Color *
              </label>
              <input
                type="text"
                required
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Navy Blue"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Brand (optional)
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Samsonite, Apple"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {effectiveType === 'lost' ? 'Lost Date *' : 'Found Date *'}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Photograph Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Item Photograph (JPG, PNG, WebP · max 5 MB)
            </label>
            <div className="mt-1.5 flex flex-col gap-4 sm:flex-row sm:items-center">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4 text-blue-600" />
                <span>{previewUrl ? 'Replace Photograph' : 'Upload Photograph'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
              {previewUrl && (
                <div className="flex items-center gap-3">
                  <img
                    src={previewUrl}
                    alt="Uploaded item preview"
                    className="h-16 w-20 rounded-lg border border-slate-200 object-cover"
                  />
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Ready for Gemini Vision analysis
                  </span>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Detailed Description *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe shape, material, compartments, visible wear, or contents visible outside..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Unique Identifying Features
              </label>
              <input
                type="text"
                value={uniqueFeatures}
                onChange={(e) => setUniqueFeatures(e.target.value)}
                placeholder="e.g. Small brown mark, sticker on corner"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Private Verification Hint (Hidden from Public)
              </label>
              <input
                type="text"
                value={privateHint}
                onChange={(e) => setPrivateHint(e.target.value)}
                placeholder="e.g. Initials inside pocket, lock screen photo"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Location Fields */}
          <div className="border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Location Details
              </p>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Add Current GPS Coordinates (Optional)</span>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Country *
                </label>
                <input
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="India"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  State / Region
                </label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Telangana"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Hyderabad"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Approximate Place *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Railway Station, Gate 3"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Latitude (Optional)
                </label>
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="17.4344"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-tabular text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Longitude (Optional)
                </label>
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="78.5013"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-tabular text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Additional Information
            </label>
            <textarea
              rows={2}
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              placeholder="Time of day, lost property desk reference, or transit line..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="cursor-pointer rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading
                ? 'Analyzing & Saving...'
                : isEdit
                ? 'Save Changes'
                : duplicateWarnings.length > 0
                ? 'Confirm & Submit Report'
                : `Submit ${effectiveType === 'lost' ? 'Lost' : 'Found'} Report`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
