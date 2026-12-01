import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Grid,
  Search,
  Info,
  Loader2,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { casilleros } from '../types';
import { useClub } from '../context/AppProvider';
import api from '../api/axios';

export type LockerData = casilleros & {
  numero: number;
  socioId?: any;
  socio_id?: number | null;
  socio?: { id: number; nombre?: string; apellido?: string; nombreCompleto?: string; dni?: string } | null;
  costoMensual?: number;
  fechaAlquiler?: string;
};

// ✅ Helper para extraer el ID del socio asignado sin importar cómo lo devuelva MySQL/Backend (objeto, id, o búsqueda en socios)
export const getAssignedSocioId = (locker: LockerData, sociosList?: any[]): number | null => {
  if (!locker) return null;

  // 1. Si socioId es un objeto { id: ... } (relación TypeORM Casillero.socioId)
  if (locker.socioId && typeof locker.socioId === 'object') {
    const id = Number((locker.socioId as any).id);
    if (!isNaN(id) && id > 0) return id;
  }

  // 2. Si socio es un objeto { id: ... }
  if (locker.socio && typeof locker.socio === 'object') {
    const id = Number(locker.socio.id);
    if (!isNaN(id) && id > 0) return id;
  }

  // 3. Si viene como número o string numérico (socioId o socio_id o socioIdId)
  const candidate =
    locker.socioId ??
    (locker as any).socio_id ??
    (locker as any).socioIdId ??
    null;

  if (candidate !== null && candidate !== undefined && typeof candidate !== 'object') {
    const num = Number(candidate);
    if (!isNaN(num) && num > 0) return num;
  }

  // 4. Búsqueda inversa en la lista de socios del club
  if (Array.isArray(sociosList) && sociosList.length > 0) {
    const lockerId = locker.id;
    const lockerNumero = locker.numero;
    const socioMatch = sociosList.find((s: any) => {
      const sLockerId = s.casillero?.id ?? s.casilleroId ?? s.casilleroAsignadoId;
      const sLockerNum = s.casillero?.numero;
      if (lockerId && (sLockerId === lockerId || sLockerNum === lockerId)) return true;
      if (lockerNumero && (sLockerId === lockerNumero || sLockerNum === lockerNumero)) return true;
      return false;
    });
    if (socioMatch && socioMatch.id) {
      return Number(socioMatch.id);
    }
  }

  return null;
};

// ✅ Constante/función: Es 'DISPONIBLE' si no tiene un socioId asignado, y 'OCUPADO' en caso contrario.
export const getLockerEstado = (locker: LockerData, sociosList?: any[]): 'DISPONIBLE' | 'OCUPADO' => {
  return getAssignedSocioId(locker, sociosList) !== null ? 'OCUPADO' : 'DISPONIBLE';
};

