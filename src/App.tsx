import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Package,
  ShoppingBag,
  Store,
  Truck,
  UserCheck,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react';
import {
  BRAND_LOGO_URL,
  BRAND_NAME,
  ROLE_LABELS,
  type AppRole,
} from './shared/catalogConstants';
import {
  loadStoredSession,
  saveStoredSession,
  type StaffSession,
} from './lib/api';
import { logOutFirebase } from './lib/firebase';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RoleLanding } from './components/RoleLanding';
import { StorefrontView } from './components/StorefrontView';
import { AdminDashboardModule } from './components/AdminDashboardModule';
import { InventoryModule } from './components/InventoryModule';
import { SalesOrdersModule } from './components/SalesOrdersModule';
import { FinancesModule } from './components/FinancesModule';
import { EmployeesAndSettingsModule } from './components/EmployeesAndSettingsModule';

type ModuleKey =
  | 'dashboard'
  | 'inventario'
  | 'pedidos'
  | 'clientes'
  | 'finanzas'
  | 'empleados'
  | 'tienda_catalogo'
  | 'tienda_carrito'
  | 'tienda_seguimiento';

interface NavItem {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV: Record<AppRole, NavItem[]> = {
  admin: [
    { key: 'dashboard', label: 'Panel y Matriz', shortLabel: 'Panel', icon: BarChart3 },
    { key: 'inventario', label: 'Almacén y Catálogo', shortLabel: 'Almacén', icon: Boxes },
    { key: 'pedidos', label: 'Pedidos', shortLabel: 'Pedidos', icon: Package },
    { key: 'finanzas', label: 'Ingresos y Egresos', shortLabel: 'Finanzas', icon: Wallet },
    { key: 'clientes', label: 'Clientes CRM', shortLabel: 'Clientes', icon: Users },
    { key: 'empleados', label: 'Empleados y Datos', shortLabel: 'Equipo', icon: UserCheck },
    { key: 'tienda_catalogo', label: 'Ver Tienda', shortLabel: 'Tienda', icon: Store },
  ],
  almacen: [
    { key: 'inventario', label: 'Almacén y Catálogo', shortLabel: 'Almacén', icon: Boxes },
    { key: 'pedidos', label: 'Preparar Pedidos', shortLabel: 'Pedidos', icon: Package },
    { key: 'tienda_catalogo', label: 'Ver Tienda', shortLabel: 'Tienda', icon: Store },
  ],
  ventas: [
    { key: 'pedidos', label: 'Pedidos y Ventas', shortLabel: 'Pedidos', icon: Package },
    { key: 'clientes', label: 'Clientes CRM', shortLabel: 'Clientes', icon: Users },
    { key: 'inventario', label: 'Consulta Stock', shortLabel: 'Stock', icon: Boxes },
    { key: 'tienda_catalogo', label: 'Ver Tienda', shortLabel: 'Tienda', icon: Store },
  ],
  cliente: [
    { key: 'tienda_catalogo', label: 'Catálogo', shortLabel: 'Catálogo', icon: Store },
    { key: 'tienda_carrito', label: 'Carrito', shortLabel: 'Carrito', icon: ShoppingBag },
    { key: 'tienda_seguimiento', label: 'Seguir Pedido', shortLabel: 'Rastreo', icon: Truck },
  ],
};

function defaultModuleForRole(role: AppRole): ModuleKey {
  if (role === 'admin') return 'dashboard';
  if (role === 'almacen') return 'inventario';
  if (role === 'ventas') return 'pedidos';
  return 'tienda_catalogo';
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [showSplash, setShowSplash] = useState(true);
  const [splashExiting, setSplashExiting] = useState(false);

  const [activeRole, setActiveRole] = useState<AppRole | null>(null);
  const [session, setSession] = useState<StaffSession | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleKey>('tienda_catalogo');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  // Clean unencapsulated Splash Screen on initial launch
  useEffect(() => {
    const stored = loadStoredSession();
    if (stored) {
      setSession(stored);
    }
    const t1 = setTimeout(() => setSplashExiting(true), 680);
    const t2 = setTimeout(() => setShowSplash(false), 1000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const handleEnterStorefront = () => {
    setActiveRole('cliente');
    setActiveModule('tienda_catalogo');
  };

  const handleStaffAuthenticated = (newSession: StaffSession) => {
    setSession(newSession);
    setActiveRole(newSession.role);
    setActiveModule(defaultModuleForRole(newSession.role));
  };

  const handleSignOut = async () => {
    if (session?.type === 'firebase') {
      try {
        await logOutFirebase();
      } catch {
        // ignore signOut errors
      }
    }
    saveStoredSession(null);
    setSession(null);
    setActiveRole(null);
  };

  // Unencapsulated Splash Screen (no frame/card around logo)
  if (showSplash) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white ${
          splashExiting ? 'splash-exit' : ''
        }`}
      >
        <img
          src={BRAND_LOGO_URL}
          alt={BRAND_NAME}
          className="w-36 h-36 sm:w-44 sm:h-44 object-contain select-none"
          referrerPolicy="no-referrer"
        />
        <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight text-[#1A1817]">
          {BRAND_NAME}
        </h1>
      </div>
    );
  }

  // Role Selector Start Screen (no header, no descriptions)
  if (!activeRole) {
    return (
      <RoleLanding
        onSelectStorefront={handleEnterStorefront}
        onAuthenticated={handleStaffAuthenticated}
      />
    );
  }

  const navItems = ROLE_NAV[activeRole];
  const hasOverflow = navItems.length > 5;
  const mobileBottomItems = hasOverflow ? navItems.slice(0, 4) : navItems;
  const mobileOverflowItems = hasOverflow ? navItems.slice(4) : [];
  const storeSubView: 'catalogo' | 'carrito' | 'seguimiento' =
    activeModule === 'tienda_carrito'
      ? 'carrito'
      : activeModule === 'tienda_seguimiento'
        ? 'seguimiento'
        : 'catalogo';

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      {/* Unified Institutional Header */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E6E1D8] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex items-center justify-center p-2 rounded-lg text-[#5C5550] hover:bg-[#F3F0EA] cursor-pointer shrink-0"
            aria-label="Alternar menú lateral"
          >
            <Menu className="w-5 h-5" />
          </button>

          <img
            src={BRAND_LOGO_URL}
            alt={BRAND_NAME}
            className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />

          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
            <span className="font-display text-lg sm:text-2xl font-semibold text-[#1A1817] leading-tight truncate">
              {BRAND_NAME}
            </span>
            <span className="hidden sm:inline text-[#C5BCAE]" aria-hidden="true">/</span>
            <span className="text-[11px] sm:text-sm font-semibold text-[#8C1D40] leading-tight truncate">
              {ROLE_LABELS[activeRole]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {activeRole === 'cliente' && (
            <button
              type="button"
              onClick={() => setActiveModule('tienda_carrito')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D8] bg-[#FAF9F6] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#1A1817] hover:border-[#8C1D40] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 text-[#8C1D40]" />
              <span className="hidden sm:inline">Carrito</span>
              <span className="tabular-nums font-mono text-[#8C1D40]">({cartCount})</span>
            </button>
          )}

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#3F3A36] hover:bg-[#F3F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </header>

      {/* Main Workspace with Collapsible Desktop Sidebar */}
      <div className="flex-1 flex min-h-0">
        <aside
          className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-[#E6E1D8] transition-all duration-200 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-64'
          }`}
        >
          <nav className="flex-1 p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveModule(item.key)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#8C1D40] text-white'
                      : 'text-[#3F3A36] hover:bg-[#F3F0EA] hover:text-[#1A1817]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="truncate whitespace-nowrap flex-1 text-left">
                      {item.label}
                    </span>
                  )}
                  {!sidebarCollapsed && item.key === 'tienda_carrito' && cartCount > 0 && (
                    <span className="text-xs font-mono tabular-nums">{cartCount}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#E6E1D8] space-y-2">
            {!sidebarCollapsed && session && activeRole !== 'cliente' && (
              <div className="px-2 py-1 text-xs text-[#5C5550] truncate">
                <div className="font-semibold text-[#1A1817] truncate">{session.name}</div>
                <div className="text-[11px] truncate">{session.username || session.email}</div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#E6E1D8] py-2 text-xs font-medium text-[#5C5550] hover:bg-[#F3F0EA] cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>Contraer menú</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Active Module Content Viewport */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] mx-auto w-full">
          {activeModule === 'dashboard' && activeRole === 'admin' && <AdminDashboardModule />}

          {activeModule === 'inventario' && (
            <InventoryModule readOnly={activeRole === 'ventas'} />
          )}

          {activeModule === 'pedidos' && (
            <SalesOrdersModule
              mode="pedidos"
              allowOrderCreation={activeRole === 'admin' || activeRole === 'ventas'}
            />
          )}

          {activeModule === 'clientes' && (
            <SalesOrdersModule mode="clientes" allowOrderCreation={true} />
          )}

          {activeModule === 'finanzas' && activeRole === 'admin' && <FinancesModule />}

          {activeModule === 'empleados' && activeRole === 'admin' && (
            <EmployeesAndSettingsModule />
          )}

          {(activeModule === 'tienda_catalogo' ||
            activeModule === 'tienda_carrito' ||
            activeModule === 'tienda_seguimiento') && (
            <StorefrontView
              activeSubView={storeSubView}
              onChangeSubView={(sub) =>
                setActiveModule(
                  sub === 'carrito'
                    ? 'tienda_carrito'
                    : sub === 'seguimiento'
                      ? 'tienda_seguimiento'
                      : 'tienda_catalogo',
                )
              }
              onCartCountChange={setCartCount}
            />
          )}
        </main>
      </div>

      {/* Mobile & Tablet Overflow Menu Sheet */}
      {showMobileMore && hasOverflow && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/40 flex items-end"
          onClick={() => setShowMobileMore(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-white border-t border-[#E6E1D8] p-4 pb-24 space-y-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-semibold text-[#5C5550] px-2 pb-1">Más módulos</div>
            {mobileOverflowItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveModule(item.key);
                    setShowMobileMore(false);
                  }}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium cursor-pointer ${
                    isActive ? 'bg-[#8C1D40] text-white' : 'text-[#1A1817] hover:bg-[#F3F0EA]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile & Tablet Fixed Bottom Bar */}
      <nav
        aria-label="Navegación principal móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E1D8] px-1 pt-1.5 pb-safe"
      >
        <div
          className="grid gap-0.5"
          style={{
            gridTemplateColumns: `repeat(${mobileBottomItems.length + (hasOverflow ? 1 : 0)}, minmax(0, 1fr))`,
          }}
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveModule(item.key);
                  setShowMobileMore(false);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg min-h-[46px] transition-colors cursor-pointer ${
                  isActive ? 'text-[#8C1D40]' : 'text-[#5C5550]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.key === 'tienda_carrito' && cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#8C1D40] px-1 text-[9px] font-mono text-white">
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-semibold whitespace-nowrap truncate max-w-full px-0.5">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
          {hasOverflow && (
            <button
              type="button"
              onClick={() => setShowMobileMore((v) => !v)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg min-h-[46px] transition-colors cursor-pointer ${
                showMobileMore || mobileOverflowItems.some((m) => m.key === activeModule)
                  ? 'text-[#8C1D40]'
                  : 'text-[#5C5550]'
              }`}
            >
              <Menu className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Más</span>
            </button>
          )}
        </div>
      </nav>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="w-4 h-4" />
          Sin conexión — usando datos en caché local
        </div>
      )}
    </div>
  );
}
