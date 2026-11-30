import React, { useState, useEffect, useCallback } from 'react';
import {
  FileSpreadsheet,
  PlusCircle,
  FileCheck,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Clock,
  UserCheck,
} from 'lucide-react';
import { useClub } from '../context/AppProvider';
import { useApi } from '../hooks/useApi';
import api from '../api/axios';

export const normalizeRendicionData = (r: any, cobradoresList: any[] = []): any => {
  const cobradorObj =
    r.cobrador && typeof r.cobrador === 'object'
      ? r.cobrador
      : cobradoresList.find((c) => String(c.id) === String(r.cobradorId)) ||
        cobradoresList.find((c) => Number(c.zonaAsignada ?? c.zona) === Number(r.zonaCobro)) ||
        {};

  const cobradorId = r.cobradorId ?? cobradorObj.id;
  const cobradorNombre =
    r.cobradorNombre ||
    cobradorObj.nombreCompleto ||
    (cobradorObj.nombre && cobradorObj.apellido
      ? `${cobradorObj.nombre} ${cobradorObj.apellido}`.trim()
      : cobradorObj.nombre || cobradorObj.apellido) ||
    (cobradorId ? `Cobrador #${cobradorId}` : 'Cobrador de Zona');

  const zonaCobro = Number(
    r.zonaCobro ??
    cobradorObj.zonaAsignada ??
    cobradorObj.zona ??
    0
  );

  const detalles = Array.isArray(r.detalles) ? r.detalles : [];
  const cuponesIds = detalles
    .map((d: any) => String(d.cuponId ?? d.cupon?.id))
    .filter(Boolean);

  const totalCobrado = Number(r.totalCobrado ?? r.montoRecaudado ?? 0);
  const comisionMonto = Number(r.montoComisionCobrador ?? r.comisionCalculada ?? 0);
  const netoClub = Number(r.netoRendidoClub ?? r.montoNeto ?? 0);
  const estado = (r.estado || 'PENDIENTE').toUpperCase();

  const totalCupones =
    cuponesIds.length > 0
      ? cuponesIds.length
      : Array.isArray(r.cuponesRendidosIds)
      ? r.cuponesRendidosIds.length
      : Array.isArray(r.recibosCobradosIds)
      ? r.recibosCobradosIds.length
      : detalles.length;

  return {
    ...r,
    id: r.id,
    cobradorId,
    cobrador: cobradorObj,
    cobradorNombre,
    zonaCobro,
    totalCobrado,
    montoRecaudado: totalCobrado,
    montoComisionCobrador: comisionMonto,
    comisionCalculada: comisionMonto,
    netoRendidoClub: netoClub,
    montoNeto: netoClub,
    estado,
    detalles,
    cuponesRendidosIds: cuponesIds.length > 0 ? cuponesIds : r.cuponesRendidosIds || [],
    recibosCobradosIds: cuponesIds.length > 0 ? cuponesIds : r.recibosCobradosIds || [],
    totalCupones,
  };
};

