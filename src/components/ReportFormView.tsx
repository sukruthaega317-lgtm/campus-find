import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitCompareArrows,
  ImagePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  type ItemCategory,
  type ItemDTO,
  type MatchCandidate,
  type ReportType,
} from '../lib/types.ts';

interface ReportFormViewProps {
  type: ReportType;
  editingItem?: ItemDTO | null;
  onSuccess: (createdItem: ItemDTO) => void;
  onSelectItem: (itemId: string) => void;
  onCancel?: () => void;
}

export function ReportFormView({
  type,
  editingItem,
  onSuccess,
  onSelectItem,
  onCancel,
}: ReportFormViewProps) {
  const isLost = (editingItem?.type ?? type) === 'lost';
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [category, setCategory] = useState<ItemCategory>(editingItem?.category ?? 'Electronics');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [location, setLocation] = useState(editingItem?.location ?? CAMPUS_LOCATIONS[0]);
  const [eventDate, setEventDate] = useState(editingItem?.eventDate ?? today);
  const [imagePath, setImagePath] = useState(editingItem?.imagePath ?? '');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    item: ItemDTO;
    matches: MatchCandidate[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image size must be smaller than 4 MB.');
      return;
    }

    setUploading(true);
    try {
      const readDataUrl = () =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read file'));
          reader.readAsDataURL(file);
        });

      let dataUrl = await readDataUrl();
      // Keep base64 payload comfortably under Vercel's 4.5 MB serverless body limit
      if (file.size > 1.5 * 1024 * 1024) {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1400;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Could not prepare image for upload'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.onerror = () => reject(new Error('Could not read image dimensions'));
          img.src = dataUrl;
        });
      }

      const res = await api.uploadImage(dataUrl);
      setImagePath(res.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (title.trim().length < 3) {
      setError('Please enter an item name (at least 3 characters).');
      return;
    }
    if (description.trim().length < 8) {
      setError('Please describe distinguishing details (at least 8 characters).');
      return;
    }
    if (location.trim().length < 2) {
      setError('Please enter the campus location.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingItem) {
        const res = await api.updateItem(editingItem.id, {
          title: title.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          eventDate,
          imagePath,
        });
        onSuccess(res.item);
      } else {
        const res = await api.createItem({
          type,
          title: title.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          eventDate,
          imagePath,
        });
        setCreatedResult({ item: res.item, matches: res.possibleMatches });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your report.');
    } finally {
      setSubmitting(false);
    }
  }

  if (createdResult) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 animate-fade-in">
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#142B4A]">
              {isLost ? 'Lost report submitted' : 'Found report submitted'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Your report <span className="font-semibold text-[#142B4A]">{createdResult.item.title}</span> is now live on CampusFind.
            </p>
          </div>
        </div>

        {createdResult.matches.length > 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-900 mb-2">
              <GitCompareArrows className="w-4 h-4" />
              Possible Match Found ({createdResult.matches.length})
            </div>
            <p className="text-xs text-amber-900/90 mb-3">
              Our matching rules found similar campus reports. Matches are not confirmed until verified by the owner.
            </p>
            <div className="space-y-2">
              {createdResult.matches.slice(0, 3).map((m) => (
                <button
                  key={m.matchedItemId}
                  type="button"
                  onClick={() => onSelectItem(m.matchedItemId)}
                  className="w-full text-left bg-white border border-amber-200 rounded-md p-3 hover:border-[#2563EB] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#142B4A] truncate">
                      {m.matchedItem.title}
                    </span>
                    <span className="text-xs font-semibold text-amber-800 tabular-nums shrink-0">
                      {m.score}% overlap
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {m.reasons.join(' · ')}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6 text-sm text-slate-600">
            No matching {isLost ? 'found' : 'lost'} reports were detected yet. Whenever a matching item is submitted, CampusFind will flag it as a possible match automatically.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectItem(createdResult.item.id)}
            className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
          >
            View Report Details
          </button>
          <button
            type="button"
            onClick={() => onSuccess(createdResult.item)}
            className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#142B4A] text-sm font-semibold cursor-pointer"
          >
            Go to My Reports
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="mb-6 pb-5 border-b border-slate-100">
          <h2 className="text-xl font-bold text-[#142B4A]">
            {editingItem
              ? `Edit ${isLost ? 'Lost' : 'Found'} Report`
              : isLost
                ? 'Report a Lost Belonging'
                : 'Report a Found Belonging'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {isLost
              ? 'Include clear details so students who find your item can recognize and match it quickly.'
              : 'Share where you found the item and upload a photo while avoiding exposing private ID numbers.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="report-title" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                Item Name
              </label>
              <input
                id="report-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isLost ? 'e.g. Navy Blue Canvas Backpack' : 'e.g. Black Leather Wallet'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label htmlFor="report-category" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-date" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                {isLost ? 'Lost Date' : 'Found Date'}
              </label>
              <input
                id="report-date"
                type="date"
                value={eventDate}
                max={today}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="report-location" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                {isLost ? 'Last Seen / Lost Location' : 'Found Location'}
              </label>
              <input
                id="report-location"
                list="campus-location-options"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Select or type campus building"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              />
              <datalist id="campus-location-options">
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="report-desc" className="block text-sm font-medium text-[#142B4A] mb-1.5">
                Description
              </label>
              <textarea
                id="report-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe color, brand, stickers, engravings, or distinguishing marks..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] resize-y"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#142B4A] mb-1.5">
                Item Photo <span className="text-slate-400 font-normal">(optional, JPEG/PNG/WebP up to 4 MB)</span>
              </label>

              {imagePath ? (
                <div className="flex items-center gap-4 p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <img
                    src={imagePath}
                    alt="Uploaded item preview"
                    referrerPolicy="no-referrer"
                    className="w-24 h-20 object-cover rounded-md border border-slate-200 bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#142B4A] truncate">Photo attached</p>
                    <p className="text-xs text-slate-500 mt-0.5">Stored securely on the CampusFind server.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImagePath('')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className="border border-dashed border-slate-300 hover:border-[#2563EB] bg-slate-50/70 hover:bg-blue-50/40 rounded-lg p-6 text-center transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center mx-auto mb-2">
                    {uploading ? (
                      <Upload className="w-5 h-5 text-[#2563EB] animate-bounce" />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-[#2563EB]" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#142B4A]">
                    {uploading ? 'Uploading photo...' : 'Click to upload an image'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    JPEG, PNG, or WebP up to 4 MB
                  </p>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting
                ? 'Submitting...'
                : editingItem
                  ? 'Save Changes'
                  : isLost
                    ? 'Submit Lost Report'
                    : 'Submit Found Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
