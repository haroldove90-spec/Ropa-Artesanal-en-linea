import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  KeyRound,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, markSamplePurgedLocally } from '../lib/api';
import { BRAND_NAME, ROLE_LABELS, type StaffRole } from '../shared/catalogConstants';

interface EmployeeRecord {
  id: number;
  fullName: string;
  username: string;
  role: StaffRole;
  phone: string;
  email?: string | null;
  active: boolean;
  isSample: boolean;
  createdAt: string;
}

interface SystemStatus {
  sampleDataPurged: boolean;
  hasSampleData: boolean;
  totalModels: number;
  totalVariants: number;
  supabaseConfigured: boolean;
  supabaseUrl: string;
}

interface GeneratedCredentialBundle {
  fullName: string;
  username: string;
  password: string;
  role: StaffRole;
  phone: string;
}

interface EmployeesAndSettingsModuleProps {
  onDataPurged?: () => void;
}

export const EmployeesAndSettingsModule: React.FC<EmployeesAndSettingsModuleProps> = ({
  onDataPurged,
}) => {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [sysStatus, setSysStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // New employee form
  const [showNewEmp, setShowNewEmp] = useState(false);
  const [empForm, setEmpForm] = useState({
    fullName: '',
    username: '',
    role: 'ventas' as StaffRole,
    phone: '',
    email: '',
    customPassword: '',
  });

  // Generated credentials modal for WhatsApp sharing
  const [credModal, setCredModal] = useState<GeneratedCredentialBundle | null>(null);
  const [copied, setCopied] = useState(false);

  // Purge sample data modal & optional Supabase config
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purgeAll, setPurgeAll] = useState(false);
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseKey, setSupabaseKey] = useState('');
  const [purging, setPurging] = useState(false);
  const [purgeResultMsg, setPurgeResultMsg] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [empRes, statusRes] = await Promise.all([
        apiFetch<{ employees: EmployeeRecord[] }>('/api/admin/employees'),
        apiFetch<SystemStatus>('/api/system/status'),
      ]);
      setEmployees(empRes.employees);
      setSysStatus(statusRes);
      if (statusRes.supabaseUrl) setSupabaseUrl(statusRes.supabaseUrl);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ employee: EmployeeRecord; generatedPassword: string }>(
        '/api/admin/employees',
        {
          method: 'POST',
          body: JSON.stringify(empForm),
        },
      );
      setShowNewEmp(false);
      setEmpForm({
        fullName: '',
        username: '',
        role: 'ventas',
        phone: '',
        email: '',
        customPassword: '',
      });
      setCredModal({
        fullName: res.employee.fullName,
        username: res.employee.username,
        password: res.generatedPassword,
        role: res.employee.role,
        phone: res.employee.phone,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el empleado.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (emp: EmployeeRecord) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ employee: EmployeeRecord; generatedPassword: string }>(
        `/api/admin/employees/${emp.id}/reset-password`,
        { method: 'POST' },
      );
      setCredModal({
        fullName: res.employee.fullName,
        username: res.employee.username,
        password: res.generatedPassword,
        role: emp.role,
        phone: res.employee.phone,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (emp: EmployeeRecord, role: StaffRole) => {
    await apiFetch(`/api/admin/employees/${emp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    notify(`Rol de ${emp.fullName} actualizado a ${ROLE_LABELS[role]}`);
    await loadAll();
  };

  const handleToggleActive = async (emp: EmployeeRecord) => {
    await apiFetch(`/api/admin/employees/${emp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !emp.active }),
    });
    notify(`${emp.fullName} ${!emp.active ? 'activado' : 'desactivado'}`);
    await loadAll();
  };

  const handleDeleteEmployee = async (id: number) => {
    await apiFetch(`/api/admin/employees/${id}`, { method: 'DELETE' });
    notify('Empleado eliminado');
    await loadAll();
  };

  const buildCredentialMessage = (c: GeneratedCredentialBundle) => {
    const appLink = typeof window !== 'undefined' ? window.location.origin : '';
    return [
      `Hola *${c.fullName}*, aquí tienes tus credenciales de acceso para *${BRAND_NAME}*:`,
      '',
      `• Rol asignado: *${ROLE_LABELS[c.role]}*`,
      `• Usuario: \`${c.username}\``,
      `• Contraseña segura: \`${c.password}\``,
      `• Acceso al sistema: ${appLink}`,
      '',
      `Selecciona la tarjeta *${ROLE_LABELS[c.role]}* al abrir la aplicación e ingresa con estos datos.`,
    ].join('\n');
  };

  const buildWhatsAppCredUrl = (c: GeneratedCredentialBundle) => {
    const digits = c.phone.replace(/\D/g, '');
    const fullPhone = digits.length === 10 ? `52${digits}` : digits;
    return `https://wa.me/${fullPhone}?text=${encodeURIComponent(buildCredentialMessage(c))}`;
  };

  const copyCredentials = async () => {
    if (!credModal) return;
    try {
      await navigator.clipboard.writeText(buildCredentialMessage(credModal));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('No se pudo copiar automáticamente.');
    }
  };

  const handleSaveSupabaseConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/system/supabase-config', {
        method: 'POST',
        body: JSON.stringify({ supabaseUrl, supabaseKey }),
      });
      notify('Configuración de Supabase guardada para sincronización de borrado.');
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handlePurgeSampleData = async () => {
    setPurging(true);
    setPurgeResultMsg(null);
    try {
      const res = await apiFetch<{
        purged: boolean;
        supabaseReport: { attempted: boolean; clearedTables: string[]; errors: string[] };
      }>('/api/system/purge-sample-data', {
        method: 'POST',
        body: JSON.stringify({
          purgeAll,
          supabaseUrl: supabaseUrl || undefined,
          supabaseKey: supabaseKey || undefined,
        }),
      });
      markSamplePurgedLocally();
      const sbSummary = res.supabaseReport.attempted
        ? ` Supabase sincronizado (${res.supabaseReport.clearedTables.length} tablas limpiadas).`
        : '';
      setPurgeResultMsg(
        `Datos de muestra borrados permanentemente del sistema y bloqueados en este navegador.${sbSummary}`,
      );
      setShowPurgeModal(false);
      await loadAll();
      onDataPurged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al borrar los datos de muestra.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-8 pb-20 lg:pb-8">
      {toast && (
        <div className="fixed top-20 right-4 z-50 rounded-lg bg-[#1A1817] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* SECTION 1: MÓDULO DE EMPLEADOS */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold text-[#1A1817]">Empleados y Permisos por Rol</h2>
            <p className="text-sm text-[#5C5550] mt-0.5">
              Registra personal de ventas, almacén o administración, genera credenciales seguras y compártelas directo por WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowNewEmp(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C1D40] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            Registrar empleado
          </button>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Empleado</th>
                  <th className="py-3 px-3 font-semibold">Usuario</th>
                  <th className="py-3 px-3 font-semibold">WhatsApp</th>
                  <th className="py-3 px-3 font-semibold">Rol asignado</th>
                  <th className="py-3 px-3 font-semibold">Estado</th>
                  <th className="py-3 px-4 font-semibold text-right">Credenciales y Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#7D756D]">
                      Cargando personal...
                    </td>
                  </tr>
                ) : employees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#7D756D]">
                      No hay empleados registrados. Registra a tu primer colaborador para emitir sus credenciales.
                    </td>
                  </tr>
                ) : (
                  employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1A1817]">{emp.fullName}</div>
                        {emp.email && <div className="text-[11px] text-[#6E665F]">{emp.email}</div>}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#1A1817]">{emp.username}</td>
                      <td className="py-3 px-3 font-mono text-[#5C5550]">{emp.phone}</td>
                      <td className="py-3 px-3">
                        <select
                          value={emp.role}
                          onChange={(e) => handleRoleChange(emp, e.target.value as StaffRole)}
                          className="rounded-md border border-[#D8D2C8] bg-white px-2 py-1 text-xs font-medium"
                        >
                          <option value="admin">Administrador</option>
                          <option value="almacen">Almacén</option>
                          <option value="ventas">Ventas</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(emp)}
                          className={`text-xs font-semibold cursor-pointer ${
                            emp.active ? 'text-[#1B5E4A]' : 'text-rose-700'
                          }`}
                        >
                          {emp.active ? 'Activo' : 'Suspendido'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleResetPassword(emp)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#1B5E4A]/30 bg-[#1B5E4A]/5 px-2.5 py-1 text-[11px] font-semibold text-[#1B5E4A] hover:bg-[#1B5E4A] hover:text-white cursor-pointer"
                          title="Generar nueva contraseña y compartir por WhatsApp"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Nueva clave / WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmployee(emp.id)}
                          className="p-1.5 text-[#7D756D] hover:text-rose-700 cursor-pointer"
                          title="Eliminar empleado"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 2: BORRADO DE DATOS DE MUESTRA & SUPABASE SYNC */}
      <section className="rounded-xl bg-white border border-[#E6E1D8] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#F0ECE4] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-[#8C1D40]" />
              <h3 className="text-2xl font-semibold text-[#1A1817]">
                Limpieza de Datos de Muestra y Respaldo Externo
              </h3>
            </div>
            <p className="text-sm text-[#5C5550] mt-1 max-w-2xl">
              Elimina definitivamente todos los modelos, variantes, pedidos, clientes, finanzas y empleados de muestra. El navegador y la base de datos recordarán esta acción para no volver a cargar datos de ejemplo nunca más.
            </p>
            {sysStatus && (
              <div className="mt-2.5 text-xs font-medium">
                {sysStatus.sampleDataPurged && !sysStatus.hasSampleData ? (
                  <span className="text-[#1B5E4A] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Datos de muestra eliminados permanentemente · Modo producción limpio
                  </span>
                ) : (
                  <span className="text-amber-700 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Datos de muestra activos ({sysStatus.totalModels} modelos · {sysStatus.totalVariants} variantes)
                  </span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setPurgeAll(false);
              setShowPurgeModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Borrar datos de muestra del sistema
          </button>
        </div>

        {purgeResultMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 font-medium">
            {purgeResultMsg}
          </div>
        )}

        {/* Optional Supabase Remote Purge Configuration */}
        <form onSubmit={handleSaveSupabaseConfig} className="space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-[#1A1817]">
              Conexión Supabase para limpieza sincronizada (Opcional)
            </h4>
            <p className="text-xs text-[#5C5550] mt-0.5">
              Si configuras un proyecto de Supabase adicional, al presionar “Borrar datos de muestra” también se eliminarán los registros marcados como muestra en tus tablas de Supabase.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="url"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://tu-proyecto.supabase.co"
              className="md:col-span-5 rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs font-mono"
            />
            <input
              type="password"
              value={supabaseKey}
              onChange={(e) => setSupabaseKey(e.target.value)}
              placeholder="Supabase Service Role / Anon Key"
              className="md:col-span-5 rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving || !supabaseUrl || !supabaseKey}
              className="md:col-span-2 rounded-lg border border-[#1A1817] bg-[#1A1817] text-white px-3 py-2 text-xs font-semibold hover:bg-[#333] disabled:opacity-45 cursor-pointer"
            >
              Guardar
            </button>
          </div>
        </form>
      </section>

      {/* MODAL: NUEVO EMPLEADO */}
      {showNewEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowNewEmp(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-[#1A1817]">Registrar Nuevo Empleado</h3>
              <button
                type="button"
                onClick={() => setShowNewEmp(false)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateEmployee} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Nombre completo *</label>
                <input
                  type="text"
                  required
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
                  placeholder="Ej. Laura Beatriz Pech"
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Usuario de acceso *</label>
                  <input
                    type="text"
                    required
                    value={empForm.username}
                    onChange={(e) => setEmpForm({ ...empForm, username: e.target.value })}
                    placeholder="laura.ventas"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Rol asignado *</label>
                  <select
                    value={empForm.role}
                    onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as StaffRole })}
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-sm"
                  >
                    <option value="ventas">Ventas</option>
                    <option value="almacen">Almacén</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">WhatsApp (10 dígitos) *</label>
                  <input
                    type="tel"
                    required
                    value={empForm.phone}
                    onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                    placeholder="9991234567"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Correo (opcional)</label>
                  <input
                    type="email"
                    value={empForm.email}
                    onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                    placeholder="correo@empresa.mx"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">
                  Contraseña personalizada (déjalo vacío para generar una clave segura automática)
                </label>
                <input
                  type="text"
                  value={empForm.customPassword}
                  onChange={(e) => setEmpForm({ ...empForm, customPassword: e.target.value })}
                  placeholder="Automática segura (ej. Xy7!kP9#m2)"
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 font-mono text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] cursor-pointer"
              >
                {saving ? 'Creando credenciales...' : 'Crear empleado y generar credenciales'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREDENCIALES GENERADAS PARA COMPARTIR POR WHATSAPP */}
      {credModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setCredModal(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl border border-[#E6E1D8] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[#1B5E4A]" />
                <div>
                  <h3 className="text-xl font-semibold text-[#1A1817]">Credenciales Seguras Listas</h3>
                  <p className="text-xs text-[#5C5550]">
                    Compártelas ahora con {credModal.fullName}; la contraseña se guarda cifrada.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCredModal(null)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E1D8] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5C5550]">Empleado:</span>
                <strong className="text-[#1A1817]">{credModal.fullName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C5550]">Rol:</span>
                <strong className="text-[#8C1D40]">{ROLE_LABELS[credModal.role]}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C5550]">Usuario:</span>
                <strong className="font-mono text-[#1A1817]">{credModal.username}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C5550]">Contraseña:</span>
                <strong className="font-mono text-[#1B5E4A]">{credModal.password}</strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={buildWhatsAppCredUrl(credModal)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E4A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#144738]"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar por WhatsApp
              </a>
              <button
                type="button"
                onClick={copyCredentials}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D2C8] px-4 py-2.5 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#1B5E4A]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar texto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMACIÓN DE BORRADO DE DATOS DE MUESTRA */}
      {showPurgeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => !purging && setShowPurgeModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl border border-[#E6E1D8] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xl font-semibold text-[#1A1817]">
                  ¿Borrar datos de muestra permanentemente?
                </h3>
                <p className="text-xs text-[#5C5550] mt-1 leading-relaxed">
                  Se eliminarán los modelos, variantes, pedidos, clientes, movimientos financieros y empleados de demostración. El navegador bloqueará permanentemente la recarga de muestra y, si Supabase está configurado, también limpiará sus registros.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#3F3A36] bg-[#FAF9F6] p-3 rounded-lg border border-[#E6E1D8] cursor-pointer">
              <input
                type="checkbox"
                checked={purgeAll}
                onChange={(e) => setPurgeAll(e.target.checked)}
              />
              Vaciar también cualquier registro manual creado durante pruebas (dejar base en cero)
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={purging}
                onClick={() => setShowPurgeModal(false)}
                className="rounded-lg border border-[#D8D2C8] px-4 py-2 text-xs font-semibold text-[#3F3A36] hover:bg-[#F3F0EA] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={handlePurgeSampleData}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
              >
                {purging ? 'Eliminando...' : 'Sí, borrar definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