export const RendicionCobrador: React.FC = () => {
  const {
    rendiciones: initialRendiciones,
    cupones,
    cobradores,
    currentUser,
    showToast,
    refrescarDatos,
  } = useClub();

  const rendicionesApi = useApi('/rendiciones');
  const [rendicionesList, setRendicionesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Zona inicial seleccionada (0 a 3)
  const initialZone =
    currentUser?.role === 'COBRADOR' && currentUser?.zonaAsignada !== undefined
      ? Number(currentUser.zonaAsignada)
      : 1;

  const [selectedZona, setSelectedZona] = useState<number>(initialZone);
  const [selectedCuponesIds, setSelectedCuponesIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Cobradores válidos para rendición (Zonas 0 a 3)
  const cobradoresDisponibles = cobradores.filter(
    (c) => Number(c.zonaAsignada ?? (c as any).zona ?? -1) >= 0
  );

  // Cobradores válidos para rendición domiciliaria (Zonas 1 a 3)
  const cobradoresDomiciliarios = cobradores.filter(
    (c) => Number(c.zonaAsignada ?? (c as any).zona ?? 0) > 0
  );

  // Carga directa y fresca de rendiciones desde la API backend
  const fetchRendiciones = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/rendiciones');
      const data = res.data?.data || res.data || [];
      const list = Array.isArray(data) ? data : [];
      const normalized = list.map((r: any) => normalizeRendicionData(r, cobradores));
      setRendicionesList(normalized);
    } catch (error) {
      console.error('Error al cargar rendiciones:', error);
    } finally {
      setLoading(false);
    }
  }, [cobradores]);

  // Sincronización inicial
  useEffect(() => {
    if (initialRendiciones && initialRendiciones.length > 0) {
      setRendicionesList(initialRendiciones.map((r) => normalizeRendicionData(r, cobradores)));
    } else {
      fetchRendiciones();
    }
  }, [initialRendiciones, cobradores, fetchRendiciones]);

  // Si el usuario es cobrador, fijar su zona
  useEffect(() => {
    if (currentUser?.role === 'COBRADOR' && currentUser?.zonaAsignada !== undefined) {
      setSelectedZona(Number(currentUser.zonaAsignada));
    }
  }, [currentUser]);

  // Cobrador responsable asignado estrictamente por la zona
  const cobradorActual = cobradoresDisponibles.find(
    (c) => Number(c.zonaAsignada ?? (c as any).zona) === Number(selectedZona)
  );

  const rawComision = Number(
    cobradorActual?.porcentajeComision ??
      (cobradorActual as any)?.comisionPorcentaje ??
      (Number(selectedZona) === 0 ? 0 : 10)
  );
  const porcentajeComision = rawComision > 1 ? rawComision / 100 : rawComision;

  const nombreCobradorResponsable = cobradorActual
    ? cobradorActual.nombreCompleto ||
      `${cobradorActual.nombre || ''} ${cobradorActual.apellido || ''}`.trim()
    : Number(selectedZona) === 0
    ? 'Sede Central (Administración)'
    : currentUser?.role === 'COBRADOR' && currentUser?.nombreCompleto
    ? currentUser.nombreCompleto
    : `Cobrador Zona ${selectedZona}`;

  // Obtener IDs de todos los cupones que ya fueron rendidos en planillas anteriores
  const yaRendidosIds = new Set<string>();
  rendicionesList.forEach((r) => {
    const ids = r.cuponesRendidosIds || r.recibosCobradosIds || [];
    if (Array.isArray(ids)) {
      ids.forEach((id: any) => yaRendidosIds.add(String(id)));
    }
    if (Array.isArray(r.detalles)) {
      r.detalles.forEach((d: any) => {
        const cId = d.cuponId ?? d.cupon?.id;
        if (cId) yaRendidosIds.add(String(cId));
      });
    }
  });

  // Cupones de la zona elegida que aún no han sido rendidos (disponibles para liquidar)
  const cuponesDeLaZona = cupones.filter((c) => {
    const zonaCupon = Number(c.zonaCobro ?? (c as any).zona ?? 0);
    const estadoCupon = (c.estadoPago || (c as any).estado || 'PENDIENTE').toUpperCase();
    if (yaRendidosIds.has(String(c.id))) return false;
    if (estadoCupon === 'ANULADO' || estadoCupon === 'DEVUELTO') return false;
    return zonaCupon === Number(selectedZona);
  });

  const toggleSelectCupon = (id: string) => {
    setSelectedCuponesIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    if (selectedCuponesIds.length === cuponesDeLaZona.length) {
      setSelectedCuponesIds([]);
    } else {
      setSelectedCuponesIds(cuponesDeLaZona.map((c) => String(c.id)));
    }
  };

  const totalCobradoCalculado = cuponesDeLaZona
    .filter((c) => selectedCuponesIds.includes(String(c.id)))
    .reduce((acc, c) => acc + Number(c.totalPagar || (c as any).montoTotal || 0), 0);

  const comisionCalculada = Math.round(totalCobradoCalculado * porcentajeComision);
  const netoClub = totalCobradoCalculado - comisionCalculada;

  // Creación de nueva rendición semanal en backend
  const handleCrearRendicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCuponesIds.length === 0) return;

    if (!cobradorActual) {
      showToast('error', 'Cobrador no encontrado', 'No hay un cobrador oficial asignado a esta zona.');
      return;
    }

    const formatLocalDate = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const hoy = new Date();
    const hace7Dias = new Date(hoy);
    hace7Dias.setDate(hoy.getDate() - 7);
    const hoyStr = formatLocalDate(hoy);
    const inicioStr = formatLocalDate(hace7Dias);

    const dto = {
      cobradorId: Number(cobradorActual.id),
      semanaInicio: inicioStr,
      semanaFin: hoyStr,
      detalles: selectedCuponesIds.map((id) => {
        const cup = cupones.find((c) => String(c.id) === String(id));
        const monto = Number(cup?.totalPagar ?? (cup as any)?.montoTotal ?? (cup as any)?.monto ?? 0);
        return {
          cuponId: Number(id),
          importeCobrado: monto,
          cobrado: true,
        };
      }),
      esUltimaSemanaDelMes: false,
    };

    try {
      const creada = await rendicionesApi.create(dto);
      const guardada = normalizeRendicionData(
        creada || { ...dto, id: Date.now() },
        cobradores
      );
      setRendicionesList((prev) => [guardada, ...prev.filter((r) => r.id !== guardada.id)]);
      showToast(
        'success',
        'Rendición generada con éxito',
        `Planilla semanal emitida por $${totalCobradoCalculado.toLocaleString('es-AR')}.`
      );
      setSelectedCuponesIds([]);
      setIsModalOpen(false);
      await fetchRendiciones();
      await refrescarDatos();
    } catch (error: any) {
      console.error('Error al generar rendición:', error);
      const errMsg =
        error?.response?.data?.message || 'No se pudo registrar la liquidación en la base de datos.';
      showToast(
        'error',
        'Error al generar rendición',
        Array.isArray(errMsg) ? errMsg.join(', ') : errMsg
      );
    }
  };

  // Aprobación de liquidación por parte de Secretaría / Tesorería (PATCH /api/rendiciones/:id)
  const handleAprobarRendicion = async (rend: any) => {
    try {
      await api.patch(`/rendiciones/${rend.id}`, { estado: 'APROBADA' });
      setRendicionesList((prev) =>
        prev.map((item) =>
          String(item.id) === String(rend.id) ? { ...item, estado: 'APROBADA' } : item
        )
      );
      showToast(
        'success',
        'Liquidación aprobada',
        `Planilla N° ${rend.id} validada y aprobada por Secretaría en la BD.`
      );
    } catch (error: any) {
      console.error('Error al aprobar liquidación:', error);
      const errMsg =
        error?.response?.data?.message || 'No se pudo actualizar el estado de la rendición en la BD.';
      showToast('error', 'Error al aprobar', Array.isArray(errMsg) ? errMsg.join(', ') : errMsg);
    }
  };

  const getNombreZona = (zonaCobro: number) => {
    if (Number(zonaCobro) === 0) return 'Zona 0 - Sede Central';
    const c = cobradores.find(
      (cob) => Number(cob.zonaAsignada ?? (cob as any).zona) === Number(zonaCobro)
    );
    const nombreCob = c
      ? c.nombreCompleto || `${c.nombre || ''} ${c.apellido || ''}`.trim()
      : '';
    return nombreCob ? `Zona ${zonaCobro} - ${nombreCob}` : `Zona ${zonaCobro}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-amber-600 text-white">
              Liquidación Semanal BD
            </span>
            <span className="text-xs text-slate-500 font-medium">10% Comisión Oficial</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A365D] tracking-tight flex items-center space-x-2">
            <FileSpreadsheet className="w-6 h-6 text-amber-600" />
            <span>Rendición de Cobradores de Zona</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cálculo estatutario de la comisión para cobradores domiciliarios y aprobación de depósito neto a secretaría.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchRendiciones}
            disabled={loading}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            title="Recargar planillas desde la base de datos"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Generar Nueva Rendición Semanal</span>
          </button>
        </div>
      </div>

      {/* Lista de Rendiciones */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
          Planillas de Rendición y Liquidación Emitidas
        </h3>

        {rendicionesList.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-400">
            {loading
              ? 'Cargando planillas desde la base de datos...'
              : 'No hay planillas de rendición registradas todavía.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rendicionesList.map((rend) => {
              const isAprobada = rend.estado === 'APROBADA';
              const zonaNombre = getNombreZona(rend.zonaCobro ?? 0);
              const cobradoBruto = Number(rend.totalCobrado ?? rend.montoRecaudado ?? 0);
              const comisionMonto = Number(rend.montoComisionCobrador ?? rend.comisionCalculada ?? 0);
              const netoClubMonto = Number(rend.netoRendidoClub ?? rend.montoNeto ?? 0);
              const cantidadCupones = Number(rend.totalCupones ?? 0);

              return (
                <div
                  key={rend.id}
                  className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between hover:border-slate-300 transition-all"
                >
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        RENDICIÓN N° {rend.id}
                      </span>
                      <span
                        className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isAprobada
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}
                      >
                        {isAprobada ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>APROBADA POR SECRETARÍA</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>PENDIENTE DE VALIDACIÓN</span>
                          </>
                        )}
                      </span>
                    </div>

                    <h4 className="text-base font-bold text-slate-900 leading-snug">
                      {rend.cobradorNombre || `Cobrador ID: ${rend.cobradorId}`}
                    </h4>
                    <p className="text-xs text-slate-500 mb-3">
                      {zonaNombre} • Período:{' '}
                      {rend.semanaInicio
                        ? `${String(rend.semanaInicio).slice(0, 10)} al ${String(rend.semanaFin).slice(0, 10)}`
                        : rend.periodoFecha || 'Semanal'}
                    </p>

                    {/* Desglose Financiero */}
                    <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-1.5 text-xs mb-3">
                      <div className="flex justify-between text-slate-700">
                        <span>Total Cupones Rendidos:</span>
                        <strong>{cantidadCupones} comprobantes</strong>
                      </div>
                      <div className="flex justify-between text-slate-700">
                        <span>Monto Bruto Cobrado:</span>
                        <strong className="font-mono">${cobradoBruto.toLocaleString('es-AR')}</strong>
                      </div>
                      <div className="flex justify-between text-amber-800 font-bold pt-1 border-t border-slate-200">
                        <span>Comisión Cobrador:</span>
                        <span className="font-mono">+${comisionMonto.toLocaleString('es-AR')}</span>
                      </div>
                      <div className="flex justify-between text-[#1A365D] font-black text-sm pt-1 border-t border-slate-300">
                        <span>Neto a Rendir al Club:</span>
                        <span className="font-mono">${netoClubMonto.toLocaleString('es-AR')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Footer action */}
                  <div className="pt-2 flex justify-between items-center border-t border-slate-100 text-[11px] text-slate-500">
                    <span>
                      Fecha:{' '}
                      {rend.fechaRendicion ? String(rend.fechaRendicion).slice(0, 10) : 'Registrada'}
                    </span>
                    {!isAprobada ? (
                      <button
                        onClick={() => handleAprobarRendicion(rend)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-xs transition-colors flex items-center space-x-1 cursor-pointer shadow-xs"
                        title="Aprobar liquidación de la rendición"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Aprobar Liquidación</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center space-x-1 text-emerald-700 font-bold text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Liquidación Aprobada</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Nueva Rendición */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
            <div className="flex items-center justify-between px-6 py-3.5 bg-[#1A365D] text-white border-b-2 border-[#C53030]">
              <div className="flex items-center space-x-2">
                <FileCheck className="w-5 h-5 text-red-400" />
                <span className="font-bold text-sm tracking-wide">
                  NUEVA RENDICIÓN SEMANAL DE COBRADOR (BD)
                </span>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCrearRendicion} className="p-6 space-y-4 text-xs sm:text-sm text-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Zona de Cobro a Rendir:
                  </label>
                  <select
                    value={selectedZona}
                    disabled={currentUser?.role === 'COBRADOR'}
                    onChange={(e) => {
                      setSelectedZona(Number(e.target.value));
                      setSelectedCuponesIds([]);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded text-xs bg-white focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    {!cobradoresDisponibles.some(
                      (c) => Number(c.zonaAsignada ?? (c as any).zona) === 0
                    ) && (
                      <option value={0}>Zona 0 - Sede Central</option>
                    )}
                    {cobradoresDisponibles
                      .sort(
                        (a, b) =>
                          Number(a.zonaAsignada ?? (a as any).zona ?? 0) -
                          Number(b.zonaAsignada ?? (b as any).zona ?? 0)
                      )
                      .map((c) => {
                        const zNum = Number(c.zonaAsignada ?? (c as any).zona ?? 0);
                        const nomCob =
                          c.nombreCompleto || `${c.nombre || ''} ${c.apellido || ''}`.trim();
                        return (
                          <option key={c.id} value={zNum}>
                            {zNum === 0
                              ? `Zona 0 - ${nomCob || 'Sede Central'}`
                              : `Zona ${zNum} - ${nomCob}`}
                          </option>
                        );
                      })}
                  </select>
                </div>

                {/* Campo no modificable: Cobrador Responsable */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Cobrador Responsable:</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      (No modificable • Asignado a la Zona)
                    </span>
                  </label>
                  <div className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded text-xs text-slate-700 font-bold flex items-center justify-between select-none cursor-not-allowed">
                    <div className="flex items-center space-x-1.5 truncate">
                      <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{nombreCobradorResponsable}</span>
                    </div>
                    {cobradorActual && (
                      <span className="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-mono shrink-0 ml-1">
                        {Math.round(porcentajeComision * 100)}% Comisión
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Lista de cupones para selección */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Seleccionar Cupones a Rendir en la Semana:
                  </label>
                  {cuponesDeLaZona.length > 0 && (
                    <button
                      type="button"
                      onClick={selectAll}
                      className="text-[11px] font-semibold text-[#2B6CB0] hover:underline cursor-pointer"
                    >
                      {selectedCuponesIds.length === cuponesDeLaZona.length
                        ? 'Desmarcar todos'
                        : 'Marcar todos'}
                    </button>
                  )}
                </div>

                {cuponesDeLaZona.length === 0 ? (
                  <p className="text-slate-400 italic bg-slate-50 p-4 rounded text-center border border-dashed border-slate-200 text-xs">
                    No hay cupones pendientes de rendición en esta zona.
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg p-2 bg-slate-50">
                    {cuponesDeLaZona.map((c) => {
                      const cuponIdStr = String(c.id);
                      const isChecked = selectedCuponesIds.includes(cuponIdStr);
                      const monto = Number(c.totalPagar || (c as any).montoTotal || (c as any).monto || 0);
                      const estado = (c.estadoPago || (c as any).estado || 'PENDIENTE').toUpperCase();

                      return (
                        <label
                          key={c.id}
                          className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer text-xs transition-colors"
                        >
                          <div className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectCupon(cuponIdStr)}
                              className="w-4 h-4 text-amber-600 rounded focus:ring-0 cursor-pointer"
                            />
                            <div>
                              <strong className="text-slate-900 block">
                                {c.socioNombre || `Socio ID: ${c.socioId}`}
                              </strong>
                              <span className="text-[11px] text-slate-500 font-mono">
                                {c.numeroComprobante || `REC-${c.id}`} •{' '}
                                {c.periodoMes || (c as any).periodo}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                estado === 'PAGADO'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {estado}
                            </span>
                            <span className="font-mono font-bold text-slate-800">
                              ${monto.toLocaleString('es-AR')}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cálculo dinámico de comisión */}
              <div className="bg-amber-50/70 border border-amber-200 p-4 rounded-lg space-y-2 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Total Bruto Seleccionado ({selectedCuponesIds.length} cupones):</span>
                  <strong className="font-mono">${totalCobradoCalculado.toLocaleString('es-AR')}</strong>
                </div>
                <div className="flex justify-between text-amber-900 font-bold">
                  <span>Comisión del Cobrador ({Math.round(porcentajeComision * 100)}%):</span>
                  <span className="font-mono text-sm">${comisionCalculada.toLocaleString('es-AR')}</span>
                </div>
                <div className="flex justify-between text-[#1A365D] font-black text-sm pt-2 border-t border-amber-300">
                  <span>Neto a Ingresar en Tesorería del Club:</span>
                  <span className="font-mono text-base">${netoClub.toLocaleString('es-AR')}</span>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-200 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={selectedCuponesIds.length === 0}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white rounded text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed"
                >
                  Emitir y Enviar Rendición a BD
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
