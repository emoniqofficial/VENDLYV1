import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  ImagePlus,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Star,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CatalogItem,
  DiscountType,
  FulfillmentType,
  PaymentMethod,
  RegisterShift,
  StaffMember,
  StoreProfile,
  TicketLineItem,
} from '../types/pos';
import {
  calculateTicketTotals,
  filterCatalogItems,
  findExactBarcodeOrSkuMatch,
  formatCurrency,
} from '../utils/posMath';
import { PRODUCT_IMAGES } from '../utils/seedData';

interface RegisterWorkspaceProps {
  store: StoreProfile;
  activeShift: RegisterShift;
  activeStaff: StaffMember;
  catalog: CatalogItem[];
  categories: string[];
  ticketItems: TicketLineItem[];
  fulfillmentType: FulfillmentType;
  discountType: DiscountType;
  discountValue: number;
  orderNote: string;
  selectedPaymentMethod: PaymentMethod;
  isSplitMode: boolean;
  onAddItem: (item: CatalogItem) => void;
  onAddCustomItem: (name: string, price: number) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveLine: (itemId: string) => void;
  onClearTicket: () => void;
  onChangeFulfillment: (type: FulfillmentType) => void;
  onChangeDiscount: (type: DiscountType, value: number) => void;
  onChangeOrderNote: (note: string) => void;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onToggleSplitMode: (split: boolean) => void;
  onToggleFavorite: (item: CatalogItem) => void;
  onOpenCheckout: () => void;
}

