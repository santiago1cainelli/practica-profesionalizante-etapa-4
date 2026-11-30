import React, { useState, useMemo } from 'react';
import { useClub } from '../context/AppProvider';
import { AppUser } from '../context/AppContext';
import { UserRole } from '../types';
import api from '../api/axios';
import {
  ShieldAlert,
  UserPlus,
  Search,
  Edit2,
  Trash2,
  KeyRound,
  UserCheck,
  Shield,
  X,
  AlertTriangle,
  Lock,
} from 'lucide-react';

interface UserFormData {
  id?: string | number;
  email: string;
  password: string;
  role: UserRole;
  socioId: string;
  instructorId: string;
  cobradorId: string;
}

const INITIAL_FORM: UserFormData = {
  email: '',
  password: '',
  role: 'SOCIO',
  socioId: '',
  instructorId: '',
  cobradorId: '',
};

export const UsuariosView: React.FC = () => {
  const club = useClub() as any;
  const {
    currentUser,
    usersList = [],
    socios = [],
    instructores = [],
    cobradores = [],
    refrescarDatos,
    showToast,
  } = club;

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('TODOS');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<UserFormData>(INITIAL_FORM);
  const [formError, setFormError] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // 🔒 BLOQUEO ESTRICTO PARA ROLES DISTINTOS DE ADMIN
  if (!currentUser || currentUser.role !== 'ADMIN') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 max-w-md shadow-sm">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Acceso Restringido</h2>
          <p className="text-sm text-gray-600">
            Esta sección es de uso exclusivo para usuarios con rol{' '}
            <span className="font-semibold text-red-700">ADMINISTRADOR</span>. Tu perfil actual (
            <span className="font-mono font-semibold">{currentUser?.role || 'INVITADO'}</span>) no posee
            permisos para gestionar credenciales del sistema.
          </p>
        </div>
      </div>
    );
  }

  // Helper para extraer el ID vinculado ya sea desde el objeto anidado o el campo plano
  const getEntityId = (user: any, key: 'socio' | 'instructor' | 'cobrador'): string => {
    const idField = `${key}Id`;
    const rawId = user?.[key]?.id ?? user?.[idField];
    return rawId !== undefined && rawId !== null ? String(rawId) : '';
  };

  // Obtener nombre y apellido de la entidad vinculada (Socio, Instructor o Cobrador)
  const getLinkedEntityLabel = (user: any): string => {
    if (user.role === 'ADMIN') return 'Administración Central';

    if (user.role === 'SOCIO') {
      const socioId = getEntityId(user, 'socio');
      const s =
        user.socio ||
        (socioId ? socios.find((item: any) => String(item.id) === socioId) : null);
      if (s && (s.nombre || s.apellido)) {
        return `${s.nombre || ''} ${s.apellido || ''}`.trim();
      }
      return socioId ? `Socio ID #${socioId}` : 'Sin entidad vinculada';
    }

    if (user.role === 'INSTRUCTOR') {
      const instructorId = getEntityId(user, 'instructor');
      const i =
        user.instructor ||
        (instructorId ? instructores.find((item: any) => String(item.id) === instructorId) : null);
      if (i && (i.nombre || i.apellido)) {
        return `${i.nombre || ''} ${i.apellido || ''}`.trim();
      }
      return instructorId ? `Instructor ID #${instructorId}` : 'Sin entidad vinculada';
    }

    if (user.role === 'COBRADOR') {
      const cobradorId = getEntityId(user, 'cobrador');
      const c =
        user.cobrador ||
        (cobradorId ? cobradores.find((item: any) => String(item.id) === cobradorId) : null);
      if (c && (c.nombre || c.apellido)) {
        return `${c.nombre || ''} ${c.apellido || ''}`.trim();
      }
      return cobradorId ? `Cobrador ID #${cobradorId}` : 'Sin entidad vinculada';
    }

    return 'Sin entidad vinculada';
  };

  // Entidades disponibles (excluyendo las ya asignadas a otros usuarios por UNIQUE constraint)
  const availableSocios = useMemo(() => {
    const usedIds = new Set(
      usersList
        .filter((u: any) => getEntityId(u, 'socio') && String(u.id) !== String(formData.id))
        .map((u: any) => getEntityId(u, 'socio'))
    );
    return socios.filter((s: any) => !usedIds.has(String(s.id)));
  }, [socios, usersList, formData.id]);

  const availableInstructores = useMemo(() => {
    const usedIds = new Set(
      usersList
        .filter((u: any) => getEntityId(u, 'instructor') && String(u.id) !== String(formData.id))
        .map((u: any) => getEntityId(u, 'instructor'))
    );
    return instructores.filter((i: any) => !usedIds.has(String(i.id)));
  }, [instructores, usersList, formData.id]);

  const availableCobradores = useMemo(() => {
    const usedIds = new Set(
      usersList
        .filter((u: any) => getEntityId(u, 'cobrador') && String(u.id) !== String(formData.id))
        .map((u: any) => getEntityId(u, 'cobrador'))
    );
    return cobradores.filter((c: any) => !usedIds.has(String(c.id)));
  }, [cobradores, usersList, formData.id]);

  const handleOpenEdit = (user: any) => {
    setIsEditing(true);
    setFormError('');

    const socioId = getEntityId(user, 'socio');
    const instructorId = getEntityId(user, 'instructor');
    const cobradorId = getEntityId(user, 'cobrador');

    let resolvedEmail = user.email;
    if (user.role === 'SOCIO' && socioId) {
      const s = user.socio || socios.find((item: any) => String(item.id) === socioId);
      if (s?.email) resolvedEmail = s.email;
    } else if (user.role === 'INSTRUCTOR' && instructorId) {
      const i = user.instructor || instructores.find((item: any) => String(item.id) === instructorId);
      if (i?.email) resolvedEmail = i.email;
    } else if (user.role === 'COBRADOR' && cobradorId) {
      const c = user.cobrador || cobradores.find((item: any) => String(item.id) === cobradorId);
      if (c?.correo || c?.email) resolvedEmail = c.correo || c.email || resolvedEmail;
    }

    setFormData({
      id: user.id,
      email: resolvedEmail,
      password: '',
      role: user.role,
      socioId,
      instructorId,
      cobradorId,
    });
    setIsModalOpen(true);
  };

