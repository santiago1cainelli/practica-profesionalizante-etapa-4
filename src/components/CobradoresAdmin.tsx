import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Users,
  UserX,
  Plus,
  Search,
  MapPin,
  Mail,
  Edit2,
  Trash2,
  AlertTriangle,
  Percent,
  Calendar,
  ShieldAlert,
  ArrowLeft,
  X,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useClub } from '../context/AppProvider';
import { cobradores } from '../types';
import api from '../api/axios';

export type CobradorData = cobradores & {
  nombreCompleto?: string;
  correo?: string;
  email?: string;
  zona?: number | string;
  zonaAsignada?: number | string;
  comisionPorcentaje?: number;
  activo?: boolean;
  deletedAt?: string | null;
  createdAt?: string;
};

// Helper centralizado para extraer el número de zona de forma segura
const getZonaNumero = (c?: CobradorData | null): number => {
  if (!c) return 0;
  const raw = c.zona ?? c.zonaAsignada ?? 0;
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
};

export const CobradoresAdmin: React.FC = () => {
  const {
    currentUser,
    setActiveTab,
    cobradores: contextCobradores,
    refrescarDatos,
    showToast,
  } = useClub();

  const [cobradoresList, setCobradoresList] = useState<CobradorData[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Carga directa desde la API REST
  const fetchCobradores = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/cobradores');
      const data = res.data?.data || res.data;
      if (Array.isArray(data)) {
        // Filtrar posibles registros con borrado lógico si el backend los envía
        const activos = data.filter((item: CobradorData) => item.activo !== false && !item.deletedAt);
        setCobradoresList(activos);
      }
    } catch (err: any) {
      console.error('Error al cargar cobradores desde la API:', err);
      if (Array.isArray(contextCobradores)) {
        const activosCtx = contextCobradores.filter(
          (item: any) => item.activo !== false && !item.deletedAt
        );
        setCobradoresList(activosCtx);
      }
    } finally {
      setIsLoading(false);
    }
  }, [contextCobradores]);

  useEffect(() => {
    fetchCobradores();
  }, [fetchCobradores]);

  // Filtros y búsqueda
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroZona, setFiltroZona] = useState<string>('TODAS');

  // Estado del modal de alta / modificación
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCobrador, setEditingCobrador] = useState<CobradorData | null>(null);

  // Estado del modal de confirmación de eliminación
  const [cobradorToDelete, setCobradorToDelete] = useState<CobradorData | null>(null);

  // Formulario
  const [formData, setFormData] = useState<{
    nombre: string;
    apellido: string;
    correo: string;
    zona: number;
    comisionPorcentaje: number;
  }>({
    nombre: '',
    apellido: '',
    correo: '',
    zona: 1,
    comisionPorcentaje: 10,
  });

  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

  const getZonaNombreLabel = (zonaNum: number) => {
    switch (Number(zonaNum)) {
      case 1:
        return {
          nombre: 'Zona 1',
          titulo: 'Zona 1 - Centro & Barrio Norte',
          descripcion: 'Circuito urbano central',
        };
      case 2:
        return {
          nombre: 'Zona 2',
          titulo: 'Zona 2 - Sur & Estación',
          descripcion: 'Circuito Barrio Sur y Estación',
        };
      case 3:
        return {
          nombre: 'Zona 3',
          titulo: 'Zona 3 - Este & Costanera',
          descripcion: 'Circuito Zona Este y Costanera',
        };
      default:
        return {
          nombre: `Zona ${zonaNum}`,
          titulo: `Zona ${zonaNum}`,
          descripcion: `Circuito asignado N° ${zonaNum}`,
        };
    }
  };

  const getZonaBadgeColor = (zona: number) => {
    switch (Number(zona)) {
      case 1:
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 2:
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 3:
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  // Zonas ocupadas actualmente (solo zonas domiciliarias válidas 1, 2 y 3)
  const zonasOcupadas = useMemo(() => {
    const map = new Map<number, CobradorData>();
    cobradoresList.forEach((c) => {
      const z = getZonaNumero(c);
      if ([1, 2, 3].includes(z)) {
        map.set(z, c);
      }
    });
    return map;
  }, [cobradoresList]);

  // Filtrado de cobradores para la tabla
  const filteredCobradores = useMemo(() => {
    return cobradoresList.filter((c) => {
      const nombreNorm = `${c.nombre || ''} ${c.apellido || ''}`.trim() || c.nombreCompleto || '';
      const correoNorm = c.correo || c.email || '';
      const zonaNorm = String(getZonaNumero(c));
      const idNorm = String(c.id ?? '');

      const term = searchTerm.toLowerCase().trim();
      const matchSearch =
        !term ||
        nombreNorm.toLowerCase().includes(term) ||
        correoNorm.toLowerCase().includes(term) ||
        zonaNorm.includes(term) ||
        idNorm.includes(term);

      const matchZona = filtroZona === 'TODAS' || zonaNorm === filtroZona;

      return matchSearch && matchZona;
    });
  }, [cobradoresList, searchTerm, filtroZona]);

  // KPIs
  const totalCobradores = cobradoresList.length;
  const zonasCubiertas = zonasOcupadas.size;

  // Apertura de modal en modo Alta
  const handleOpenCreateModal = () => {
    setEditingCobrador(null);

    // Buscar la primera zona libre (priorizando Zona 1, luego 2, luego 3)
    const zonasDisponibles = [1, 2, 3].filter((z) => !zonasOcupadas.has(z));
    const zonaInicial = zonasDisponibles.length > 0 ? zonasDisponibles[0] : 1;

    setFormData({
      nombre: '',
      apellido: '',
      correo: '',
      zona: zonaInicial,
      comisionPorcentaje: 10,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Apertura de modal en modo Edición
  const handleOpenEditModal = (cobrador: CobradorData) => {
    setEditingCobrador(cobrador);
    const comisionNum = Number(cobrador.comisionPorcentaje ?? (cobrador as any).porcentajeComision ?? 10);
    const zonaActual = getZonaNumero(cobrador);

    setFormData({
      nombre: cobrador.nombre || '',
      apellido: cobrador.apellido || '',
      correo: cobrador.correo || cobrador.email || '',
      zona: [1, 2, 3].includes(zonaActual) ? zonaActual : 1,
      comisionPorcentaje: comisionNum > 1 ? comisionNum : Math.round(comisionNum * 100),
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Validación de formulario
  const validateForm = () => {
    const errors: { [key: string]: string } = {};

    if (!formData.nombre.trim()) {
      errors.nombre = 'El nombre es obligatorio';
    }
    if (!formData.apellido.trim()) {
      errors.apellido = 'El apellido es obligatorio';
    }
    if (!formData.correo.trim()) {
      errors.correo = 'El correo electrónico es obligatorio';
    } else if (!/\S+@\S+\.\S+/.test(formData.correo)) {
      errors.correo = 'Formato de correo electrónico inválido';
    }

    const zNum = Number(formData.zona);
    if (![1, 2, 3].includes(zNum)) {
      errors.zona = 'La zona debe ser Zona 1, Zona 2 o Zona 3.';
    } else {
      const cobradorExistenteEnZona = zonasOcupadas.get(zNum);
      if (
        cobradorExistenteEnZona &&
        (!editingCobrador || Number(cobradorExistenteEnZona.id) !== Number(editingCobrador.id))
      ) {
        errors.zona = `La Zona ${zNum} ya está asignada a ${cobradorExistenteEnZona.apellido || ''}, ${cobradorExistenteEnZona.nombre || ''}.`;
      }
    }

    if (
      formData.comisionPorcentaje === undefined ||
      formData.comisionPorcentaje === null ||
      Number.isNaN(formData.comisionPorcentaje)
    ) {
      errors.comisionPorcentaje = 'La comisión es obligatoria';
    } else if (formData.comisionPorcentaje < 0 || formData.comisionPorcentaje > 100) {
      errors.comisionPorcentaje = 'La comisión debe estar entre 0% y 100%';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Envío del formulario
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSaving(true);
    const payload = {
      nombre: formData.nombre.trim(),
      apellido: formData.apellido.trim(),
      correo: formData.correo.trim().toLowerCase(),
      zona: Number(formData.zona),
      comisionPorcentaje: Number(formData.comisionPorcentaje),
    };

    try {
      if (editingCobrador) {
        await api.patch(`/cobradores/${editingCobrador.id}`, payload);
        showToast(
          'success',
          'Cobrador actualizado',
          `Los datos del cobrador ${payload.apellido}, ${payload.nombre} fueron actualizados en la base de datos.`
        );
      } else {
        await api.post('/cobradores', payload);
        showToast(
          'success',
          'Cobrador registrado',
          `El cobrador ${payload.apellido}, ${payload.nombre} fue dado de alta en la base de datos (Zona ${payload.zona}).`
        );
      }

      await fetchCobradores();
      if (refrescarDatos) {
        await refrescarDatos();
      }
      setIsModalOpen(false);
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al persistir el cobrador en el servidor.';
      showToast('error', 'Error en la operación', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsSaving(false);
    }
  };

  // Eliminación de cobrador
  const confirmDelete = async () => {
    if (!cobradorToDelete) return;
    setIsSaving(true);
    try {
      await api.delete(`/cobradores/${cobradorToDelete.id}`);
      showToast(
        'info',
        'Cobrador eliminado',
        `El cobrador ${cobradorToDelete.apellido || cobradorToDelete.nombre} fue eliminado de la base de datos.`
      );
      await fetchCobradores();
      if (refrescarDatos) {
        await refrescarDatos();
      }
      setCobradorToDelete(null);
    } catch (error: any) {
      const msg = error.response?.data?.message || 'No se pudo eliminar el cobrador de la base de datos.';
      showToast('error', 'Error al eliminar', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsSaving(false);
    }
  };

  const formatearFecha = (fechaRaw?: string | Date) => {
    if (!fechaRaw) return 'Reciente';
    try {
      const f = new Date(fechaRaw);
      if (Number.isNaN(f.getTime())) return String(fechaRaw);
      return f.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return 'Reciente';
    }
  };

  if (currentUser?.role !== 'ADMIN') {
    return (
      <div className="bg-white rounded-xl shadow-md border border-red-200 p-8 text-center max-w-2xl mx-auto my-12 animate-in fade-in">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-black text-slate-800 mb-2">Acceso Restringido a Administradores</h2>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          La gestión de Cobradores y asignación de zonas domiciliarias requiere credenciales de nivel <strong>ADMINISTRADOR</strong>.
          Tu usuario actual ({currentUser?.nombreCompleto || currentUser?.email}) tiene rol de{' '}
          <span className="font-semibold text-slate-800">[{currentUser?.role}]</span>.
        </p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() =>
              setActiveTab(
                currentUser?.role === 'PUBLICO'
                  ? 'inicio'
                  : currentUser?.role === 'SOCIO'
                  ? 'portal_socio'
                  : 'dashboard'
              )
            }
            className="flex items-center space-x-2 px-5 py-2.5 bg-[#1A365D] hover:bg-[#142847] text-white text-xs font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a la pantalla principal</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y Acciones */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-lg bg-[#1A365D] text-white flex items-center justify-center shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
                  Gestión de Cobradores BD
                </h1>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 uppercase">
                  Módulo Administrador
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Alta, baja, modificación y asignación de zonas domiciliarias persistidas en la tabla{' '}
                <strong>cobradores</strong> de MySQL
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchCobradores}
            disabled={isLoading}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            title="Recargar cobradores desde la API"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#1A365D]' : ''}`} />
            <span>{isLoading ? 'Cargando...' : 'Recargar API'}</span>
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center justify-center space-x-2 px-4 py-2 bg-[#C53030] hover:bg-[#9B2C2C] text-white text-xs font-bold rounded-lg shadow-sm transition-all transform active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Nuevo Cobrador</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Cobradores en BD</p>
            <p className="text-2xl font-black text-slate-800 mt-1">{totalCobradores}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Nómina registrada en tabla MySQL</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Zonas Asignadas</p>
            <p className="text-2xl font-black text-purple-700 mt-1">{zonasCubiertas} / 3</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Zonas domiciliarias 1, 2 y 3</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <MapPin className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Comisión Estatutaria</p>
            <p className="text-2xl font-black text-amber-600 mt-1">10%</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Por recibo en cobro callejero</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Percent className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre, apellido, correo o ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] focus:border-transparent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center space-x-1.5 text-xs">
            <span className="text-slate-500 font-medium">Zona:</span>
            <select
              value={filtroZona}
              onChange={(e) => setFiltroZona(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1A365D]"
            >
              <option value="TODAS">Todas las Zonas</option>
              <option value="1">Zona 1 (Centro & Barrio Norte)</option>
              <option value="2">Zona 2 (Sur & Estación)</option>
              <option value="3">Zona 3 (Este & Costanera)</option>
            </select>
          </div>

          {(searchTerm || filtroZona !== 'TODAS') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setFiltroZona('TODAS');
              }}
              className="px-2 py-1.5 text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Tabla de Cobradores */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {isLoading && cobradoresList.length === 0 ? (
          <div className="py-16 text-center text-slate-500 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-8 h-8 animate-spin text-[#1A365D]" />
            <p className="text-xs font-semibold">Cargando cobradores desde la base de datos...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3.5 px-4 text-center w-16">ID</th>
                  <th className="py-3.5 px-4">Cobrador (Nombre y Apellido)</th>
                  <th className="py-3.5 px-4">Zona Asignada</th>
                  <th className="py-3.5 px-4">Correo Electrónico</th>
                  <th className="py-3.5 px-4 text-center">% Comisión</th>
                  <th className="py-3.5 px-4">Fecha de Alta</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {filteredCobradores.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <UserX className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold">No se encontraron cobradores en la base de datos.</p>
                      {(searchTerm || filtroZona !== 'TODAS') && (
                        <p className="text-[11px] text-slate-400 mt-1">Prueba quitando los filtros de búsqueda.</p>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredCobradores.map((cobrador) => {
                    const nombreCompletoNorm =
                      `${cobrador.nombre || ''} ${cobrador.apellido || ''}`.trim() ||
                      cobrador.nombreCompleto ||
                      `Cobrador #${cobrador.id}`;
                    const zonaNum = getZonaNumero(cobrador);
                    const zonaInfo = getZonaNombreLabel(zonaNum);
                    const correoNorm = cobrador.correo || cobrador.email || 'Sin correo registrado';
                    const comisionNum = Number(
                      cobrador.comisionPorcentaje ?? (cobrador as any).porcentajeComision ?? 10
                    );
                    const porcentajeVal = comisionNum > 1 ? comisionNum : Math.round(comisionNum * 100);

                    return (
                      <tr key={cobrador.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-center">
                          <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            #{cobrador.id}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-[#1A365D] text-white flex items-center justify-center font-bold text-xs shrink-0">
                              {cobrador.apellido
                                ? cobrador.apellido.charAt(0).toUpperCase()
                                : cobrador.nombre?.charAt(0).toUpperCase() || 'C'}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{nombreCompletoNorm}</p>
                              <p className="text-[11px] text-slate-500">
                                Nombre: <strong>{cobrador.nombre || '-'}</strong> • Apellido:{' '}
                                <strong>{cobrador.apellido || '-'}</strong>
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold border ${getZonaBadgeColor(
                                zonaNum
                              )}`}
                            >
                              {zonaInfo.titulo}
                            </span>
                            <p className="text-[10px] text-slate-500">{zonaInfo.descripcion}</p>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-1.5 text-xs text-slate-700">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono">{correoNorm}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="font-mono font-bold text-slate-800 text-xs px-2.5 py-1 bg-slate-100 border border-slate-200 rounded">
                            {porcentajeVal}%
                          </span>
                        </td>

                        <td className="py-3 px-4 text-slate-500 text-[11px]">
                          <div className="flex items-center space-x-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{formatearFecha(cobrador.createdAt || (cobrador as any).fechaAlta)}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end space-x-1">
                            <button
                              onClick={() => handleOpenEditModal(cobrador)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                              title="Editar datos del cobrador"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setCobradorToDelete(cobrador)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              title="Eliminar cobrador de la base de datos"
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
        )}
      </div>

      {/* Modal de Alta / Modificación de Cobrador */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
            <div className="px-6 py-4 bg-[#1A365D] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-white" />
                <h3 className="font-black text-sm uppercase tracking-wider">
                  {editingCobrador ? `Modificar Cobrador #${editingCobrador.id}` : 'Alta de Nuevo Cobrador'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <p className="text-[11px] text-slate-500 pb-1 border-b border-slate-100">
                Los datos ingresados se guardan directamente en la tabla <strong>cobradores</strong> de MySQL.
              </p>

              {/* Nombre y Apellido */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="ej. Juan"
                    value={formData.nombre}
                    onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] ${
                      formErrors.nombre ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                  {formErrors.nombre && <p className="text-[11px] text-red-600 mt-1">{formErrors.nombre}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Apellido <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="ej. Pérez"
                    value={formData.apellido}
                    onChange={(e) => setFormData({ ...formData, apellido: e.target.value })}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] ${
                      formErrors.apellido ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                  {formErrors.apellido && (
                    <p className="text-[11px] text-red-600 mt-1">{formErrors.apellido}</p>
                  )}
                </div>
              </div>

              {/* Correo Electrónico */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo Electrónico Institucional <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    placeholder="perez.cobrador@elglobo.com.ar"
                    value={formData.correo}
                    onChange={(e) => setFormData({ ...formData, correo: e.target.value })}
                    className={`w-full pl-9 pr-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] ${
                      formErrors.correo ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                </div>
                {formErrors.correo && <p className="text-[11px] text-red-600 mt-1">{formErrors.correo}</p>}
              </div>

              {/* Zona Asignada y Porcentaje Comisión */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Zona Asignada <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={Number(formData.zona)}
                    onChange={(e) => {
                      setFormData({ ...formData, zona: Number(e.target.value) });
                      if (formErrors.zona) {
                        setFormErrors({ ...formErrors, zona: '' });
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] bg-white text-slate-800 ${
                      formErrors.zona ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {[1, 2, 3].map((zOption) => {
                      const ocupante = zonasOcupadas.get(zOption);
                      const esMismoCobrador =
                        editingCobrador && ocupante && Number(ocupante.id) === Number(editingCobrador.id);
                      const estaOcupadaPorOtro = Boolean(ocupante && !esMismoCobrador);
                      const labelZona = getZonaNombreLabel(zOption).titulo;

                      return (
                        <option key={zOption} value={zOption} disabled={estaOcupadaPorOtro}>
                          {labelZona}
                          {estaOcupadaPorOtro
                            ? ` (Ocupada: ${ocupante?.apellido || ocupante?.nombre})`
                            : ' (Disponible)'}
                        </option>
                      );
                    })}
                  </select>
                  {formErrors.zona && <p className="text-[11px] text-red-600 mt-1">{formErrors.zona}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    % Comisión por Cobro <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={formData.comisionPorcentaje}
                      onChange={(e) =>
                        setFormData({ ...formData, comisionPorcentaje: Number(e.target.value) })
                      }
                      className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1A365D] ${
                        formErrors.comisionPorcentaje ? 'border-red-500 bg-red-50' : 'border-slate-300'
                      }`}
                    />
                    <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-slate-400 font-bold">
                      %
                    </span>
                  </div>
                  {formErrors.comisionPorcentaje && (
                    <p className="text-[11px] text-red-600 mt-1">{formErrors.comisionPorcentaje}</p>
                  )}
                </div>
              </div>

              {/* Form Actions */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-[#1A365D] hover:bg-[#142847] disabled:bg-slate-400 text-white text-xs font-bold rounded-lg transition-colors shadow-xs flex items-center space-x-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSaving
                      ? 'Guardando...'
                      : editingCobrador
                      ? 'Guardar Cambios en BD'
                      : 'Confirmar Alta en BD'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Eliminación */}
      {cobradorToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-800 mb-1">¿Eliminar Cobrador de la BD?</h3>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              ¿Estás seguro de que deseas eliminar a{' '}
              <strong>
                {cobradorToDelete.apellido
                  ? `${cobradorToDelete.apellido}, ${cobradorToDelete.nombre}`
                  : cobradorToDelete.nombreCompleto || `Cobrador #${cobradorToDelete.id}`}
              </strong>{' '}
              (Zona {getZonaNumero(cobradorToDelete)})? Esta acción eliminará permanentemente el registro
              de la tabla <code>cobradores</code> de MySQL.
            </p>

            <div className="flex items-center justify-center space-x-3">
              <button
                onClick={() => setCobradorToDelete(null)}
                disabled={isSaving}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                disabled={isSaving}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-400 text-white text-xs font-bold rounded-lg transition-colors shadow-xs flex items-center space-x-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSaving ? 'Eliminando...' : 'Sí, Eliminar de la BD'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};