export const CasillerosGrid: React.FC = () => {
  const clubContext = useClub() as any;
  const { lockers: contextLockers, socios, refrescarDatos, showToast } = clubContext;

  // ✅ Detección del rol actual para restringir modificaciones al Cobrador y adaptar acciones del Socio
  const currentUser = clubContext.user || clubContext.currentUser || clubContext.usuario || null;
  const rawRol = String(
    currentUser?.rol || currentUser?.role || clubContext.rol || clubContext.role || ''
  ).toUpperCase();
  const isCobrador = rawRol === 'COBRADOR';
  const isSocio = rawRol === 'SOCIO';
  const currentSocioId = currentUser?.socioId ? Number(currentUser.socioId) : null;
  const currentSocio = useMemo(() => {
    if (!isSocio) return null;
    if (currentSocioId) {
      return (
        socios.find((s: any) => Number(s.id) === currentSocioId) || {
          id: currentSocioId,
          nombreCompleto: currentUser?.nombreCompleto || currentUser?.email || 'Socio',
        }
      );
    }
    return socios[0] || null;
  }, [isSocio, currentSocioId, socios, currentUser]);

  // ✅ Estado local sincronizado con la API backend y con fallback al contexto
  const [lockers, setLockers] = useState<LockerData[]>((contextLockers as LockerData[]) || []);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // ✅ Carga directa y fresca de casilleros desde la API backend /casilleros
  const fetchLockers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/casilleros');
      const data = res.data?.data || res.data;
      if (Array.isArray(data)) {
        setLockers(data as LockerData[]);
      }
    } catch (err) {
      console.error('Error cargando casilleros desde la API backend:', err);
      if (Array.isArray(contextLockers) && contextLockers.length > 0) {
        setLockers(contextLockers as LockerData[]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [contextLockers]);

  useEffect(() => {
    fetchLockers();
  }, [fetchLockers]);

  // Sincronizar si el contexto global se actualiza y la lista local está vacía
  useEffect(() => {
    if (Array.isArray(contextLockers) && contextLockers.length > 0 && lockers.length === 0) {
      setLockers(contextLockers as LockerData[]);
    }
  }, [contextLockers, lockers.length]);

  const [selectedLocker, setSelectedLocker] = useState<LockerData | null>(null);
  const [filterEstado, setFilterEstado] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSocioId, setSelectedSocioId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Aranceles de referencia desde BD / API
  const COSTO_CASILLERO_MENSUAL = 2500;

  // Helper para obtener los datos del socio vinculado a un casillero
  const getSocioDelCasillero = useCallback(
    (locker: LockerData) => {
      const assignedId = getAssignedSocioId(locker, socios);
      if (assignedId) {
        const foundInSocios = socios.find((s: any) => Number(s.id) === assignedId);
        if (foundInSocios) return foundInSocios;
      }

      if (locker.socio && typeof locker.socio === 'object') {
        return locker.socio;
      }
      if (locker.socioId && typeof locker.socioId === 'object') {
        return locker.socioId as any;
      }

      return null;
    },
    [socios]
  );

  // IDs de socios que ya tienen un casillero ocupado en la grilla
  const sociosConCasilleroIds = useMemo(() => {
    return new Set(
      lockers
        .map((l) => getAssignedSocioId(l, socios))
        .filter((id): id is number => id !== null)
    );
  }, [lockers, socios]);

  const lockerPropio = useMemo(() => {
    if (!currentSocioId) return null;
    return lockers.find((l) => getAssignedSocioId(l, socios) === currentSocioId) || null;
  }, [lockers, socios, currentSocioId]);

  const socioYaTieneCasillero = Boolean(
    currentSocioId &&
      (sociosConCasilleroIds.has(currentSocioId) ||
        currentSocio?.casilleroAsignadoId ||
        currentSocio?.casillero?.id)
  );

  // Socios disponibles para asignación (sin casillero activo ni en socio ni en casilleros)
  const eligibleSocios = useMemo(() => {
    return socios.filter(
      (s: any) =>
        !s.casilleroAsignadoId &&
        !(s as any).casilleroId &&
        !(s as any).casillero &&
        !sociosConCasilleroIds.has(Number(s.id))
    );
  }, [socios, sociosConCasilleroIds]);

  // Estadísticas en tiempo real usando la información de la API
  const total = lockers.length;
  const disponibles = lockers.filter((l) => getLockerEstado(l, socios) === 'DISPONIBLE').length;
  const ocupados = lockers.filter((l) => getLockerEstado(l, socios) === 'OCUPADO').length;

  const filteredLockers = useMemo(() => {
    return lockers.filter((l) => {
      const estado = getLockerEstado(l, socios);
      const matchesEstado = filterEstado === 'TODOS' || estado === filterEstado;

      const term = searchQuery.toLowerCase().trim();
      if (!term) return matchesEstado;

      const assignedId = getAssignedSocioId(l, socios);
      const socio = getSocioDelCasillero(l);
      const puedeVerDatosSocio = !isSocio || (currentSocioId !== null && assignedId === currentSocioId);
      const socioNombreNorm = puedeVerDatosSocio
        ? (
            (socio as any)?.nombreCompleto ||
            `${socio?.nombre || ''} ${socio?.apellido || ''}`.trim()
          ).toLowerCase()
        : '';
      const socioDniNorm = puedeVerDatosSocio ? String(socio?.dni || '') : '';
      const numStr = String(l.numero ?? l.id ?? '');

      const matchesSearch =
        numStr.includes(term) ||
        socioNombreNorm.includes(term) ||
        socioDniNorm.includes(term);

      return matchesEstado && matchesSearch;
    });
  }, [lockers, socios, filterEstado, searchQuery, getSocioDelCasillero, isSocio, currentSocioId]);

  // ✅ Asignar u ocupar casillero: bloqueado si es Cobrador
  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCobrador) {
      showToast('error', 'Acceso denegado', 'El rol Cobrador solo tiene permisos de consulta.');
      return;
    }
    if (!selectedLocker) return;

    const targetSocioId = isSocio ? currentSocio?.id ?? currentSocioId : selectedSocioId;
    if (!targetSocioId) {
      showToast('error', 'Socio no identificado', 'No se pudo identificar el socio para asignar el casillero.');
      return;
    }

    if (isSocio && socioYaTieneCasillero) {
      showToast(
        'warning',
        'Límite alcanzado',
        'Ya tienes un casillero asignado. Por reglamento solo puedes ocupar un casillero.'
      );
      return;
    }

    const socio = isSocio
      ? currentSocio
      : socios.find((s: any) => String(s.id) === String(targetSocioId));
    if (!socio) {
      showToast('error', 'Socio no encontrado');
      return;
    }

    if (socio.estado === 'SUSPENDIDO' || socio.estado === 'BAJA') {
      showToast(
        'error',
        'Socio inhabilitado',
        'No se puede asignar un casillero a un socio suspendido o dado de baja.'
      );
      return;
    }

    const fechaHoy = new Date().toISOString().split('T')[0];
    const lockerId = selectedLocker.id ?? selectedLocker.numero;
    const costoAnterior = selectedLocker.costoMensual ?? COSTO_CASILLERO_MENSUAL;

    const payload = {
      numero: selectedLocker.numero,
      socioId: Number(socio.id),
      fechaAlquiler: fechaHoy,
      costoMensual: Number(costoAnterior),
    };

    setIsSubmitting(true);
    try {
      await api.patch(`/casilleros/${lockerId}`, payload);
      await fetchLockers();
      if (refrescarDatos) {
        await refrescarDatos();
      }

      showToast(
        'success',
        isSocio ? 'Casillero ocupado' : 'Casillero asignado',
        `Casillero N° ${selectedLocker.numero} asignado a ${socio.nombreCompleto || socio.nombre || 'tu cuenta'}.`
      );
      setSelectedLocker(null);
      setSelectedSocioId('');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'No se pudo actualizar el casillero en el servidor.';
      showToast('error', 'Error al asignar', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ✅ Liberar casillero: permitido para Admin y para el Socio titular del casillero
  const handleRelease = async (locker: LockerData) => {
    if (isCobrador) {
      showToast('error', 'Acceso denegado', 'El rol Cobrador no tiene permisos para liberar casilleros.');
      return;
    }

    const assignedId = getAssignedSocioId(locker, socios);
    const esPropio = isSocio && currentSocioId !== null && assignedId === currentSocioId;

    if (isSocio && !esPropio) {
      showToast('error', 'Acceso denegado', 'Solo puedes liberar el casillero que tienes asignado.');
      return;
    }

    const lockerId = locker.id ?? locker.numero;
    const costoAnterior = locker.costoMensual ?? COSTO_CASILLERO_MENSUAL;

    const payload = {
      numero: locker.numero,
      socioId: null,
      fechaAlquiler: null,
      costoMensual: Number(costoAnterior),
    };

    setIsSubmitting(true);
    try {
      await api.patch(`/casilleros/${lockerId}`, payload);
      await fetchLockers();
      if (refrescarDatos) {
        await refrescarDatos();
      }

      showToast(
        'success',
        'Casillero liberado',
        `El casillero N° ${locker.numero} vuelve a estar disponible.`
      );
      setSelectedLocker(null);
    } catch (error: any) {
      const msg = error.response?.data?.message || 'No se pudo liberar el casillero en el servidor.';
      showToast('error', 'Error al liberar', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Constante `estado` para el casillero seleccionado en el modal
  const selectedLockerEstado = selectedLocker ? getLockerEstado(selectedLocker, socios) : null;
  const selectedLockerSocio = selectedLocker ? getSocioDelCasillero(selectedLocker) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-emerald-600 text-white">
              Infraestructura y Vestuarios BD
            </span>
            {isCobrador && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-amber-100 text-amber-800 border border-amber-300 flex items-center space-x-1">
                <Lock className="w-3 h-3" />
                <span>Solo Consulta</span>
              </span>
            )}
            {isSocio && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-blue-100 text-blue-800 border border-blue-300">
                {lockerPropio
                  ? `Tu Casillero: N° ${lockerPropio.numero ?? lockerPropio.id}`
                  : 'Puedes ocupar 1 casillero disponible'}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A365D] tracking-tight flex items-center space-x-2">
            <Grid className="w-6 h-6 text-[#2B6CB0]" />
            <span>Grilla Interactiva de Casilleros ({total})</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Mapeo en tiempo real de casilleros. Regla estatutaria: 1 casillero por socio. Tarifa: $
            {COSTO_CASILLERO_MENSUAL.toLocaleString('es-AR')}/mes.
          </p>
        </div>

        {/* Legend and Refresh */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={fetchLockers}
            disabled={isLoading}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            title="Recargar estado de casilleros desde la API backend"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#2B6CB0]' : ''}`} />
            <span>{isLoading ? 'Actualizando...' : 'Recargar API'}</span>
          </button>

          <div className="flex items-center space-x-3 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            <div className="flex items-center space-x-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-500 shadow-xs"></span>
              <span className="text-slate-700 font-medium">Disponible ({disponibles})</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <span className="w-3.5 h-3.5 rounded bg-[#1A365D] shadow-xs"></span>
              <span className="text-slate-700 font-medium">Ocupado ({ocupados})</span>
            </div>
            {isSocio && lockerPropio && (
              <div className="flex items-center space-x-1.5">
                <span className="w-3.5 h-3.5 rounded bg-amber-600 shadow-xs"></span>
                <span className="text-slate-700 font-medium">Tuyo</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isSocio ? 'Buscar por N° de casillero...' : 'Buscar por N° de casillero o socio...'}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-xs text-slate-500 font-medium whitespace-nowrap">Filtrar Estado:</span>
          <select
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
          >
            <option value="TODOS">Todos ({total})</option>
            <option value="DISPONIBLE">Disponibles ({disponibles})</option>
            <option value="OCUPADO">Ocupados ({ocupados})</option>
          </select>
        </div>
      </div>

      {/* Visual Cell Matrix */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        {isLoading && lockers.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center space-y-2 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-[#2B6CB0]" />
            <span className="text-xs font-semibold">Cargando estado de casilleros desde la API backend...</span>
          </div>
        ) : filteredLockers.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No se encontraron casilleros cargados o que coincidan con el filtro aplicado.
          </div>
        ) : (
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-2.5">
            {filteredLockers.map((locker) => {
              // ✅ Constante `estado` calculada con soporte para relación y búsqueda en socios
              const estado = getLockerEstado(locker, socios);
              const isOcupado = estado === 'OCUPADO';
              const assignedId = getAssignedSocioId(locker, socios);
              const esPropio = isSocio && currentSocioId !== null && assignedId === currentSocioId;

              const socio = getSocioDelCasillero(locker);
              const nombreSocioNorm =
                !isSocio || esPropio
                  ? (socio as any)?.nombreCompleto ||
                    `${socio?.nombre || ''} ${socio?.apellido || ''}`.trim()
                  : '';
              const numLocker = locker.numero ?? locker.id;

              return (
                <button
                  key={locker.id ?? locker.numero}
                  onClick={() => setSelectedLocker(locker)}
                  className={`group relative flex flex-col items-center justify-center p-2 rounded-lg border transition-all duration-150 aspect-square cursor-pointer ${
                    esPropio
                      ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                      : isOcupado
                      ? 'bg-[#1A365D] text-white border-blue-900 hover:bg-[#2B6CB0]'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                  title={`Casillero N° ${numLocker}: ${esPropio ? 'TU CASILLERO' : estado}${
                    nombreSocioNorm ? ` (${nombreSocioNorm})` : ''
                  }`}
                >
                  <span className="text-xs sm:text-sm font-black tracking-tight">{numLocker}</span>
                  <span className="text-[8px] sm:text-[9px] uppercase font-bold tracking-wider opacity-85 mt-0.5 truncate w-full text-center px-1">
                    {esPropio ? 'Tuyo' : isOcupado ? 'Ocupado' : 'Libre'}
                  </span>

                  <div
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      esPropio ? 'bg-amber-200' : isOcupado ? 'bg-blue-300' : 'bg-emerald-500'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Locker Inspection & Assignment Modal */}
      {selectedLocker && selectedLockerEstado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-3.5 bg-[#1A365D] text-white border-b-2 border-[#C53030]">
              <div className="flex items-center space-x-2">
                <Grid className="w-5 h-5 text-red-400" />
                <span className="font-bold text-sm tracking-wide">
                  CASILLERO N° {selectedLocker.numero ?? selectedLocker.id}
                </span>
              </div>
              <button
                onClick={() => setSelectedLocker(null)}
                className="p-1 text-white/80 hover:text-white rounded cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs sm:text-sm text-slate-800">
              {/* Status Banner */}
              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="font-semibold text-slate-600">Estado Actual:</span>
                <span
                  className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${
                    selectedLockerEstado === 'OCUPADO'
                      ? 'bg-[#1A365D] text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {selectedLockerEstado}
                </span>
              </div>

              {/* Locker is OCUPADO */}
              {selectedLockerEstado === 'OCUPADO' ? (
                (() => {
                  const assignedId = getAssignedSocioId(selectedLocker, socios);
                  const esPropio = isSocio && currentSocioId !== null && assignedId === currentSocioId;

                  if (isSocio && !esPropio) {
                    return (
                      <div className="space-y-3">
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                          Este casillero ya se encuentra <strong>ocupado</strong> por otro socio. Por favor, selecciona un casillero disponible (verde).
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-lg space-y-1">
                        <span className="text-[10px] uppercase font-bold text-blue-800 tracking-wider">
                          {esPropio ? 'Tu Casillero Asignado en BD:' : 'Socio Asignado en BD:'}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900">
                          {(selectedLockerSocio as any)?.nombreCompleto ||
                            `${selectedLockerSocio?.nombre || ''} ${
                              selectedLockerSocio?.apellido || ''
                            }`.trim() ||
                            `Socio ID #${assignedId}`}
                        </h4>
                        <p className="text-xs text-slate-600">
                          DNI: {selectedLockerSocio?.dni || 'N/A'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Asignado el:{' '}
                          {selectedLocker.fechaAlquiler
                            ? String(selectedLocker.fechaAlquiler).slice(0, 10)
                            : (selectedLocker as any).fechaIngreso || 'Activo'}
                        </p>
                        <p className="text-[11px] text-slate-600 font-medium pt-1">
                          Costo mensual incluido en cuota:{' '}
                          <strong>
                            ${Number(selectedLocker.costoMensual || COSTO_CASILLERO_MENSUAL).toLocaleString('es-AR')}
                          </strong>
                        </p>
                      </div>

                      {!isCobrador && (!isSocio || esPropio) ? (
                        <button
                          onClick={() => handleRelease(selectedLocker)}
                          disabled={isSubmitting}
                          className="w-full py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white rounded font-bold text-xs transition-colors shadow-xs cursor-pointer"
                        >
                          {isSubmitting
                            ? 'Procesando...'
                            : isSocio
                            ? 'Liberar Mi Casillero'
                            : 'Liberar Casillero (Dar de Baja Asignación en BD)'}
                        </button>
                      ) : (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded text-[11px] flex items-center space-x-1.5">
                          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Modo solo consulta: el rol Cobrador no puede liberar casilleros.</span>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : isSocio ? (
                /* Locker is DISPONIBLE (Rol Socio: puede ocupar si no tiene otro) */
                !currentSocioId ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded text-xs">
                    Tu usuario no está vinculado a un perfil de socio activo.
                  </div>
                ) : socioYaTieneCasillero ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs space-y-1">
                    <div className="font-bold">Ya tienes un casillero asignado</div>
                    <p>
                      Actualmente ocupas el casillero{' '}
                      <strong>
                        N° {lockerPropio?.numero ?? lockerPropio?.id ?? currentSocio?.casilleroAsignadoId}
                      </strong>
                      . Por reglamento solo se permite 1 casillero por socio.
                    </p>
                  </div>
                ) : currentSocio?.estado === 'SUSPENDIDO' || currentSocio?.estado === 'BAJA' ? (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg text-xs">
                    Tu cuenta se encuentra en estado <strong>{currentSocio.estado}</strong>. Regulariza tu situación en Secretaría para ocupar un casillero.
                  </div>
                ) : (
                  <form onSubmit={handleAssign} className="space-y-3">
                    <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg text-xs text-emerald-950 space-y-1">
                      <div className="font-bold">Casillero disponible para alquiler</div>
                      <p>
                        Titular:{' '}
                        <strong>
                          {currentSocio?.nombreCompleto ||
                            `${currentSocio?.nombre || ''} ${currentSocio?.apellido || ''}`.trim() ||
                            currentUser?.email}
                        </strong>
                      </p>
                      <p>
                        Costo mensual:{' '}
                        <strong>
                          ${Number(selectedLocker.costoMensual || COSTO_CASILLERO_MENSUAL).toLocaleString('es-AR')}
                          /mes
                        </strong>
                      </p>
                    </div>

                    <div className="p-2.5 bg-blue-50 text-blue-900 rounded text-[11px] flex items-start space-x-1.5">
                      <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>
                        Al confirmar, este casillero quedará asignado a tu nombre y se sumarán $
                        {Number(selectedLocker.costoMensual || COSTO_CASILLERO_MENSUAL).toLocaleString('es-AR')} al próximo recibo de cobranza.
                      </span>
                    </div>

                    <div className="flex space-x-2 pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2 bg-[#1A365D] hover:bg-[#2B6CB0] disabled:bg-slate-300 text-white font-bold rounded text-xs transition-colors shadow-xs cursor-pointer"
                      >
                        {isSubmitting
                          ? 'Ocupando casillero...'
                          : `Ocupar Casillero N° ${selectedLocker.numero ?? selectedLocker.id}`}
                      </button>
                    </div>
                  </form>
                )
              ) : !isCobrador ? (
                /* Locker is DISPONIBLE (Rol Admin) */
                <form onSubmit={handleAssign} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Asignar a Socio (Un casillero por socio):
                    </label>
                    <select
                      value={selectedSocioId}
                      onChange={(e) => setSelectedSocioId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
                      required
                    >
                      <option value="">-- Seleccione un socio sin casillero --</option>
                      {eligibleSocios.map((s: any) => {
                        const nombreSocio =
                          s.nombreCompleto || `${s.nombre || ''} ${s.apellido || ''}`.trim();
                        const isMoroso = s.estado === 'SUSPENDIDO';
                        return (
                          <option key={s.id} value={String(s.id)} disabled={isMoroso}>
                            {nombreSocio} (DNI: {s.dni}){' '}
                            {isMoroso ? ' [SUSPENDIDO POR MOROSIDAD]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Quick rule alert */}
                  <div className="p-2.5 bg-blue-50 text-blue-900 rounded text-[11px] flex items-start space-x-1.5">
                    <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>
                      Al asignar este casillero, se sumará automáticamente $
                      {COSTO_CASILLERO_MENSUAL.toLocaleString('es-AR')} al próximo recibo de cobranza del socio.
                    </span>
                  </div>

                  <div className="flex space-x-2 pt-2">
                    <button
                      type="submit"
                      disabled={!selectedSocioId || isSubmitting}
                      className="w-full py-2 bg-[#1A365D] hover:bg-[#2B6CB0] disabled:bg-slate-300 text-white font-bold rounded text-xs transition-colors shadow-xs cursor-pointer"
                    >
                      {isSubmitting ? 'Procesando...' : 'Confirmar Asignación en BD'}
                    </button>
                  </div>
                </form>
              ) : (
                /* Locker is DISPONIBLE (Rol Cobrador: Solo Consulta) */
                <div className="space-y-2.5">
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                    Este casillero se encuentra <strong>disponible</strong> para alquiler ($
                    {Number(selectedLocker.costoMensual || COSTO_CASILLERO_MENSUAL).toLocaleString('es-AR')}
                    /mes).
                  </div>
                  <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded text-[11px] flex items-center space-x-1.5">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Modo solo consulta: el rol Cobrador no puede asignar casilleros.</span>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 text-right">
              <button
                onClick={() => setSelectedLocker(null)}
                className="px-4 py-1.5 bg-slate-300 hover:bg-slate-400 text-slate-800 rounded font-semibold text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};