export function RegisterWorkspace({
  store,
  activeShift,
  activeStaff,
  catalog,
  categories: storeCategories,
  ticketItems,
  fulfillmentType,
  discountType,
  discountValue,
  orderNote,
  selectedPaymentMethod,
  isSplitMode,
  onAddItem,
  onAddCustomItem,
  onUpdateQty,
  onRemoveLine,
  onClearTicket,
  onChangeFulfillment,
  onChangeDiscount,
  onChangeOrderNote,
  onSelectPaymentMethod,
  onToggleSplitMode,
  onToggleFavorite,
  onOpenCheckout,
}: RegisterWorkspaceProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);
  const [showDiscountEditor, setShowDiscountEditor] = useState(false);
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [otherItemName, setOtherItemName] = useState('');
  const [otherItemPrice, setOtherItemPrice] = useState('');
  const [otherFormError, setOtherFormError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const sym = store.currencySymbol || '$';

  const categories = useMemo(() => {
    const ordered: string[] = ['All'];
    for (const cat of storeCategories) {
      if (cat && cat.toLowerCase() !== 'others' && !ordered.includes(cat)) {
        ordered.push(cat);
      }
    }
    ordered.push('Others');
    return ordered;
  }, [storeCategories]);

  useEffect(() => {
    if (selectedCategory !== 'All' && selectedCategory !== 'Favorites' && !categories.includes(selectedCategory)) {
      setSelectedCategory('All');
    }
  }, [categories, selectedCategory]);

  const filteredItems = useMemo(
    () => filterCatalogItems(catalog, selectedCategory, searchQuery),
    [catalog, selectedCategory, searchQuery],
  );

  const totals = useMemo(
    () => calculateTicketTotals(ticketItems, discountType, discountValue, store.taxRate),
    [ticketItems, discountType, discountValue, store.taxRate],
  );

  const handleAddOtherItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = otherItemName.trim();
    if (!cleanName) {
      setOtherFormError('Enter an item name.');
      return;
    }
    const parsedPrice = Number.parseFloat(otherItemPrice);
    if (otherItemPrice.trim() === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setOtherFormError('Enter a valid price (0 or higher).');
      return;
    }
    setOtherFormError(null);
    onAddCustomItem(cleanName, parsedPrice);
    setBarcodeFeedback(`Added ${cleanName} (${formatCurrency(parsedPrice, sym)})`);
    setOtherItemName('');
    setOtherItemPrice('');
    setTimeout(() => setBarcodeFeedback(null), 2200);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match = findExactBarcodeOrSkuMatch(catalog, searchQuery);
    if (match) {
      onAddItem(match);
      setBarcodeFeedback(`Added ${match.name} (${match.sku})`);
      setSearchQuery('');
      setTimeout(() => setBarcodeFeedback(null), 2200);
    } else if (filteredItems.length === 1 && searchQuery.trim().length >= 2) {
      onAddItem(filteredItems[0]);
      setBarcodeFeedback(`Added ${filteredItems[0].name}`);
      setSearchQuery('');
      setTimeout(() => setBarcodeFeedback(null), 2200);
    }
  };

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const resolveImageSrc = (imageKey: string): string | null => {
    if (!imageKey) return null;
    if (
      imageKey.startsWith('data:image/') ||
      imageKey.startsWith('/') ||
      imageKey.startsWith('http')
    ) {
      return imageKey;
    }
    return PRODUCT_IMAGES[imageKey] || null;
  };

  const ticketPanelContent = (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="px-5 pt-5 pb-3 flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-[#111827]">My Order</h2>
          <p className="text-xs text-[#6B7280]">
            {activeShift.registerId} · {activeStaff.name}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNoteEditor((v) => !v)}
            aria-label="Toggle order note"
            title="Order Note"
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              showNoteEditor || orderNote
                ? 'border-[#138B67] bg-[#E8F5F0] text-[#138B67]'
                : 'border-[#E5EAE8] text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <StickyNote className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowDiscountEditor((v) => !v)}
            aria-label="Toggle ticket discount"
            title="Apply Discount"
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              showDiscountEditor || discountValue > 0
                ? 'border-[#138B67] bg-[#E8F5F0] text-[#138B67]'
                : 'border-[#E5EAE8] text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <Tag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClearTicket}
            disabled={ticketItems.length === 0}
            aria-label="Clear current order"
            title="Clear Ticket"
            className="w-8 h-8 rounded-lg border border-[#E5EAE8] flex items-center justify-center text-[#6B7280] hover:text-red-600 hover:border-red-200 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fulfillment Type Selector matching reference (Dine / Pick Up / Delivery) */}
      <div className="px-5 pb-3">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Order fulfillment type">
          {(
            [
              { id: 'dine_in', label: 'Dine' },
              { id: 'pick_up', label: 'Pick Up' },
              { id: 'delivery', label: 'Delivery' },
            ] as const
          ).map((opt) => {
            const active = fulfillmentType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFulfillment(opt.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#138B67] text-white'
                    : 'bg-white border border-[#E5EAE8] text-[#4B5563] hover:border-[#138B67]/50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Order Note / Discount Drawers */}
      {showNoteEditor && (
        <div className="px-5 pb-3">
          <label htmlFor="order-note-input" className="sr-only">
            Order note
          </label>
          <input
            id="order-note-input"
            type="text"
            maxLength={200}
            value={orderNote}
            onChange={(e) => onChangeOrderNote(e.target.value)}
            placeholder="Kitchen or customer note (e.g. Table 4, no onions)"
            className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] bg-[#F8FAF9] text-xs focus:outline-none focus:border-[#138B67]"
          />
        </div>
      )}

      {showDiscountEditor && (
        <div className="px-5 pb-3">
          <div className="p-2.5 rounded-xl bg-[#F8FAF9] border border-[#E5EAE8] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[#E5EAE8] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeDiscount('percent', discountValue)}
                  className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    discountType === 'percent' ? 'bg-[#138B67] text-white' : 'text-[#6B7280]'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDiscount('amount', discountValue)}
                  className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    discountType === 'amount' ? 'bg-[#138B67] text-white' : 'text-[#6B7280]'
                  }`}
                >
                  {sym}
                </button>
              </div>
              <input
                type="number"
                min="0"
                step="0.5"
                aria-label="Discount value"
                value={discountValue || ''}
                onChange={(e) =>
                  onChangeDiscount(discountType, Math.max(0, Number.parseFloat(e.target.value) || 0))
                }
                placeholder="0"
                className="w-24 px-2.5 py-1 rounded-lg border border-[#DDE5E2] bg-white text-xs font-mono text-right tabular-nums focus:outline-none focus:border-[#138B67]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {[5, 10, 15, 20].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onChangeDiscount('percent', pct)}
                  className="flex-1 py-1 rounded-md bg-white border border-[#E5EAE8] text-[11px] font-semibold text-[#374151] hover:border-[#138B67] cursor-pointer"
                >
                  {pct}%
                </button>
              ))}
              <button
                type="button"
                onClick={() => onChangeDiscount('amount', 0)}
                className="px-2 py-1 rounded-md text-[11px] text-[#6B7280] hover:text-red-600 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Line Items */}
      <div className="flex-1 overflow-y-auto px-5 py-1 space-y-2.5">
        {ticketItems.length === 0 ? (
          <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-12 h-12 rounded-2xl bg-[#F3F6F5] text-[#6B7280] flex items-center justify-center mb-3">
              <ScanBarcode className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[#111827]">No items on ticket</p>
            <p className="text-xs text-[#6B7280] mt-1">
              Click any item card or scan a barcode to start ringing up an order.
            </p>
          </div>
        ) : (
          ticketItems.map((line) => {
            const lineImg = resolveImageSrc(line.imageKey);
            return (
            <div
              key={line.itemId}
              className="flex items-center gap-3 p-2.5 rounded-xl border border-[#EEF2F0] bg-white"
            >
              <div className="w-12 h-12 rounded-xl bg-[#F3F6F5] shrink-0 overflow-hidden flex items-center justify-center">
                {lineImg ? (
                  <img
                    src={lineImg}
                    alt={line.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImagePlus className="w-4 h-4 text-[#9CA3AF]" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#111827] truncate">{line.name}</p>
                  <button
                    type="button"
                    onClick={() => onRemoveLine(line.itemId)}
                    aria-label={`Remove ${line.name}`}
                    className="text-[#9CA3AF] hover:text-red-600 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-[#6B7280] truncate">{line.variantLabel}</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#138B67] tabular-nums">
                    {formatCurrency(line.unitPrice * line.qty, sym)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(line.itemId, 1)}
                      aria-label={`Increase ${line.name} quantity`}
                      className="w-6 h-6 rounded-full border border-[#DDE5E2] bg-white hover:bg-[#F3F6F5] flex items-center justify-center text-[#111827] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold font-mono tabular-nums text-[#111827]">
                      {String(line.qty).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(line.itemId, -1)}
                      aria-label={`Decrease ${line.name} quantity`}
                      className="w-6 h-6 rounded-full border border-[#DDE5E2] bg-white hover:bg-[#F3F6F5] flex items-center justify-center text-[#111827] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Bottom Summary & Payment Selector */}
      <div className="p-5 border-t border-[#EEF2F0] bg-white space-y-4">
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-[#6B7280]">
            <span>Items ({totals.itemCount})</span>
            <span className="font-semibold text-[#111827] tabular-nums">
              {formatCurrency(totals.subtotal, sym)}
            </span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex items-center justify-between text-[#6B7280]">
              <span>Discount</span>
              <span className="font-semibold text-[#DC2626] tabular-nums">
                -{formatCurrency(totals.discountAmount, sym)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-[#6B7280]">
            <span>Tax ({(store.taxRate * 100).toFixed(2)}%)</span>
            <span className="font-semibold text-[#111827] tabular-nums">
              {formatCurrency(totals.taxAmount, sym)}
            </span>
          </div>
          <div className="pt-2 border-t border-[#EEF2F0] flex items-center justify-between text-sm">
            <span className="font-bold text-[#111827]">Total Amount</span>
            <span
              data-testid="ticket-total-amount"
              className="font-display font-bold text-base text-[#138B67] tabular-nums"
            >
              {formatCurrency(totals.total, sym)}
            </span>
          </div>
        </div>

        {/* Payments Selector matching reference */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#111827]">Payments</span>
            <button
              type="button"
              onClick={() => onToggleSplitMode(!isSplitMode)}
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                isSplitMode
                  ? 'bg-[#182220] text-white'
                  : 'text-[#138B67] hover:bg-[#E8F5F0]'
              }`}
            >
              {isSplitMode ? 'Split Active' : 'Split Payment'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'cash', label: 'Cash' },
                { id: 'card', label: 'Debit' },
                { id: 'ewallet', label: 'E-Wallet' },
              ] as const
            ).map((pm) => {
              const selected = !isSplitMode && selectedPaymentMethod === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    onToggleSplitMode(false);
                    onSelectPaymentMethod(pm.id);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#182220] text-white'
                      : 'bg-white border border-[#DDE5E2] text-[#374151] hover:border-[#182220]'
                  }`}
                >
                  {pm.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCheckout}
          disabled={ticketItems.length === 0}
          className="w-full py-3 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67]"
        >
          Checkout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
      {/* Center Product Catalog Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8FAF9] overflow-y-auto pb-24 md:pb-6">
        {/* Top Header */}
        <header className="px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#6B7280]">{todayFormatted}</p>
            <div className="flex items-baseline gap-3 flex-wrap">
              <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
                {store.storeName}
              </h1>
              <span className="text-xs text-[#6B7280]">
                {activeShift.registerId} · {activeStaff.name}
              </span>
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="w-full lg:w-80 relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item, SKU, or scan barcode..."
              aria-label="Search products or scan barcode"
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white border border-[#E5EAE8] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#138B67]"
            />
            <button
              type="submit"
              aria-label="Scan barcode or submit search"
              title="Press Enter to add exact barcode/SKU"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#138B67] cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </form>
        </header>

        {barcodeFeedback && (
          <div className="mx-6 mb-3 px-3.5 py-2 rounded-xl bg-[#E8F5F0] border border-[#138B67]/25 text-xs font-semibold text-[#0F6E51]">
            {barcodeFeedback}
          </div>
        )}

        {/* Section Heading & Category Filter Bar */}
        <div className="px-6 pb-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-[#111827]">
              Find The Best Food
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedCategory('Favorites')}
                className={`text-xs font-semibold cursor-pointer ${
                  selectedCategory === 'Favorites'
                    ? 'text-[#138B67] underline underline-offset-4'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Favorites
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-[#138B67] hover:text-[#0F7355] cursor-pointer"
              >
                View All
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Product categories"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#138B67] text-white'
                      : 'bg-white border border-[#E5EAE8] text-[#4B5563] hover:border-[#138B67]/40 hover:text-[#111827]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Column Product Card Grid & Others Unlisted Item Form */}
        <div className="px-6 flex-1 space-y-4">
          {selectedCategory === 'Others' && (
            <form
              onSubmit={handleAddOtherItem}
              aria-label="Add unlisted item"
              className="bg-white rounded-2xl border border-[#EEF2F0] p-5 space-y-4"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-[#111827]">
                  Unlisted Item (Others)
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Add a custom or off-menu item directly to the current order.
                </p>
              </div>

              {otherFormError && (
                <p role="alert" className="text-xs text-red-600">
                  {otherFormError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="others-item-name"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Item Name
                  </label>
                  <input
                    id="others-item-name"
                    type="text"
                    required
                    maxLength={80}
                    value={otherItemName}
                    onChange={(e) => {
                      setOtherItemName(e.target.value);
                      if (otherFormError) setOtherFormError(null);
                    }}
                    placeholder="e.g. Extra Cheese, Special Request"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-sm text-[#111827] focus:outline-none focus:border-[#138B67]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="others-item-price"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Price ({sym})
                  </label>
                  <input
                    id="others-item-price"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={otherItemPrice}
                    onChange={(e) => {
                      setOtherItemPrice(e.target.value);
                      if (otherFormError) setOtherFormError(null);
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-sm font-mono tabular-nums text-[#111827] focus:outline-none focus:border-[#138B67]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add to cart</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {filteredItems.length === 0 ? (
            selectedCategory !== 'Others' && (
              <div className="bg-white rounded-2xl border border-[#EEF2F0] p-10 text-center">
                <p className="text-sm font-semibold text-[#111827]">No matching items found</p>
                <p className="text-xs text-[#6B7280] mt-1 mb-4">
                  Try clearing your search or switching back to All categories.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#138B67] text-white text-xs font-semibold cursor-pointer"
                >
                  Show All Items
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredItems.map((item) => {
                const cardImg = resolveImageSrc(item.imageKey);
                return (
                <article
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#EEF2F0] p-4 flex flex-col justify-between hover:shadow-sm transition-shadow"
                >
                  <div>
                    <div className="relative rounded-xl bg-[#F3F6F5] overflow-hidden mb-3 aspect-[4/3] flex items-center justify-center">
                      {cardImg ? (
                        <img
                          src={cardImg}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1.5 text-[#9CA3AF]">
                          <ImagePlus className="w-7 h-7" />
                          <span className="text-[11px] font-medium">No photo</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item)}
                        aria-label={
                          item.favorite
                            ? `Remove ${item.name} from favorites`
                            : `Add ${item.name} to favorites`
                        }
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 border border-[#E5EAE8] flex items-center justify-center text-[#6B7280] hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            item.favorite ? 'fill-rose-500 text-rose-500' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <h3 className="font-display text-sm font-bold text-[#111827] truncate">
                        {item.name}
                      </h3>
                      <span className="text-sm font-bold text-[#138B67] tabular-nums shrink-0">
                        {formatCurrency(item.price, sym)}
                      </span>
                    </div>

                    <p className="text-xs text-[#6B7280] line-clamp-2 min-h-[32px] mb-2">
                      {item.description}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#111827] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {item.rating.toFixed(1)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddItem(item)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                    >
                      Add to cart
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Desktop Right Ticket Panel */}
      <aside
        aria-label="Current order ticket"
        className="hidden lg:flex w-[340px] xl:w-[368px] shrink-0 border-l border-[#EEF2F0] h-full"
      >
        {ticketPanelContent}
      </aside>

      {/* Mobile Floating Order Drawer Trigger */}
      <div className="lg:hidden fixed bottom-16 inset-x-4 z-30">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="w-full py-3 px-4 rounded-2xl bg-[#138B67] text-white shadow-lg flex items-center justify-between text-sm font-semibold cursor-pointer"
        >
          <span>View Ticket ({totals.itemCount} items)</span>
          <span className="tabular-nums">{formatCurrency(totals.total, sym)}</span>
        </button>
      </div>

      {/* Mobile Ticket Modal Sheet */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-sm bg-white h-full flex flex-col">
            <div className="p-3 border-b border-[#EEF2F0] flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F3F6F5] text-[#111827] cursor-pointer"
              >
                Close Ticket
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{ticketPanelContent}</div>
          </div>
        </div>
      )}
    </div>
  );
}