// Filtrado de usuarios
  const filteredUsers = useMemo(() => {
    return usersList.filter((u: AppUser) => {
      const linkedLabel = getLinkedEntityLabel(u).toLowerCase();
      const matchesSearch =
        (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        linkedLabel.includes(searchTerm.toLowerCase());
      const matchesRole = roleFilter === 'TODOS' || u.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [usersList, searchTerm, roleFilter, socios, instructores, cobradores]);

  // Handlers de Modal
  const handleOpenCreate = () => {
    setIsEditing(false);
    setFormError('');
    setFormData(INITIAL_FORM);
    setIsModalOpen(true);
  };

  // Predefinir automáticamente el email al seleccionar Socio, Instructor o Cobrador
  const handleEntitySelect = (field: 'socioId' | 'instructorId' | 'cobradorId', value: string) => {
    let predefinedEmail = '';
    if (value) {
      if (field === 'socioId') {
        const s = socios.find((item: any) => String(item.id) === value);
        predefinedEmail = s?.email || '';
      } else if (field === 'instructorId') {
        const i = instructores.find((item: any) => String(item.id) === value);
        predefinedEmail = i?.email || '';
      } else if (field === 'cobradorId') {
        const c = cobradores.find((item: any) => String(item.id) === value);
        predefinedEmail = c?.correo || c?.email || '';
      }
    }

    setFormData((prev) => ({
      ...prev,
      [field]: value,
      email: predefinedEmail,
    }));
  };

  // Helper para formatear fecha evitando desfase UTC
  const formatFechaAlta = (fecha?: string) => {
    if (!fecha) return new Date().toLocaleDateString('es-AR');
    if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      const [year, month, day] = fecha.split('-');
      return `${day}/${month}/${year}`;
    }
    return new Date(fecha).toLocaleDateString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
    });
  };

  const buildCleanPayload = (editing: boolean) => {
    const payload: Record<string, any> = {
      email: formData.email.trim().toLowerCase(),
      role: formData.role,
    };

    if (formData.password.trim()) {
      payload.password = formData.password.trim();
    }

    if (editing) {
      payload.socioId = formData.role === 'SOCIO' && formData.socioId ? Number(formData.socioId) : null;
      payload.instructorId =
        formData.role === 'INSTRUCTOR' && formData.instructorId
          ? Number(formData.instructorId)
          : null;
      payload.cobradorId =
        formData.role === 'COBRADOR' && formData.cobradorId ? Number(formData.cobradorId) : null;
    } else {
      if (formData.role === 'SOCIO' && formData.socioId) {
        payload.socioId = Number(formData.socioId);
      }
      if (formData.role === 'INSTRUCTOR' && formData.instructorId) {
        payload.instructorId = Number(formData.instructorId);
      }
      if (formData.role === 'COBRADOR' && formData.cobradorId) {
        payload.cobradorId = Number(formData.cobradorId);
      }
    }

    return payload;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (formData.role === 'SOCIO' && !formData.socioId) {
      setFormError('Debes seleccionar un Socio para vincular esta cuenta.');
      return;
    }
    if (formData.role === 'INSTRUCTOR' && !formData.instructorId) {
      setFormError('Debes seleccionar un Instructor para vincular esta cuenta.');
      return;
    }
    if (formData.role === 'COBRADOR' && !formData.cobradorId) {
      setFormError('Debes seleccionar un Cobrador para vincular esta cuenta.');
      return;
    }

    if (!formData.email.trim()) {
      setFormError(
        'El correo electrónico es obligatorio (asegúrate de que la entidad seleccionada tenga email).'
      );
      return;
    }

    if (!isEditing && !formData.password.trim()) {
      setFormError('La contraseña es obligatoria para crear un nuevo usuario.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = buildCleanPayload(isEditing);

      if (isEditing && formData.id) {
        try {
          // 1. Intentar primero con PATCH /users/:id (estándar de useApi.js)
          await api.patch(`/users/${formData.id}`, payload);
        } catch (patchErr: any) {
          // 2. Si el backend responde 404 (Cannot PATCH /api/users/:id), probar con PUT /users/:id
          if (patchErr?.response?.status === 404) {
            await api.put(`/users/${formData.id}`, payload);
          } else {
            throw patchErr;
          }
        }
        showToast?.('success', 'Usuario actualizado', `Se actualizaron los datos de ${payload.email}.`);
      } else {
        if (typeof club.agregarUsuario === 'function') {
          const ok = await club.agregarUsuario(payload);
          if (!ok) return;
        } else {
          await api.post('/users', payload);
          showToast?.(
            'success',
            'Usuario creado',
            `Usuario ${payload.email} guardado en la base de datos.`
          );
        }
      }

      if (typeof refrescarDatos === 'function') {
        await refrescarDatos();
      }

      setIsModalOpen(false);
      setFormData(INITIAL_FORM);
    } catch (error: any) {
      console.error('Error al guardar usuario:', error);
      if (error?.response?.status === 404) {
        const msg =
          'El servidor backend no tiene habilitada la ruta de edición (PATCH o PUT /api/users/:id). Agrega @Patch(":id") en UsersController.';
        setFormError(msg);
        showToast?.('error', 'Endpoint no disponible en Backend', msg);
      } else {
        const rawMsg =
          error?.response?.data?.message ||
          error?.message ||
          'No se pudo guardar el usuario en la base de datos.';
        const formattedMsg = Array.isArray(rawMsg) ? rawMsg.join(' • ') : String(rawMsg);
        setFormError(formattedMsg);
        showToast?.('error', 'Error al guardar usuario', formattedMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (user: AppUser) => {
    if (String(user.id) === String(currentUser.id)) return;
    if (!window.confirm(`¿Seguro que deseas eliminar permanentemente el usuario "${user.email}"?`)) {
      return;
    }

    try {
      if (typeof club.eliminarUsuario === 'function') {
        await club.eliminarUsuario(user.id!);
      } else {
        await api.delete(`/users/${user.id}`);
        showToast?.('info', 'Usuario eliminado', `Se eliminó la cuenta ${user.email}.`);
      }
      if (typeof refrescarDatos === 'function') {
        await refrescarDatos();
      }
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'No se pudo eliminar el usuario.';
      showToast?.('error', 'Error al eliminar', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'COBRADOR':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'INSTRUCTOR':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'SOCIO':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // El correo es editable solo si el rol es ADMIN (ya que no depende de Socio, Instructor o Cobrador)
  const isEmailLocked = formData.role !== 'ADMIN';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-indigo-600" />
            <h1 className="text-2xl font-bold text-gray-900">Gestión de Usuarios y Accesos</h1>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Administración de cuentas del sistema, roles de seguridad y vinculación con perfiles del club.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm rounded-lg transition-colors shadow-sm cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo Usuario
        </button>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por email o persona vinculada..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
        >
          <option value="TODOS">Todos los Roles</option>
          <option value="ADMIN">ADMIN</option>
          <option value="COBRADOR">COBRADOR</option>
          <option value="INSTRUCTOR">INSTRUCTOR</option>
          <option value="SOCIO">SOCIO</option>
        </select>
      </div>

      {/* Tabla de Usuarios */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <th className="py-3.5 px-4">ID</th>
                <th className="py-3.5 px-4">Email / Credencial</th>
                <th className="py-3.5 px-4">Rol</th>
                <th className="py-3.5 px-4">Perfil Vinculado</th>
                <th className="py-3.5 px-4">Fecha Alta</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-sm">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-500">
                    No se encontraron usuarios con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user: AppUser) => {
                  const isSelf = String(user.id) === String(currentUser.id);

                  return (
                    <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-gray-500">#{user.id}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-gray-900 flex items-center gap-2">
                          {user.email}
                          {isSelf && (
                            <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-semibold">
                              Tú
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getRoleBadge(
                            user.role
                          )}`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-gray-700">
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-gray-400 shrink-0" />
                          <span>{getLinkedEntityLabel(user)}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 text-xs">
                        {user.createdAt
                            ? new Date(user.createdAt).toLocaleDateString('es-AR', {
                                timeZone: 'America/Argentina/Buenos_Aires',
                            })
                            : new Date().toLocaleDateString('es-AR')}
                        </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(user)}
                            className="p-1.5 text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            title="Editar usuario"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(user)}
                            disabled={isSelf}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isSelf
                                ? 'text-gray-300 cursor-not-allowed'
                                : 'text-gray-600 hover:text-red-600 hover:bg-red-50 cursor-pointer'
                            }`}
                            title={isSelf ? 'No puedes eliminarte a ti mismo' : 'Eliminar usuario'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear / Editar Usuario */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-gray-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-bold text-gray-900">
                {isEditing ? `Editar Usuario #${formData.id}` : 'Registrar Nuevo Usuario'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Rol */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Rol del Sistema *
                </label>
                <select
                  required
                  value={formData.role}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      role: e.target.value as UserRole,
                      email: '',
                      socioId: '',
                      instructorId: '',
                      cobradorId: '',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                >
                  <option value="SOCIO">SOCIO (Acceso a Portal del Socio)</option>
                  <option value="INSTRUCTOR">INSTRUCTOR (Toma de asistencia)</option>
                  <option value="COBRADOR">COBRADOR (Cobranza y rendiciones)</option>
                  <option value="ADMIN">ADMIN (Control total del club)</option>
                </select>
              </div>

              {/* Vinculación condicional según el rol */}
              {formData.role === 'SOCIO' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Vincular con Socio *
                  </label>
                  <select
                    required
                    value={formData.socioId}
                    onChange={(e) => handleEntitySelect('socioId', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="">-- Seleccionar Socio sin cuenta --</option>
                    {availableSocios.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        #{s.id} - {s.nombre} {s.apellido} (DNI: {s.dni})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formData.role === 'INSTRUCTOR' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Vincular con Instructor *
                  </label>
                  <select
                    required
                    value={formData.instructorId}
                    onChange={(e) => handleEntitySelect('instructorId', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="">-- Seleccionar Instructor sin cuenta --</option>
                    {availableInstructores.map((i: any) => (
                      <option key={i.id} value={i.id}>
                        {i.nombre} {i.apellido} ({i.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formData.role === 'COBRADOR' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Vincular con Cobrador *
                  </label>
                  <select
                    required
                    value={formData.cobradorId}
                    onChange={(e) => handleEntitySelect('cobradorId', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="">-- Seleccionar Cobrador sin cuenta --</option>
                    {availableCobradores.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} {c.apellido} - Zona {c.zona}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Email (Predefinido y bloqueado cuando hay entidad vinculada) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    {isEmailLocked && <Lock className="w-3.5 h-3.5 text-gray-400" />}
                    Correo Electrónico (Login) *
                  </span>
                </label>
                <input
                  type="email"
                  required
                  readOnly={isEmailLocked}
                  disabled={isEmailLocked}
                  placeholder={
                    isEmailLocked
                      ? 'Se asigna automáticamente al elegir el perfil'
                      : 'admin@elglobo.com.ar'
                  }
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className={`w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none ${
                    isEmailLocked
                      ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                      : 'bg-white focus:ring-2 focus:ring-indigo-500'
                  }`}
                />
                {isEmailLocked && (
                  <p className="text-xs text-gray-500 mt-1">
                    Predefinido automáticamente según el correo registrado del{' '}
                    {formData.role.toLowerCase()}.
                  </p>
                )}
              </div>

              {/* Password */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-gray-400" />
                    {isEditing ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}
                  </span>
                </label>
                <input
                  type="password"
                  required={!isEditing}
                  minLength={6}
                  placeholder={
                    isEditing
                      ? 'Dejar en blanco para mantener la contraseña actual'
                      : 'Mínimo 6 caracteres'
                  }
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              {/* Botones */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? 'Guardando...'
                    : isEditing
                    ? 'Guardar Cambios'
                    : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};