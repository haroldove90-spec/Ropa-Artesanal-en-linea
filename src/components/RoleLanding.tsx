import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, X } from 'lucide-react';
import {
  BRAND_LOGO_URL,
  BRAND_NAME,
  ROLE_LABELS,
  type AppRole,
  type StaffRole,
} from '../shared/catalogConstants';
import { apiFetch, saveStoredSession, type StaffSession } from '../lib/api';
import { signInWithGoogle } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface RoleLandingProps {
  onSelectStorefront: () => void;
  onAuthenticated: (session: StaffSession) => void;
}

const ROLE_CARDS: Array<{ id: AppRole; label: string }> = [
  { id: 'admin', label: 'Administrador' },
  { id: 'almacen', label: 'Almacén' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'cliente', label: 'Tienda en Línea' },
];

export const RoleLanding: React.FC<RoleLandingProps> = ({
  onSelectStorefront,
  onAuthenticated,
}) => {
  const [selectedRole, setSelectedRole] = useState<StaffRole | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCardClick = (role: AppRole) => {
    if (role === 'cliente') {
      onSelectStorefront();
      return;
    }
    setError(null);
    setUsername('');
    setPassword('');
    setSelectedRole(role);
  };

  const handleEmployeeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ token: string; staff: StaffSession }>('/api/auth/employee-login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (res.staff.role !== selectedRole && res.staff.role !== 'admin') {
        setError(`Tu cuenta tiene permiso de ${ROLE_LABELS[res.staff.role]}. Selecciona ese rol para ingresar.`);
        setLoading(false);
        return;
      }
      const session: StaffSession = {
        ...res.staff,
        role: res.staff.role === 'admin' ? selectedRole : res.staff.role,
        token: res.token,
      };
      saveStoredSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!selectedRole) return;
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ role: selectedRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo iniciar con Google.');
      const session: StaffSession = data.staff;
      saveStoredSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inicio con Google cancelado o no disponible.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAccess = async () => {
    if (!selectedRole) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ token: string; staff: StaffSession }>('/api/auth/demo-access', {
        method: 'POST',
        body: JSON.stringify({ role: selectedRole }),
      });
      const session: StaffSession = { ...res.staff, token: res.token };
      saveStoredSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo acceder.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl flex flex-col items-center">
        {/* Unencapsulated system logo */}
        <img
          src={BRAND_LOGO_URL}
          alt={BRAND_NAME}
          className="w-28 h-28 sm:w-36 sm:h-36 object-contain mix-blend-multiply select-none"
          referrerPolicy="no-referrer"
        />
        <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#1A1817]">
          {BRAND_NAME}
        </h1>

        {/* Clean Role Selector Grid: 2 columns on mobile, 4 columns on desktop, no header, no descriptions */}
        <div className="mt-10 w-full grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {ROLE_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => handleCardClick(card.id)}
              className="group flex flex-col items-center justify-center gap-4 rounded-xl bg-white border border-[#E6E1D8] px-4 py-8 sm:py-10 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#8C1D40] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C1D40] cursor-pointer"
            >
              <img
                src={BRAND_LOGO_URL}
                alt=""
                aria-hidden="true"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105"
                referrerPolicy="no-referrer"
              />
              <span className="text-base sm:text-lg font-semibold text-[#1A1817] group-hover:text-[#8C1D40] transition-colors whitespace-nowrap">
                {card.label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-8">
          <PWAInstallButton />
        </div>
      </div>

      {/* Staff Authentication Modal */}
      {selectedRole && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => !loading && setSelectedRole(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 sm:p-7 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_LOGO_URL}
                  alt={BRAND_NAME}
                  className="w-10 h-10 object-contain mix-blend-multiply"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h2 className="text-2xl font-semibold text-[#1A1817] leading-tight">
                    Acceso {ROLE_LABELS[selectedRole]}
                  </h2>
                  <p className="text-xs text-[#5C5550] mt-0.5">
                    Ingresa con tus credenciales asignadas o cuenta Google
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRole(null)}
                className="p-1.5 rounded-lg text-[#5C5550] hover:bg-[#F3F0EA] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleEmployeeLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1.5">
                  Usuario de empleado
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8C837A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      selectedRole === 'admin'
                        ? 'ej. admin.merida'
                        : selectedRole === 'almacen'
                          ? 'ej. almacen.taller'
                          : 'ej. ventas.boutique'
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white pl-9 pr-3 py-2.5 text-sm text-[#1A1817] focus:border-[#8C1D40] focus:outline-none focus:ring-2 focus:ring-[#8C1D40]/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8C837A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white pl-9 pr-10 py-2.5 text-sm text-[#1A1817] focus:border-[#8C1D40] focus:outline-none focus:ring-2 focus:ring-[#8C1D40]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C5550] hover:text-[#1A1817] cursor-pointer"
                    aria-label="Mostrar contraseña"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Verificando...' : 'Ingresar con credenciales'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E6E1D8]" />
              <span className="text-xs text-[#7D756D]">o continuar con</span>
              <div className="h-px flex-1 bg-[#E6E1D8]" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] transition-colors disabled:opacity-60 cursor-pointer"
              >
                Cuenta Google
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleQuickAccess}
                className="w-full rounded-lg border border-[#1B5E4A]/30 bg-[#1B5E4A]/5 px-3.5 py-2.5 text-xs font-semibold text-[#1B5E4A] hover:bg-[#1B5E4A] hover:text-white transition-colors disabled:opacity-60 cursor-pointer"
              >
                Acceso directo
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
