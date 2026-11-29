import React, { useState } from 'react';
import { X, UserPlus, Users, AlertCircle } from 'lucide-react';
import { socios, RolGrupoFamiliar } from '../types';
import { useClub } from '../context/AppProvider'; // ✅ Todos los imports agrupados al inicio
import api from '../api/axios';
import titularCardBg from '../assets/images/titular_card_bg_1789672816138.jpg';

export interface FamiliarItem {
  id?: number | string;
  nombre?: string;
  apellido?: string;
  nombreCompleto?: string;
  dni?: string;
  parentesco?: 'CONYUGE' | 'HIJO' | 'HIJA' | RolGrupoFamiliar;
  fechaNacimiento?: string;
  edad?: number;
}

export type SocioConFamiliares = socios & {
  nombreCompleto?: string;
  numeroSocio?: number;
  familiares?: FamiliarItem[];
};

interface FamiliarModalProps {
  socio: SocioConFamiliares | null;
  onClose: () => void;
}

// ✅ Helper reutilizable para calcular la edad exacta
const calcularEdad = (fechaNacimiento: string): number => {
  const hoy = new Date();
  const nac = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) {
    edad--;
  }
  return Math.max(0, edad);
};

export const FamiliarModal: React.FC<FamiliarModalProps> = ({ socio, onClose }) => {
  const { socios: sociosList, refrescarDatos, showToast } = useClub();

  const [selectedSocioId, setSelectedSocioId] = useState('');
  const [parentesco, setParentesco] = useState<'CONYUGE' | 'HIJO' | 'HIJA'>('HIJO');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!socio) return null;

  // ✅ Obtenemos la versión más reciente del socio desde el contexto para reflejar cambios en vivo
  const socioActual =
    (sociosList.find((s) => String(s.id) === String(socio.id)) as SocioConFamiliares) || socio;

  const nombreTitularNorm =
    socioActual.nombreCompleto || `${socioActual.nombre || ''} ${socioActual.apellido || ''}`.trim();
  const numeroSocioNorm = socioActual.numeroSocio || socioActual.id;
  const familiaresArr = socioActual.familiares || [];
  const grupoFamiliarId = socioActual.grupoFamiliarId ?? (socioActual as any).grupoFamiliar?.id;
  const rolGrupoFamiliar = socioActual.rolGrupoFamiliar;

  const sociosSinGrupo = sociosList.filter((s) => {
    if (String(s.id) === String(socioActual.id)) return false;
    const gId = s.grupoFamiliarId ?? (s as any).grupoFamiliar?.id;
    if (gId) return false;
    if (s.estado === 'BAJA') return false;
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedSocioId) {
      setErrorMsg('Debe seleccionar un socio sin grupo familiar.');
      return;
    }

    const familiarSocio = sociosSinGrupo.find((s) => String(s.id) === String(selectedSocioId));
    if (!familiarSocio) {
      setErrorMsg('El socio seleccionado ya no está disponible.');
      return;
    }

    // Validar edad para hijos (< 18 años)
    const edad = familiarSocio.fechaNacimiento
      ? calcularEdad(String(familiarSocio.fechaNacimiento).slice(0, 10))
      : Number(familiarSocio.edad ?? 0);
    if ((parentesco === 'HIJO' || parentesco === 'HIJA') && edad >= 18) {
      setErrorMsg(
        'Regla Plan Familiar: Los hijos mayores de 18 años deben registrarse como socios activos individuales.'
      );
      return;
    }

    const rolFamiliar: RolGrupoFamiliar = parentesco === 'HIJA' ? 'HIJO' : parentesco;

    setIsSubmitting(true);
    try {
      await api.post('/grupos-familiares/vincular', {
        socioBaseId: Number(socioActual.id),
        familiarId: Number(familiarSocio.id),
        rolFamiliar,
      });
      await refrescarDatos();
      const nomFam =
        familiarSocio.nombreCompleto ||
        `${familiarSocio.nombre || ''} ${familiarSocio.apellido || ''}`.trim();
      showToast('success', 'Familiar vinculado', `${nomFam} fue incorporado al grupo familiar.`);
      setSelectedSocioId('');
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'No se pudo vincular al socio en la base de datos.';
      setErrorMsg(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async (familiarId: string | number) => {
    if (!grupoFamiliarId) return;
    setErrorMsg('');
    try {
      await api.delete(`/grupos-familiares/${grupoFamiliarId}/integrantes/${Number(familiarId)}`);
      await refrescarDatos();
      showToast('info', 'Familiar desvinculado', 'El socio volvió a la modalidad de cuota individual.');
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'No se pudo desvincular al familiar de la BD.';
      setErrorMsg(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-[#1A365D] text-white border-b-2 border-[#C53030]">
          <div className="flex items-center space-x-2">
            <Users className="w-5 h-5 text-red-400" />
            <span className="font-bold text-sm tracking-wide">
              PLAN GRUPO FAMILIAR — SOCIO N° {numeroSocioNorm}
            </span>
          </div>
          <button onClick={onClose} className="p-1 text-white/80 hover:text-white rounded cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-xs sm:text-sm text-slate-800">
          {/* Titular info */}
          <div className="relative overflow-hidden rounded-xl border border-blue-200 bg-slate-900 text-white p-4 flex justify-between items-center shadow-md">
            <div className="absolute inset-0 z-0 pointer-events-none">
              <img
                src={titularCardBg}
                alt="Fondo titular"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center opacity-30"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#1A365D] via-[#1A365D]/90 to-slate-900/90" />
            </div>
            <div className="relative z-10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-red-300 flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block" />
                <span>
                  {grupoFamiliarId
                    ? `Grupo Familiar #${grupoFamiliarId}${rolGrupoFamiliar ? ` • ${rolGrupoFamiliar}` : ''}`
                    : 'Titular del Plan Familiar'}
                </span>
              </span>
              <h4 className="font-bold text-white text-base mt-0.5">{nombreTitularNorm}</h4>
              <p className="text-slate-200 text-xs mt-0.5">
                DNI: {socioActual.dni} • Categoría:{' '}
                <strong className="text-amber-300">{socioActual.categoria}</strong>
              </p>
            </div>
            <div className="relative z-10 text-right">
              <span className="text-xs bg-white/20 backdrop-blur-xs text-white border border-white/20 font-semibold px-2.5 py-1 rounded">
                {familiaresArr.length} miembro(s) vinculado(s)
              </span>
            </div>
          </div>

          {/* Lista de miembros vinculados */}
          <div>
            <h4 className="font-bold text-slate-800 mb-2 text-xs uppercase tracking-wider">
              Miembros Vinculados al Grupo Familiar en BD:
            </h4>

            {familiaresArr.length === 0 ? (
              <p className="text-slate-400 italic bg-slate-50 p-4 rounded text-center border border-dashed border-slate-200">
                No tiene cónyuge ni hijos vinculados en el plan actualmente.
              </p>
            ) : (
              <div className="space-y-2">
                {familiaresArr.map((fam, idx) => {
                  const nombreFam =
                    fam.nombreCompleto || `${fam.nombre || ''} ${fam.apellido || ''}`.trim();
                  const edadFam =
                    fam.edad ?? (fam.fechaNacimiento ? calcularEdad(fam.fechaNacimiento) : null);
                  const famId = fam.id ?? fam.dni ?? idx;

                  return (
                    <div
                      key={famId}
                      className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg hover:border-slate-300"
                    >
                      <div>
                        <strong className="text-slate-900 text-xs block">{nombreFam}</strong>
                        <span className="text-slate-500 text-[11px]">
                          Parentesco: <strong className="text-[#2B6CB0]">{fam.parentesco}</strong> • DNI:{' '}
                          {fam.dni} • Edad: {edadFam ?? 'N/A'} años
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemove(famId)}
                        className="px-2.5 py-1 text-red-600 hover:bg-red-50 rounded text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Desvincular
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Formulario para agregar un familiar */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="font-bold text-[#1A365D] mb-3 text-xs uppercase tracking-wider flex items-center space-x-1">
              <UserPlus className="w-4 h-4 text-[#C53030]" />
              <span>Vincular Nuevo Familiar en la BD</span>
            </h4>

            {errorMsg && (
              <div className="mb-3 p-2.5 bg-red-50 border-l-4 border-red-500 text-red-700 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Socio sin Grupo Familiar *
                </label>
                <select
                  required
                  value={selectedSocioId}
                  onChange={(e) => setSelectedSocioId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
                >
                  <option value="">
                    {sociosSinGrupo.length === 0
                      ? 'No hay socios disponibles sin grupo familiar'
                      : 'Seleccionar socio...'}
                  </option>
                  {sociosSinGrupo.map((s) => {
                    const nom = s.nombreCompleto || `${s.nombre || ''} ${s.apellido || ''}`.trim();
                    const num = s.numeroSocio || s.id;
                    return (
                      <option key={s.id} value={String(s.id)}>
                        #{num} - {nom} (DNI: {s.dni})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Parentesco *</label>
                <select
                  value={parentesco}
                  onChange={(e) => setParentesco(e.target.value as any)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
                >
                  <option value="CONYUGE">Cónyuge / Pareja</option>
                  <option value="HIJO">Hijo (&lt; 18 años)</option>
                  <option value="HIJA">Hija (&lt; 18 años)</option>
                </select>
              </div>

              <div className="sm:col-span-2 text-right pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || sociosSinGrupo.length === 0}
                  className="px-4 py-2 bg-[#2B6CB0] hover:bg-[#1A365D] disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded font-bold text-xs transition-colors shadow-xs cursor-pointer"
                >
                  {isSubmitting ? 'Vinculando...' : 'Vincular al Grupo Familiar en BD'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 text-right">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-300 hover:bg-slate-400 text-slate-800 rounded font-semibold text-xs cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};