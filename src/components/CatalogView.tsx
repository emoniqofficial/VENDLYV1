import { useState } from 'react';
import { FolderPlus, ImagePlus, Lock, Pencil, Plus, Tag, Trash2, Upload, X } from 'lucide-react';
import type { CatalogItem, StaffMember, StoreProfile } from '../types/pos';
import { compressProductPhoto } from '../utils/imageUpload';
import { formatCurrency } from '../utils/posMath';
import { PRODUCT_IMAGES } from '../utils/seedData';

interface CatalogViewProps {
  store: StoreProfile;
  catalog: CatalogItem[];
  categories: string[];
  staff: StaffMember[];
  activeStaff: StaffMember;
  managerUnlocked: boolean;
  onUnlockWithPin: (pin: string) => boolean;
  onAddCategory: (name: string) => string;
  onRemoveCategory: (name: string) => void;
  onSaveItem: (item: CatalogItem, isNew: boolean) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

function resolveCatalogThumb(imageKey: string): string | null {
  if (!imageKey) return null;
  if (
    imageKey.startsWith('data:image/') ||
    imageKey.startsWith('/') ||
    imageKey.startsWith('http')
  ) {
    return imageKey;
  }
  return PRODUCT_IMAGES[imageKey] || null;
}

export function CatalogView({
  store,
  catalog,
  categories,
  activeStaff,
  managerUnlocked,
  onUnlockWithPin,
  onAddCategory,
  onRemoveCategory,
  onSaveItem,
  onDeleteItem,
}: CatalogViewProps) {
  const sym = store.currencySymbol || '$';
  const canEdit = activeStaff.role === 'manager' || managerUnlocked;

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Category manager state
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Inline category creator inside item form
  const [inlineCategoryOpen, setInlineCategoryOpen] = useState(false);
  const [inlineCategoryName, setInlineCategoryName] = useState('');

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUnlockWithPin(pinInput.trim())) {
      setPinInput('');
      setPinError(null);
    } else {
      setPinError('Invalid Manager PIN. Demo Manager PIN is 9999.');
    }
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryError(null);
    const trimmed = newCategoryInput.trim();
    if (!trimmed) {
      setCategoryError('Enter a category name.');
      return;
    }
    if (
      trimmed.toLowerCase() === 'all' ||
      trimmed.toLowerCase() === 'favorites' ||
      trimmed.toLowerCase() === 'uncategorized'
    ) {
      setCategoryError('Choose a category name other than All, Favorites, or Uncategorized.');
      return;
    }
    onAddCategory(trimmed);
    setNewCategoryInput('');
  };

  const handleCreateInlineCategory = () => {
    setFormError(null);
    const trimmed = inlineCategoryName.trim();
    if (!trimmed) {
      setFormError('Enter a new category name before adding.');
      return;
    }
    if (
      trimmed.toLowerCase() === 'all' ||
      trimmed.toLowerCase() === 'favorites' ||
      trimmed.toLowerCase() === 'uncategorized'
    ) {
      setFormError('Choose a category name other than All, Favorites, or Uncategorized.');
      return;
    }
    const created = onAddCategory(trimmed);
    if (created && editingItem) {
      setEditingItem({ ...editingItem, category: created });
    }
    setInlineCategoryName('');
    setInlineCategoryOpen(false);
  };

  const startCreate = () => {
    const nextIdx = catalog.length + 101;
    setFormError(null);
    setInlineCategoryName('');
    setInlineCategoryOpen(categories.length === 0);
    setEditingItem({
      id: `cat_${Date.now()}`,
      ownerId: store.ownerId,
      sku: `SKU-${nextIdx}`,
      barcode: `890100${nextIdx}`,
      name: '',
      category: categories[0] || '',
      description: '',
      price: 12.0,
      stock: 999,
      rating: 5.0,
      imageKey: '',
      favorite: false,
      active: true,
    });
    setIsNewItem(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingItem) return;

    setFormError(null);
    setUploadingPhoto(true);
    try {
      const compressedDataUrl = await compressProductPhoto(file);
      setEditingItem((prev) => (prev ? { ...prev, imageKey: compressedDataUrl } : prev));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process selected photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    if (!editingItem.category.trim()) {
      setFormError('Please select or add a category for this item.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onSaveItem(
        {
          ...editingItem,
          category: editingItem.category.trim(),
          stock: editingItem.stock > 0 ? editingItem.stock : 999,
        },
        isNewItem,
      );
      setEditingItem(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save catalog item.';
      if (msg.includes('Missing or insufficient permissions') && editingItem.imageKey.startsWith('data:image/')) {
        setFormError(
          'Firestore rejected the uploaded photo size under current rules. Please update and publish firestore.rules in Firebase Console, then try again.',
        );
      } else {
        setFormError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = editingItem ? resolveCatalogThumb(editingItem.imageKey) : null;

  return (
    <div className="flex-1 bg-[#F8FAF9] overflow-y-auto p-6 pb-24 md:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#111827]">
              Product Catalog &amp; Quick Menu
            </h1>
            <p className="text-xs text-[#6B7280]">
              Manage categories, menu items, prices, barcodes, and product photos (Manager Role Restricted).
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={startCreate}
              className="px-4 py-2.5 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Menu Item
            </button>
          )}
        </header>

        {!canEdit && (
          <form
            onSubmit={handleUnlock}
            className="bg-white rounded-2xl border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Read-Only Cashier View
                </p>
                <p className="text-xs text-[#6B7280]">
                  Enter a Manager PIN (Demo: 9999) to add, edit, or delete catalog items and categories.
                </p>
                {pinError && <p className="text-xs text-red-600 mt-1">{pinError}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                aria-label="Manager PIN to unlock catalog"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Manager PIN"
                className="w-32 px-3 py-2 rounded-xl border border-[#DDE5E2] font-mono text-xs text-center focus:outline-none focus:border-[#138B67]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#182220] text-white text-xs font-semibold cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </form>
        )}

        {/* Menu Categories Management */}
        <section
          aria-label="Menu Categories"
          className="bg-white rounded-2xl border border-[#EEF2F0] p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#138B67]" />
              <h2 className="font-display text-sm font-bold text-[#111827]">
                Menu Categories
              </h2>
              <span className="text-xs text-[#6B7280]">({categories.length})</span>
            </div>

            {canEdit && (
              <form onSubmit={handleCreateCategory} className="w-full sm:w-auto flex items-center gap-2">
                <label htmlFor="new-category-input" className="sr-only">
                  New category name
                </label>
                <input
                  id="new-category-input"
                  type="text"
                  maxLength={40}
                  value={newCategoryInput}
                  onChange={(e) => {
                    setNewCategoryInput(e.target.value);
                    setCategoryError(null);
                  }}
                  placeholder="Add category (e.g. Drinks)"
                  className="flex-1 min-w-0 sm:w-52 px-3 py-1.5 rounded-xl border border-[#DDE5E2] text-xs focus:outline-none focus:border-[#138B67]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Add Category</span>
                </button>
              </form>
            )}
          </div>

          {categoryError && (
            <p role="alert" className="text-xs text-red-600">
              {categoryError}
            </p>
          )}

          {categories.length === 0 ? (
            <p className="text-xs text-[#6B7280]">
              No categories yet. Add a category above to organize items on the register.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const count = catalog.filter((i) => i.category === cat).length;
                return (
                  <div
                    key={cat}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E5EAE8] bg-[#F8FAF9] text-xs font-medium text-[#111827]"
                  >
                    <span>{cat}</span>
                    <span className="text-[11px] font-mono text-[#6B7280] tabular-nums">{count}</span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onRemoveCategory(cat)}
                        aria-label={`Remove ${cat} category`}
                        title="Remove category"
                        className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Item Editor Drawer/Card */}
        {editingItem && canEdit && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white rounded-2xl border border-[#138B67]/40 p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#111827]">
              {isNewItem ? 'Create New Catalog Item' : `Edit ${editingItem.name}`}
            </h2>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cat-item-name" className="block text-xs font-medium text-[#374151] mb-1">
                  Item Name
                </label>
                <input
                  id="cat-item-name"
                  type="text"
                  required
                  maxLength={80}
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cat-item-category" className="block text-xs font-medium text-[#374151]">
                    Category
                  </label>
                  {categories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setInlineCategoryOpen((v) => !v);
                        setInlineCategoryName('');
                      }}
                      className="text-[11px] font-semibold text-[#138B67] hover:underline cursor-pointer"
                    >
                      {inlineCategoryOpen ? 'Choose existing' : '+ Add Category'}
                    </button>
                  )}
                </div>

                {inlineCategoryOpen ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      id="cat-item-category"
                      type="text"
                      maxLength={40}
                      value={inlineCategoryName}
                      onChange={(e) => setInlineCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateInlineCategory();
                        }
                      }}
                      placeholder="New category name"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineCategory}
                      className="px-3 py-2 rounded-xl bg-[#138B67] text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    id="cat-item-category"
                    value={editingItem.category}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm bg-white"
                  >
                    {categories.length === 0 && <option value="">No categories yet</option>}
                    {editingItem.category &&
                      !categories.includes(editingItem.category) && (
                        <option value={editingItem.category}>
                          {editingItem.category === 'Uncategorized' ? 'Uncategorized' : editingItem.category}
                        </option>
                      )}
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label htmlFor="cat-item-price" className="block text-xs font-medium text-[#374151] mb-1">
                  Price ({sym})
                </label>
                <input
                  id="cat-item-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editingItem.price}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      price: Number.parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="cat-item-sku" className="block text-xs font-medium text-[#374151] mb-1">
                  SKU
                </label>
                <input
                  id="cat-item-sku"
                  type="text"
                  required
                  maxLength={32}
                  value={editingItem.sku}
                  onChange={(e) => setEditingItem({ ...editingItem, sku: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="cat-item-barcode" className="block text-xs font-medium text-[#374151] mb-1">
                  Barcode
                </label>
                <input
                  id="cat-item-barcode"
                  type="text"
                  required
                  maxLength={40}
                  value={editingItem.barcode}
                  onChange={(e) => setEditingItem({ ...editingItem, barcode: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="cat-item-photo" className="block text-xs font-medium text-[#374151] mb-1">
                  Upload Photo
                </label>
                <div className="flex items-center gap-2.5">
                  <div className="w-14 h-10 rounded-xl border border-[#DDE5E2] bg-[#F8FAF9] overflow-hidden flex items-center justify-center shrink-0">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={editingItem.name || 'Product photo preview'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="w-4 h-4 text-[#9CA3AF]" />
                    )}
                  </div>

                  <label
                    htmlFor="cat-item-photo"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] text-xs font-semibold text-[#374151] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#138B67]" />
                    <span>
                      {uploadingPhoto ? 'Processing...' : previewUrl ? 'Change Photo' : 'Upload Photo'}
                    </span>
                  </label>
                  <input
                    id="cat-item-photo"
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="sr-only"
                  />

                  {editingItem.imageKey && (
                    <button
                      type="button"
                      onClick={() => setEditingItem({ ...editingItem, imageKey: '' })}
                      aria-label="Remove product photo"
                      title="Remove photo"
                      className="p-2 rounded-xl border border-[#DDE5E2] text-[#6B7280] hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="cat-item-desc" className="block text-xs font-medium text-[#374151] mb-1">
                  Description
                </label>
                <input
                  id="cat-item-desc"
                  type="text"
                  maxLength={200}
                  value={editingItem.description}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.active}
                  onChange={(e) => setEditingItem({ ...editingItem, active: e.target.checked })}
                  className="accent-[#138B67]"
                />
                Visible on Register
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setFormError(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#DDE5E2] text-xs font-semibold text-[#374151] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingPhoto}
                  className="px-5 py-2 rounded-xl bg-[#138B67] hover:bg-[#0F7355] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Item'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Catalog Table */}
        <div className="bg-white rounded-2xl border border-[#EEF2F0] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAF9] text-[#6B7280] border-b border-[#EEF2F0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Item</th>
                  <th className="py-3 px-4 font-semibold">SKU / Barcode</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold text-right">Price</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  {canEdit && <th className="py-3 px-4 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {catalog.map((item) => {
                  const thumb = resolveCatalogThumb(item.imageKey);
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAF9]">
                      <td className="py-3 px-4 font-semibold text-[#111827]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-7 rounded-lg bg-[#F3F6F5] overflow-hidden flex items-center justify-center shrink-0">
                            {thumb ? (
                              <img src={thumb} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <ImagePlus className="w-3.5 h-3.5 text-[#9CA3AF]" />
                            )}
                          </div>
                          <span>{item.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#6B7280]">
                        {item.sku} · {item.barcode}
                      </td>
                      <td className="py-3 px-4 text-[#374151]">
                        {categories.includes(item.category) ? (
                          item.category
                        ) : (
                          <span className="text-[#9CA3AF]">Uncategorized</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#138B67] tabular-nums">
                        {formatCurrency(item.price, sym)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={item.active ? 'text-[#138B67] font-semibold' : 'text-[#6B7280]'}>
                          {item.active ? 'Active' : 'Hidden'}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setInlineCategoryOpen(false);
                                setInlineCategoryName('');
                                setEditingItem(item);
                                setIsNewItem(false);
                              }}
                              aria-label={`Edit ${item.name}`}
                              className="p-1.5 rounded-lg border border-[#E5EAE8] text-[#374151] hover:text-[#138B67] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteItem(item.id)}
                              aria-label={`Delete ${item.name}`}
                              className="p-1.5 rounded-lg border border-[#E5EAE8] text-[#6B7280] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
