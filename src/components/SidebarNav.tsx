import {
  Clock,
  KeyRound,
  LayoutGrid,
  LogOut,
  Package,
  ReceiptText,
  Settings,
} from 'lucide-react';
import type { ActiveNavView, StaffMember } from '../types/pos';

interface SidebarNavProps {
  activeView: ActiveNavView;
  onSelectView: (view: ActiveNavView) => void;
  activeStaff: StaffMember | null;
  hasOpenShift: boolean;
  onLockTerminal: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: {
  id: ActiveNavView;
  label: string;
  icon: typeof LayoutGrid;
}[] = [
  { id: 'register', label: 'Register', icon: LayoutGrid },
  { id: 'shift', label: 'Shift & Drawer', icon: Clock },
  { id: 'orders', label: 'Orders & Refunds', icon: ReceiptText },
  { id: 'catalog', label: 'Catalog', icon: Package },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function SidebarNav({
  activeView,
  onSelectView,
  activeStaff,
  hasOpenShift,
  onLockTerminal,
  onSignOut,
}: SidebarNavProps) {
  return (
    <>
      {/* Desktop Vertical Rail matching reference layout */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex flex-col items-center justify-between w-[76px] shrink-0 bg-white border-r border-[#EEF2F0] py-5 px-2 select-none"
      >
        <div className="flex flex-col items-center gap-6 w-full">
          {/* VENDLY Brand Emblem */}
          <button
            type="button"
            onClick={() => onSelectView('register')}
            aria-label="VENDLY Register Home"
            title="VENDLY POS"
            className="w-11 h-11 rounded-2xl bg-[#138B67] text-white flex items-center justify-center shadow-sm hover:bg-[#0F7355] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67]"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M5 7h14l-1.5 11.5a1.5 1.5 0 0 1-1.5 1.3H8a1.5 1.5 0 0 1-1.5-1.3L5 7Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M9 7V5.5A3 3 0 0 1 12 2.5a3 3 0 0 1 3 3V7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M9.5 12.5 12 15l3.5-4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <nav aria-label="Workspace sections" className="flex flex-col items-center gap-2 w-full">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  title={item.label}
                  className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67] ${
                    isActive
                      ? 'bg-[#E8F5F0] text-[#138B67]'
                      : 'text-[#6B7280] hover:bg-[#F3F6F5] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 w-full">
          {activeStaff && hasOpenShift && (
            <button
              type="button"
              onClick={onLockTerminal}
              aria-label={`Switch cashier (${activeStaff.name})`}
              title={`Switch Cashier · ${activeStaff.name}`}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-[#F3F6F5] hover:text-[#111827] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67]"
            >
              <KeyRound className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out of store"
            title="Sign Out"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E5EAE8] px-2 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'bg-[#E8F5F0] text-[#138B67]' : 'text-[#6B7280]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="whitespace-nowrap">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
