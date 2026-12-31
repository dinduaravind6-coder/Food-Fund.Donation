import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Lock, Trash2, X } from 'lucide-react';
import type { UpdateFoodInput } from '../context/FoodShareContext';
import { isExpired } from '../lib/format';
import { readFileAsCompressedDataUrl } from '../lib/image';
import {
  ALL_COUNTRY_OPTIONS,
  getCountryName,
  getStateName,
  getStateOptions,
  useDistrictOptions,
} from '../lib/locations';
import { SearchableSelect } from './SearchableSelect';
import type { DietType, FoodCategory, FoodCondition, FoodDonation, FoodUnit } from '../types';

interface EditFoodModalProps {
  donation: FoodDonation | null;
  onClose: () => void;
  onSave: (donation: FoodDonation, input: UpdateFoodInput) => Promise<void>;
}

function findCountryIsoByName(name?: string): string {
  if (!name) return 'IN';
  const target = name.trim().toLowerCase();
  const match = ALL_COUNTRY_OPTIONS.find((c) => c.label.toLowerCase() === target);
  return match?.value || 'IN';
}

function findStateIsoByName(countryIso: string, name?: string): string {
  if (!countryIso || !name) return '';
  const target = name.trim().toLowerCase();
  const opts = getStateOptions(countryIso);
  const match = opts.find((s) => s.label.toLowerCase() === target);
  return match?.value || '';
}

