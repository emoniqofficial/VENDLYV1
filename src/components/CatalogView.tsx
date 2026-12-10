import { useState } from 'react';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CatalogItem, StaffMember, StoreProfile } from '../types/pos';
import { formatCurrency } from '../utils/posMath';
import { CATEGORIES, PRODUCT_IMAGES } from '../utils/seedData';

interface CatalogViewProps {
  store: StoreProfile;
  catalog: CatalogItem[];
  staff: StaffMember[];
  activeStaff: StaffMember;
  managerUnlocked: boolean;
  onUnlockWithPin: (pin: string) => boolean;
  onSaveItem: (item: CatalogItem, isNew: boolean) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const IMAGE_PRESETS = Object.keys(PRODUCT_IMAGES);

export function CatalogView({
  store,
  catalog,
  activeStaff,
  managerUnlocked,
  onUnlockWithPin,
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

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUnlockWithPin(pinInput.trim())) {
      setPinInput('');
      setPinError(null);
    } else {
      setPinError('Invalid Manager PIN. Demo Manager PIN is 9999.');
    }
  };

  const startCreate = () => {
    const nextIdx = catalog.length + 101;
    setEditingItem({
      id: `cat_${Date.now()}`,
      ownerId: store.ownerId,
      sku: `SKU-${nextIdx}`,
      barcode: `890100${nextIdx}`,
      name: '',
      category: 'Pizza',
      description: '',
      price: 12.0,
      stock: 25,
      rating: 5.0,
      imageKey: 'pizza',
      favorite: false,
      active: true,
    });
    setIsNewItem(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    setSaving(true);
    try {
      await onSaveItem(editingItem, isNewItem);
      setEditingItem(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 bg-[#F8FAF9] overflow-y-auto p-6 pb-24 md:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#111827]">
              Product Catalog &amp; Quick Menu
            </h1>
            <p className="text-xs text-[#6B7280]">
              Manage menu items, prices, barcodes, and stock levels (Manager Role Restricted).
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
                  Enter a Manager PIN (Demo: 9999) to add, edit, or delete catalog items.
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

        {/* Item Editor Drawer/Card */}
        {editingItem && canEdit && (
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-[#138B67]/40 p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#111827]">
              {isNewItem ? 'Create New Catalog Item' : `Edit ${editingItem.name}`}
            </h2>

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
                <label htmlFor="cat-item-category" className="block text-xs font-medium text-[#374151] mb-1">
                  Category
                </label>
                <select
                  id="cat-item-category"
                  value={editingItem.category}
                  onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm bg-white"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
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
                <label htmlFor="cat-item-stock" className="block text-xs font-medium text-[#374151] mb-1">
                  Stock Count
                </label>
                <input
                  id="cat-item-stock"
                  type="number"
                  min="0"
                  required
                  value={editingItem.stock}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      stock: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm font-mono tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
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

              <div>
                <label htmlFor="cat-item-preset" className="block text-xs font-medium text-[#374151] mb-1">
                  Photo Preset
                </label>
                <select
                  id="cat-item-preset"
                  value={editingItem.imageKey}
                  onChange={(e) => setEditingItem({ ...editingItem, imageKey: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm bg-white"
                >
                  {IMAGE_PRESETS.map((k) => (
                    <option key={k} value={k}>
                      {k.replace('_', ' ')}
                    </option>
                  ))}
                </select>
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
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-[#DDE5E2] text-xs font-semibold text-[#374151] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#138B67] text-white text-xs font-semibold cursor-pointer"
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
                  <th className="py-3 px-4 font-semibold text-right">Stock</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  {canEdit && <th className="py-3 px-4 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {catalog.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-3 px-4 font-semibold text-[#111827]">{item.name}</td>
                    <td className="py-3 px-4 font-mono text-[#6B7280]">
                      {item.sku} · {item.barcode}
                    </td>
                    <td className="py-3 px-4 text-[#374151]">{item.category}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#138B67] tabular-nums">
                      {formatCurrency(item.price, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{item.stock}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
