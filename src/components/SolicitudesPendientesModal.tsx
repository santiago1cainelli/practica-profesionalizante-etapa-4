import React, { useState } from 'react';
import {
  X,
  UserCheck,
  UserX,
  Clock,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  Mail,
  Phone,
  MapPin,
  CreditCard,
} from 'lucide-react';
import { socios } from '../types';
import { useClub } from '../context/AppProvider';
import { useApi } from '../hooks/useApi';

interface SolicitudesPendientesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SolicitudesPendientesModal: React.FC<SolicitudesPendientesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { socios, actualizarSocio, eliminarSocio, showToast } = useClub();
  const sociosApi = useApi('/socios');
  const [socioSeleccionadoId, setSocioSeleccionadoId] = useState<string | number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  // Filtrar todos los socios con estado PENDIENTE
  const pendientes = socios.filter(
    (s) => (s.estado || '').toUpperCase() === 'PENDIENTE'
  );

  // Seleccionar automáticamente el primero si no hay selección activa
  const socioActivo: (socios & any) | undefined =
    pendientes.find((s) => String(s.id) === String(socioSeleccionadoId)) || pendientes[0];

  const handleAceptar = async (socio: socios & any) => {
    const nombreCompleto =
      socio.nombreCompleto || `${socio.nombre || ''} ${socio.apellido || ''}`.trim();

    setIsProcessing(true);
    try {
      // Construimos el payload estrictamente con las propiedades permitidas por el DTO del backend
      const payloadActualizado: any = {
        nombre: socio.nombre,
        apellido: socio.apellido,
        dni: socio.dni,
        estado: 'ACTIVO',
      };

      // Agregamos los campos opcionales solo si tienen valor definido
      if (socio.email) payloadActualizado.email = socio.email;
      if (socio.telefono) payloadActualizado.telefono = socio.telefono;
      if (socio.direccion) payloadActualizado.direccion = socio.direccion;
      if (socio.localidad) payloadActualizado.localidad = socio.localidad;
      if (socio.zonaCobro !== undefined && socio.zonaCobro !== null) {
        payloadActualizado.zonaCobro = Number(socio.zonaCobro);
      }
      if (socio.fechaNacimiento) {
        payloadActualizado.fechaNacimiento = socio.fechaNacimiento.slice(0, 10);
      }
      if (socio.fechaAlta || socio.fechaIngreso) {
        payloadActualizado.fechaAlta = (socio.fechaAlta || socio.fechaIngreso).slice(0, 10);
      }

      // 1. Actualizar directamente en la base de datos
      await sociosApi.update(socio.id, payloadActualizado);

      // 2. Actualizar el estado en el contexto local de la app (si actualizarSocio requiere el objeto completo en memoria)
      await actualizarSocio({
        ...socio,
        ...payloadActualizado,
      });

      showToast(
        'success',
        'Solicitud aprobada',
        `El socio ${nombreCompleto} ahora tiene estado ACTIVO.`
      );
      setSocioSeleccionadoId(null);
    } catch (error) {
      console.error('Error al actualizar estado del socio:', error);
      showToast(
        'error',
        'Error al aprobar',
        'No se pudo actualizar el estado del socio en la base de datos.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEliminar = async (socio: socios & any) => {
    const nombreCompleto =
      socio.nombreCompleto || `${socio.nombre || ''} ${socio.apellido || ''}`.trim();

    const confirmado = window.confirm(
      `¿Está seguro de rechazar y ELIMINAR definitivamente de la base de datos a ${nombreCompleto} (DNI: ${socio.dni})?`
    );
    if (!confirmado) return;

    setIsProcessing(true);
    try {
      await eliminarSocio(String(socio.id));
      showToast(
        'info',
        'Solicitud eliminada',
        `El registro de ${nombreCompleto} fue eliminado de la base de datos.`
      );
      setSocioSeleccionadoId(null);
    } catch (error) {
      showToast(
        'error',
        'Error al eliminar',
        'No se pudo eliminar el registro de la base de datos.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto backdrop-blur-xs">
      <div className="relative w-full max-w-3xl bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-300">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-[#1A365D] text-white border-b-2 border-amber-500">
          <div className="flex items-center space-x-2">
            <Clock className="w-5 h-5 text-amber-400" />
            <span className="font-bold text-sm tracking-wide">
              SOLICITUDES DE ALTA PENDIENTES ({pendientes.length})
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {pendientes.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
            <h3 className="text-base font-bold text-slate-800">
              No hay solicitudes pendientes
            </h3>
            <p className="text-xs text-slate-500">
              Todos los socios registrados ya fueron procesados.
            </p>
            <div className="pt-4">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[360px]">
            {/* Columna Izquierda: Lista de pendientes */}
            <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 p-3 space-y-2 max-h-[460px] overflow-y-auto">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                Seleccione un solicitante
              </div>
              {pendientes.map((s: any) => {
                const isSelected = String(s.id) === String(socioActivo?.id);
                const nombre =
                  s.nombreCompleto || `${s.nombre || ''} ${s.apellido || ''}`.trim();

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSocioSeleccionadoId(s.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white border-[#1A365D] shadow-xs ring-1 ring-[#1A365D]'
                        : 'bg-white/70 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 truncate">
                        {nombre || 'Sin nombre'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black uppercase shrink-0">
                        PENDIENTE
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      DNI: {s.dni || 'S/D'} • {s.categoria || 'ACTIVO'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Columna Derecha: Formulario de revisión y acción */}
            {socioActivo && (
              <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                        Revisión de Solicitud
                      </span>
                      <h3 className="text-lg font-black text-slate-900 mt-1.5">
                        {socioActivo.nombreCompleto ||
                          `${socioActivo.nombre || ''} ${socioActivo.apellido || ''}`.trim()}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        ID Registro: #{socioActivo.numeroSocio || socioActivo.id}
                      </p>
                    </div>

                    <span className="px-2.5 py-1 rounded-full text-xs font-black uppercase bg-blue-100 text-blue-800">
                      {socioActivo.categoria || 'ACTIVO'}
                    </span>
                  </div>

                  {/* Ficha de datos del solicitante */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        DNI
                      </span>
                      <span className="font-mono font-bold text-slate-800 flex items-center gap-1 mt-0.5">
                        <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                        {socioActivo.dni || 'No especificado'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Fecha de Nacimiento
                      </span>
                      <span className="font-semibold text-slate-800 block mt-0.5">
                        {socioActivo.fechaNacimiento
                          ? socioActivo.fechaNacimiento.slice(0, 10)
                          : 'No especificada'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Correo Electrónico
                      </span>
                      <span className="text-slate-700 flex items-center gap-1 mt-0.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {socioActivo.email || '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Teléfono
                      </span>
                      <span className="text-slate-700 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {socioActivo.telefono || '—'}
                      </span>
                    </div>

                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Domicilio / Localidad
                      </span>
                      <span className="text-slate-700 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {[socioActivo.direccion, socioActivo.localidad]
                          .filter(Boolean)
                          .join(' - ') || 'No especificado'}
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900 flex items-start space-x-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Al <strong>Aceptar</strong>, el socio pasará al estado{' '}
                      <strong>ACTIVO</strong> en el padrón. Al <strong>Eliminar</strong>, se
                      borrará permanentemente de la base de datos.
                    </span>
                  </div>
                </div>

                {/* Botones de Acción */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleEliminar(socioActivo)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-400 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Eliminar de BD</span>
                  </button>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleAceptar(socioActivo)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Aceptar y Activar Socio</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};