export function EditFoodModal({ donation, onClose, onSave }: EditFoodModalProps) {
  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('Cooked Meals');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<FoodUnit>('Meals / Servings');
  const [dietType, setDietType] = useState<DietType>('Vegetarian');
  const [condition, setCondition] = useState<FoodCondition>('Freshly Prepared');
  const [preparedAt, setPreparedAt] = useState('');
  const [expiryAt, setExpiryAt] = useState('');
  const [notes, setNotes] = useState('');

  const [countryIso, setCountryIso] = useState('IN');
  const [stateIso, setStateIso] = useState('');
  const [stateManual, setStateManual] = useState('');
  const [village, setVillage] = useState('');
  const [mandal, setMandal] = useState('');
  const [district, setDistrict] = useState('');
  const [pincode, setPincode] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageState, setImageState] = useState<string | null | undefined>(undefined);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!donation) return;
    const cIso =
      (donation.countryCode && donation.countryCode.length === 2
        ? donation.countryCode.toUpperCase()
        : '') || findCountryIsoByName(donation.country);
    const sIso = findStateIsoByName(cIso, donation.state);
    setFoodName(donation.foodName);
    setCategory(donation.category);
    setQuantity(String(donation.quantity));
    setUnit(donation.unit);
    setDietType(donation.dietType);
    setCondition(donation.condition);
    setPreparedAt(donation.preparedAt);
    setExpiryAt(donation.expiryAt);
    setNotes(donation.notes || '');
    setCountryIso(cIso);
    setStateIso(sIso);
    setStateManual(sIso ? '' : donation.state || '');
    setVillage(donation.village || '');
    setMandal(donation.mandal || '');
    setDistrict(donation.district || '');
    setPincode(donation.pincode || '');
    setImageState(undefined);
    setImagePreviewUrl(donation.imageDataUrl || '');
    setImageError('');
    setErrorMsg('');
  }, [donation]);

  useEffect(() => {
    if (!donation) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [donation, saving, onClose]);

  const selectedCountryName = useMemo(() => getCountryName(countryIso), [countryIso]);
  const stateOptions = useMemo(() => getStateOptions(countryIso), [countryIso]);
  const selectedStateName =
    stateOptions.length > 0 ? getStateName(countryIso, stateIso) : stateManual.trim();
  const districtOptions = useDistrictOptions(
    stateOptions.length > 0 ? countryIso : '',
    stateOptions.length > 0 ? stateIso : ''
  );

  if (!donation) return null;

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    setImageBusy(true);
    try {
      const result = await readFileAsCompressedDataUrl(file);
      setImageState(result.dataUrl);
      setImagePreviewUrl(result.dataUrl);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleRemoveImage = () => {
    setImageState(null);
    setImagePreviewUrl('');
    setImageError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const qtyNum = Math.floor(Number(quantity));
    if (!foodName.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg('Please enter a valid Food Name and positive Quantity.');
      return;
    }
    if (!expiryAt || isExpired(expiryAt)) {
      setErrorMsg('Expiry time must be in the future.');
      return;
    }
    if (!countryIso || !selectedCountryName) {
      setErrorMsg('Please select a Country.');
      return;
    }
    if (stateOptions.length > 0 && !selectedStateName) {
      setErrorMsg(`Please select a State / Province in ${selectedCountryName}.`);
      return;
    }
    if (!village.trim() || !mandal.trim() || !district.trim()) {
      setErrorMsg('Please enter Village, Mandal, and District.');
      return;
    }
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length < 4 || cleanPin.length > 10) {
      setErrorMsg('Please enter a valid PIN code.');
      return;
    }

    setSaving(true);
    try {
      await onSave(donation, {
        category,
        foodName: foodName.trim(),
        quantity: qtyNum,
        unit,
        dietType,
        condition,
        preparedAt,
        expiryAt,
        notes: notes.trim(),
        country: selectedCountryName,
        state: selectedStateName,
        village: village.trim(),
        mandal: mandal.trim(),
        district: district.trim(),
        pincode: cleanPin,
        imageDataUrl: imageState,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save changes to this food donation.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-food-modal-title"
      onClick={() => !saving && onClose()}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#B9D0EC] rounded-2xl p-6 my-8 flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-food-modal-title" className="text-lg font-bold text-[#0B2545]">
              Edit Food Donation
            </h2>
            <p className="text-xs text-[#4A6587] mt-0.5 tabular-nums">
              Reference {donation.refCode} · Only the owner can edit this listing
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            aria-label="Close edit modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#4A6587] hover:bg-[#ECF4FF] hover:text-[#0B2545] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-[#0B2545]">Food Name *</span>
              <input
                type="text"
                required
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
              >
                <option value="Cooked Meals">Cooked Meals</option>
                <option value="Rice and Grains">Rice and Grains</option>
                <option value="Fruits">Fruits</option>
                <option value="Vegetables">Vegetables</option>
                <option value="Bakery Items">Bakery Items</option>
                <option value="Packaged Food">Packaged Food</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Quantity *</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Unit</span>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as FoodUnit)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-2.5 py-2.5 text-sm text-[#0B2545]"
                >
                  <option value="Meals / Servings">Meals / Servings</option>
                  <option value="Kilograms (kg)">Kilograms (kg)</option>
                  <option value="Packets">Packets</option>
                  <option value="Boxes">Boxes</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Dietary Type</span>
              <select
                value={dietType}
                onChange={(e) => setDietType(e.target.value as DietType)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
              >
                <option value="Vegetarian">Vegetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Vegan">Vegan</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Condition</span>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as FoodCondition)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
              >
                <option value="Freshly Prepared">Freshly Prepared</option>
                <option value="Refrigerated">Refrigerated</option>
                <option value="Sealed / Packaged">Sealed / Packaged</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Prepared Time</span>
              <input
                type="datetime-local"
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Expiry Time *</span>
              <input
                type="datetime-local"
                required
                value={expiryAt}
                onChange={(e) => setExpiryAt(e.target.value)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
              />
            </label>
          </div>

          <div className="border-t border-[#B9D0EC] pt-4 flex flex-col gap-3">
            <h3 className="text-xs font-bold text-[#0B2545]">Pickup Location</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">Country *</span>
                <div
                  className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3 py-2 text-sm text-[#0B2545] flex items-center justify-between gap-2"
                  aria-label="Locked country"
                >
                  <span className="font-medium truncate">
                    {selectedCountryName || countryIso} ({countryIso})
                  </span>
                  <Lock className="w-3.5 h-3.5 text-[#4A6587] shrink-0" aria-hidden="true" />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">State / Province *</span>
                {stateOptions.length > 0 ? (
                  <SearchableSelect
                    options={stateOptions}
                    value={stateIso}
                    onChange={(nextState) => {
                      setStateIso(nextState);
                      setDistrict('');
                    }}
                    placeholder="Select state"
                    searchPlaceholder="Search state..."
                    ariaLabel="State"
                  />
                ) : (
                  <input
                    type="text"
                    value={stateManual}
                    onChange={(e) => setStateManual(e.target.value)}
                    placeholder="Enter state"
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
                  />
                )}
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">District *</span>
                {districtOptions.length > 0 ? (
                  <SearchableSelect
                    options={districtOptions}
                    value={district}
                    onChange={setDistrict}
                    placeholder="Select district"
                    searchPlaceholder="Search district..."
                    ariaLabel="District"
                  />
                ) : (
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Enter district"
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">Village *</span>
                <input
                  type="text"
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">Mandal *</span>
                <input
                  type="text"
                  required
                  value={mandal}
                  onChange={(e) => setMandal(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#0B2545]">PIN Code *</span>
                <input
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0B2545]">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
            />
          </label>

          {/* Optional Food Photo Replacement */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[#0B2545]">Food Image (optional)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleImageChange(e)}
              className="hidden"
            />
            {imagePreviewUrl ? (
              <div className="flex items-center gap-3 p-3 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF]">
                <img
                  src={imagePreviewUrl}
                  alt="Food preview"
                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={imageBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    Replace Image
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FBCFE8] bg-white text-xs font-semibold text-[#F42E79] hover:bg-[#ECF4FF] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-[#8FC0FA] bg-[#F0F7FF] text-xs font-semibold text-[#0B2545] hover:border-[#0F62FE] hover:text-[#0B2545] cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                {imageBusy ? 'Processing image...' : 'Upload Food Photo'}
              </button>
            )}
            {imageError && <p className="text-xs text-[#F42E79]">{imageError}</p>}
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[#F42E79]">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#B9D0EC]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || imageBusy}
              className="px-5 py-2.5 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
