import React, { useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { useApi } from '../hooks/useApi';
import {
  Socio,
  Locker,
  Actividad,
  Cobrador,
  Instructor,
  CuponRecibo,
  RendicionLiquidacion,
  AppUser,
  AppContext,
  ActiveTab,
  ToastMessage,
} from './AppContext';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const usersApi = useApi('/users');
  const sociosApi = useApi('/socios');
  const cobradoresApi = useApi('/cobradores');
  const instructoresApi = useApi('/instructores');
  const casillerosApi = useApi('/casilleros');
  const actividadesApi = useApi('/actividades');
  const inscripcionesApi = useApi('/inscripciones');
  const cuponesApi = useApi('/cupones');
  const rendicionesApi = useApi('/rendiciones');

  const GUEST_USER: AppUser = {
    id: 0,
    email: 'invitado@elglobo.com',
    password: '',
    role: 'PUBLICO',
    nombreCompleto: 'Invitado Público',
    activo: true,
  };

  const [currentUser, setCurrentUser] = useState<AppUser>(() => {
    const saved = localStorage.getItem('el_globo_current_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        /* ignore */
      }
    }
    return GUEST_USER;
  });

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalEmail, setLoginModalEmail] = useState('');

  const openLoginModal = (prefillEmail: string = '') => {
    setLoginModalEmail(prefillEmail);
    setIsLoginModalOpen(true);
  };

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    setLoginModalEmail('');
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [socios, setSocios] = useState<Socio[]>([]);
  const [cobradores, setCobradores] = useState<Cobrador[]>([]);
  const [instructores, setInstructores] = useState<Instructor[]>([]);
  const [lockers, setLockers] = useState<Locker[]>([]);
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [cupones, setCupones] = useState<CuponRecibo[]>([]);
  const [rendiciones, setRendiciones] = useState<RendicionLiquidacion[]>([]);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => {
      setToast({
        id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        type,
        title,
        description,
      });
    },
    []
  );

  const closeToast = useCallback(() => {
    setToast(null);
  }, []);

  // ✅ 1. CARGA INICIAL UNIFICADA
  const fetchAllData = useCallback(async () => {
    try {
      const savedUserStr = localStorage.getItem('el_globo_current_user');
      const activeUser: AppUser | null = savedUserStr ? JSON.parse(savedUserStr) : null;
      const isSocio = activeUser?.role === 'SOCIO' || currentUser?.role === 'SOCIO';

      // Si el rol es SOCIO, intentar obtener datos propios vía /socios/me
      const sociosPromise = isSocio
        ? api
            .get('/socios/me')
            .then((res) => {
              const d = res.data?.data || res.data;
              return Array.isArray(d) ? d : (d ? [d] : []);
            })
            .catch(() => sociosApi.get())
        : sociosApi.get();

      const [
        usersRes,
        sociosRes,
        cobradoresRes,
        instructoresRes,
        casillerosRes,
        actividadesRes,
        inscripcionesRes,
        cuponesRes,
        rendicionesRes,
      ] = await Promise.allSettled([
        usersApi.get(),
        sociosPromise,
        cobradoresApi.get(),
        instructoresApi.get(),
        casillerosApi.get(),
        actividadesApi.get(),
        inscripcionesApi.get(),
        cuponesApi.get(),
        rendicionesApi.get(),
      ]);

      if (usersRes.status === 'fulfilled') {
        const val = usersRes.value;
        setUsersList(Array.isArray(val) ? val : []);
      }
      if (sociosRes.status === 'fulfilled') {
        const raw = sociosRes.value;
        const rawSocios = Array.isArray(raw) ? raw : (raw ? [raw] : []);
        const enrichedSocios = rawSocios.map((s: any) => {
          const grupoFamiliarId = s.grupoFamiliarId ?? s.grupoFamiliar?.id ?? null;
          const integrantesGrupo =
            Array.isArray(s.grupoFamiliar?.integrantes) && s.grupoFamiliar.integrantes.length > 0
              ? s.grupoFamiliar.integrantes
              : grupoFamiliarId
              ? rawSocios.filter(
                  (other: any) =>
                    (other.grupoFamiliarId ?? other.grupoFamiliar?.id ?? null) === grupoFamiliarId
                )
              : [];

          const familiaresDerivados = integrantesGrupo
            .filter((i: any) => String(i.id) !== String(s.id))
            .map((fam: any) => ({
              id: fam.id,
              nombre: fam.nombre,
              apellido: fam.apellido,
              nombreCompleto: fam.nombreCompleto || `${fam.nombre || ''} ${fam.apellido || ''}`.trim(),
              dni: fam.dni,
              categoria: fam.categoria,
              rolGrupoFamiliar: fam.rolGrupoFamiliar,
              parentesco: fam.parentesco || fam.rolGrupoFamiliar || 'FAMILIAR',
              fechaNacimiento: fam.fechaNacimiento,
              edad:
                fam.edad ||
                (fam.fechaNacimiento
                  ? Math.floor(
                      (Date.now() - new Date(fam.fechaNacimiento).getTime()) /
                        (365.25 * 24 * 3600 * 1000),
                    )
                  : 0),
            }));

          return {
            ...s,
            numeroSocio: s.numeroSocio || s.id,
            nombreCompleto: s.nombreCompleto || `${s.nombre || ''} ${s.apellido || ''}`.trim(),
            grupoFamiliarId,
            rolGrupoFamiliar: s.rolGrupoFamiliar ?? null,
            actividadesIds:
              s.actividadesIds ||
              s.inscripciones
                ?.filter((i: any) => i.activa !== false)
                .map((i: any) => i.actividad?.id || i.actividadId)
                .filter(Boolean) ||
              [],
            casilleroAsignadoId: s.casilleroAsignadoId || s.casillero?.id || s.casillero?.numero,
            edad:
              s.edad ||
              (s.fechaNacimiento
                ? Math.floor(
                    (Date.now() - new Date(s.fechaNacimiento).getTime()) / (365.25 * 24 * 3600 * 1000),
                  )
                : 30),
            antiguedadAnios:
              s.antiguedadAnios ||
              (s.fechaAlta
                ? Math.max(0, new Date().getFullYear() - new Date(s.fechaAlta).getFullYear())
                : 0),
            montoCuotaSocial:
              s.montoCuotaSocial ??
              (s.categoria === 'VITALICIO'
                ? 0
                : s.categoria === 'CADETE'
                ? 4500
                : 8500),
            familiares:
              Array.isArray(s.familiares) && s.familiares.length > 0
                ? s.familiares
                : familiaresDerivados,
          };
        });
        setSocios(enrichedSocios);
      }
      if (cobradoresRes.status === 'fulfilled') {
        const val = cobradoresRes.value;
        const list = Array.isArray(val) ? val : [];
        const enrichedCobradores = list.map((c: any) => ({
          ...c,
          nombre: c.nombre || '',
          apellido: c.apellido || '',
          nombreCompleto:
            c.nombreCompleto ||
            (c.nombre && c.apellido ? `${c.nombre} ${c.apellido}`.trim() : c.nombre || c.apellido || `Cobrador ${c.id}`),
          correo: c.correo || c.email || '',
          email: c.correo || c.email || '',
          zona: Number(c.zona ?? c.zonaAsignada ?? 0),
          zonaAsignada: Number(c.zonaAsignada ?? c.zona ?? 0),
          comisionPorcentaje: Number(c.comisionPorcentaje ?? 10),
          porcentajeComision: Number(c.comisionPorcentaje ?? 10),
        }));
        setCobradores(enrichedCobradores);
      }
      if (instructoresRes.status === 'fulfilled') {
        const val = instructoresRes.value;
        setInstructores(Array.isArray(val) ? val : []);
      }
      if (casillerosRes.status === 'fulfilled') {
        const val = casillerosRes.value;
        const list = Array.isArray(val) ? val : [];
        const enrichedLockers = list.map((c: any) => {
          const socioObj =
            c.socio && typeof c.socio === 'object'
              ? c.socio
              : c.socioId && typeof c.socioId === 'object'
              ? c.socioId
              : null;
          const socioIdNum =
            socioObj?.id ??
            (typeof c.socioId === 'number' ? c.socioId : null) ??
            (typeof c.socio_id === 'number' ? c.socio_id : null);
          const isOcupado = Boolean(socioIdNum || socioObj);
          return {
            ...c,
            id: Number(c.id ?? c.numero),
            numero: Number(c.numero ?? c.id),
            socio: socioObj,
            socioId: socioIdNum,
            estado: isOcupado ? 'OCUPADO' : 'DISPONIBLE',
          };
        });
        setLockers(enrichedLockers);
      }
      // 1. Normalizar instructores preservando nombre, apellido y nombreCompleto
      let normalizedInstructores: Instructor[] = [];
      if (instructoresRes.status === 'fulfilled') {
        const val = instructoresRes.value;
        const list = Array.isArray(val) ? val : [];
        normalizedInstructores = list.map((inst: any) => ({
          ...inst,
          nombre: (inst.nombre || '').trim(),
          apellido: (inst.apellido || '').trim(),
          nombreCompleto:
            inst.nombreCompleto ||
            `${inst.nombre || ''} ${inst.apellido || ''}`.trim() ||
            `Instructor ${inst.id}`,
        }));
        setInstructores(normalizedInstructores);
      }

      // 2. Normalizar actividades vinculando instructorId e instructorNombre
      if (actividadesRes.status === 'fulfilled') {
        const val = actividadesRes.value;
        const list = Array.isArray(val) ? val : [];
        const allInscripciones =
          inscripcionesRes.status === 'fulfilled' && Array.isArray(inscripcionesRes.value)
            ? inscripcionesRes.value
            : [];

        const enrichedActividades = list.map((a: any) => {
          const insFromEndpoint = allInscripciones.filter(
            (ins: any) =>
              String(ins.actividadId || ins.actividad?.id) === String(a.id) &&
              ins.activa !== false
          );
          const insFromRelation = Array.isArray(a.inscripciones)
            ? a.inscripciones.filter((ins: any) => ins.activa !== false)
            : [];

          const totalInscriptos = Math.max(
            Number(a.cupoOcupado ?? a.inscriptosCount ?? a._count?.inscripciones ?? 0),
            insFromEndpoint.length,
            insFromRelation.length
          );

          const instId =
            a.instructor && typeof a.instructor === 'object'
              ? a.instructor.id
              : a.instructorId ?? null;
          const instObj =
            (a.instructor && typeof a.instructor === 'object' ? a.instructor : null) ||
            normalizedInstructores.find((i) => String(i.id) === String(instId)) ||
            null;
          const instructorNombre =
            a.instructorNombre ||
            instObj?.nombreCompleto ||
            (instObj ? `${instObj.nombre || ''} ${instObj.apellido || ''}`.trim() : undefined);

          return {
            ...a,
            instructorId: instId,
            instructor: instObj || a.instructor,
            instructorNombre,
            cupoOcupado: totalInscriptos,
            inscripciones: insFromEndpoint.length > 0 ? insFromEndpoint : a.inscripciones,
          };
        });

        setActividades(enrichedActividades);
      }
      if (cuponesRes.status === 'fulfilled') {
        const val = cuponesRes.value;
        const list = Array.isArray(val) ? val : [];
        const enrichedCupones = list.map((c: any) => {
          const socioObj = c.socio || {};
          const socioNombreCompleto =
            c.socioNombre ||
            socioObj.nombreCompleto ||
            (socioObj.nombre && socioObj.apellido ? `${socioObj.nombre} ${socioObj.apellido}`.trim() : '') ||
            socioObj.nombre ||
            (c.socioId ? `Socio #${c.socioId}` : (socioObj.id ? `Socio #${socioObj.id}` : 'Socio'));
          const socioDni = c.socioDni || socioObj.dni || '-';
          const socioId = c.socioId || socioObj.id;
          const numComprobante = c.numeroComprobante || `REC-${String(c.id).padStart(6, '0')}`;
          const total = Number(c.totalPagar ?? c.montoTotal ?? 0);
          const estado = c.estadoPago || c.estado || 'PENDIENTE';
          const periodo = c.periodoMes || c.periodo || 'Período Actual';
          const cuotaBase = Number(c.cuotaSocialBase ?? c.montoCuotaSocial ?? 0);
          const montoCasillero = Number(c.montoCasillero ?? c.costoCasillero ?? 0);
          const montoActividades = Number(c.montoActividades ?? 0);
          const recargo = Number(
            c.montoRecargoMora ??
              (c.recargoPorcentaje ? Math.round(total * (Number(c.recargoPorcentaje) / 100)) : 0),
          );
          const zonaNum = Number(c.zonaCobro ?? c.zona ?? socioObj.zonaCobro ?? 0);

          return {
            ...c,
            id: c.id,
            socio: socioObj,
            socioId,
            socioNombre: socioNombreCompleto,
            socioDni,
            numeroComprobante: numComprobante,
            totalPagar: total,
            montoTotal: total,
            estadoPago: estado,
            estado,
            periodoMes: periodo,
            periodo,
            cuotaSocialBase: cuotaBase,
            montoCuotaSocial: cuotaBase,
            montoCasillero,
            costoCasillero: montoCasillero,
            montoActividades,
            montoRecargoMora: recargo,
            recargoPorcentaje: Number(c.recargoPorcentaje || 0),
            zonaCobro: zonaNum,
            zona: zonaNum,
          };
        });
        setCupones(enrichedCupones);
      }
      if (rendicionesRes.status === 'fulfilled') {
        const val = rendicionesRes.value;
        const list = Array.isArray(val) ? val : [];
        const enrichedRendiciones = list.map((r: any) => ({
          ...r,
          cobradorId: r.cobradorId || r.cobrador?.id,
          cobradorNombre:
            r.cobradorNombre ||
            r.cobrador?.nombreCompleto ||
            (r.cobrador ? `${r.cobrador.nombre || ''} ${r.cobrador.apellido || ''}`.trim() : undefined),
          zonaCobro: r.zonaCobro ?? (r.cobrador?.zona !== undefined ? Number(String(r.cobrador.zona).replace(/\D/g, '')) || r.cobrador.zona : 0),
          estado: (r.estado || 'PENDIENTE').toUpperCase(),
        }));
        setRendiciones(enrichedRendiciones);
      }
    } catch (error) {
      console.warn('Error al recuperar registros del servidor:', error);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('el_globo_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('el_globo_current_user');
    }
  }, [currentUser]);

  // ✅ Autenticación oficial contra el backend REST (POST /api/auth/login)
  const login = async (email: string, password: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const response = await api.post('/auth/login', {
        email,
        password,
      });

      const body = response.data?.data || response.data;
      const accessToken = body?.accessToken || body?.token;
      const userData = body?.user || body;

      if (accessToken) {
        localStorage.setItem('token', accessToken);
      }

      const loggedUser: AppUser = {
        id: userData.userId || userData.id || 1,
        email: userData.email || email,
        role: userData.role || 'ADMIN',
        nombreCompleto: userData.nombreCompleto || userData.email || 'Usuario',
        activo: true,
        socioId: userData.socioId,
        instructorId: userData.instructorId,
        cobradorId: userData.cobradorId,
      };

      setCurrentUser(loggedUser);
      localStorage.setItem('el_globo_current_user', JSON.stringify(loggedUser));

      await fetchAllData();
      return { success: true };
    } catch (error: any) {
      console.warn('Fallo login contra API:', error);

      if (error.response && error.response.status === 401) {
        const mensaje = error.response.data?.message || 'Credenciales inválidas. Verifique su email y contraseña.';
        return { success: false, message: Array.isArray(mensaje) ? mensaje.join(', ') : mensaje };
      }

      const errMsg = error.response?.data?.message || 'No se pudo conectar con el servidor (http://localhost:3000/api) ni validar credenciales.';
      return { success: false, message: Array.isArray(errMsg) ? errMsg.join(', ') : errMsg };
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('el_globo_current_user');
    setCurrentUser(GUEST_USER);
    setUsersList([]);
    setSocios([]);
    setCobradores([]);
    setInstructores([]);
    setLockers([]);
    setActividades([]);
    setCupones([]);
    setRendiciones([]);
  };

  // Sanitización de payload según esquema de tabla `users` (el_globo.sql)
  const sanitizeUserPayload = (user: any, isEdit = false) => {
    const payload: any = {};
    if (user.email !== undefined) payload.email = String(user.email).trim().toLowerCase();
    if (user.password && String(user.password).trim() !== '') {
      payload.password = String(user.password);
    }
    if (user.role !== undefined) payload.role = user.role;
    if (user.activo !== undefined) payload.activo = Boolean(user.activo);

    // Relaciones exclusivas según rol (evita conflictos de claves únicas en MySQL)
    payload.socioId =
      user.role === 'SOCIO' && user.socioId ? Number(user.socioId) : null;
    payload.instructorId =
      user.role === 'INSTRUCTOR' && user.instructorId ? Number(user.instructorId) : null;
    payload.cobradorId =
      user.role === 'COBRADOR' && user.cobradorId ? Number(user.cobradorId) : null;

    if (!isEdit && !payload.password) {
      throw new Error('La contraseña es obligatoria para crear un usuario.');
    }

    return payload;
  };

  const agregarUsuario = async (nuevoUsuario: any): Promise<boolean> => {
    try {
      const payload = sanitizeUserPayload(nuevoUsuario, false);
      const data = await usersApi.create(payload);
      setUsersList((prev) => [...prev, { ...nuevoUsuario, ...data }]);
      showToast('success', 'Usuario creado', `Se registró ${payload.email} (${payload.role}).`);
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || error.message || 'Error al crear usuario';
      showToast('error', 'Error al crear usuario', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  const actualizarUsuario = async (usuarioActualizado: AppUser): Promise<boolean> => {
    try {
      const payload = sanitizeUserPayload(usuarioActualizado, true);
      const res = await usersApi.update(usuarioActualizado.id, payload);
      setUsersList((prev) =>
        prev.map((u) =>
          String(u.id) === String(usuarioActualizado.id)
            ? { ...u, ...usuarioActualizado, ...res }
            : u
        )
      );
      showToast('success', 'Usuario actualizado', 'Los permisos y datos de acceso fueron guardados.');
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || error.message || 'Error al actualizar usuario';
      showToast('error', 'Error al actualizar usuario', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  const eliminarUsuario = async (id: string | number) => {
    if (String(currentUser?.id) === String(id)) {
      showToast('warning', 'Acción denegada', 'No puedes eliminar tu propio usuario administrador en sesión.');
      return;
    }
    try {
      await usersApi.remove(id);
      setUsersList((prev) => prev.filter((u) => String(u.id) !== String(id)));
      showToast('info', 'Usuario eliminado', 'El acceso al sistema fue revocado.');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al eliminar usuario';
      showToast('error', 'Error al eliminar', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  // Helper para sanitizar objetos de socio antes de enviar al backend (evita errores 400 por forbidNonWhitelisted)
  const sanitizeSocioPayload = (socio: any) => {
    const payload: any = {};
    if (socio.nombre !== undefined) payload.nombre = socio.nombre;
    if (socio.apellido !== undefined) payload.apellido = socio.apellido;
    if (socio.dni !== undefined) payload.dni = String(socio.dni);
    if (socio.fechaNacimiento !== undefined) {
      payload.fechaNacimiento =
        socio.fechaNacimiento instanceof Date
          ? socio.fechaNacimiento.toISOString().split('T')[0]
          : String(socio.fechaNacimiento).split('T')[0];
    }
    if (socio.fechaAlta !== undefined) {
      payload.fechaAlta =
        socio.fechaAlta instanceof Date
          ? socio.fechaAlta.toISOString().split('T')[0]
          : String(socio.fechaAlta).split('T')[0];
    }
    if (socio.direccion !== undefined) payload.direccion = socio.direccion;
    if (socio.localidad !== undefined) payload.localidad = socio.localidad;
    if (socio.telefono !== undefined) payload.telefono = socio.telefono;
    if (socio.email !== undefined) payload.email = socio.email;
    if (socio.zonaCobro !== undefined) payload.zonaCobro = socio.zonaCobro;
    return payload;
  };

  // ✅ Cambio rápido de usuario (para el botón "Iniciar Sesión" desde invitado)
  const quickSwitchUser = async (userIdOrRole: string) => {
    const found =
      usersList.find((u) => String(u.id) === userIdOrRole) ||
      usersList.find((u) => u.role === 'SOCIO');

    if (found) {
      openLoginModal(found.email);
    } else {
      openLoginModal();
    }
  };

  // 2. SOCIOS
  const agregarSocio = async (nuevoSocio: any) => {
    try {
      const payload = sanitizeSocioPayload(nuevoSocio);
      const data = await sociosApi.create(payload);
      const enriched = {
        ...data,
        actividadesIds: [],
        edad:
          data.edad ||
          (data.fechaNacimiento
            ? Math.floor(
                (Date.now() - new Date(data.fechaNacimiento).getTime()) / (365.25 * 24 * 3600 * 1000),
              )
            : 30),
      };
      setSocios((prev) => [...prev, enriched]);
      showToast('success', 'Socio agregado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al agregar socio';
      showToast('error', 'Error al agregar socio', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const actualizarSocio = async (socioActualizado: Socio) => {
    try {
      const payload = sanitizeSocioPayload(socioActualizado);
      const res = await sociosApi.update(socioActualizado.id, payload);
      setSocios((prev) =>
        prev.map((s) => (s.id === socioActualizado.id ? { ...s, ...socioActualizado, ...res } : s)),
      );
      showToast('success', 'Socio actualizado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al actualizar socio';
      showToast('error', 'Error al actualizar socio', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const eliminarSocio = async (id: string | number) => {
    try {
      await sociosApi.remove(id);
      setSocios((prev) => prev.filter((s) => s.id !== id));
      showToast('info', 'Socio eliminado');
    } catch (error) {
      showToast('error', 'Error al eliminar socio');
    }
  };

  // 3. COBRADORES
  const sanitizeCobradorPayload = (cobrador: any) => {
    const payload: any = {};
    if (cobrador.nombre !== undefined) payload.nombre = cobrador.nombre;
    if (cobrador.apellido !== undefined) payload.apellido = cobrador.apellido;
    const correo = cobrador.correo || cobrador.email;
    if (correo !== undefined) payload.correo = correo;

    const zonaVal = cobrador.zona !== undefined ? cobrador.zona : cobrador.zonaAsignada;
    if (zonaVal !== undefined) {
      payload.zona = Number(zonaVal);
    }

    if (cobrador.comisionPorcentaje !== undefined) {
      payload.comisionPorcentaje = Number(cobrador.comisionPorcentaje);
    } else if (cobrador.porcentajeComision !== undefined) {
      const p = Number(cobrador.porcentajeComision);
      payload.comisionPorcentaje = p <= 1 ? Math.round(p * 100) : p;
    }
    return payload;
  };

  const agregarCobrador = async (nuevoCobrador: any) => {
    try {
      const payload = sanitizeCobradorPayload(nuevoCobrador);
      const data = await cobradoresApi.create(payload);
      setCobradores((prev) => [...prev, { ...nuevoCobrador, ...data }]);
      showToast('success', 'Cobrador agregado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al agregar cobrador';
      showToast('error', 'Error al agregar cobrador', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const actualizarCobrador = async (cobradorActualizado: Cobrador) => {
    try {
      const payload = sanitizeCobradorPayload(cobradorActualizado);
      const res = await cobradoresApi.update(cobradorActualizado.id, payload);
      setCobradores((prev) =>
        prev.map((c) => (c.id === cobradorActualizado.id ? { ...c, ...cobradorActualizado, ...res } : c)),
      );
      showToast('success', 'Cobrador actualizado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al actualizar cobrador';
      showToast('error', 'Error al actualizar cobrador', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const eliminarCobrador = async (id: string | number) => {
    try {
      await cobradoresApi.remove(id);
      setCobradores((prev) => prev.filter((c) => c.id !== id));
      showToast('info', 'Cobrador eliminado');
    } catch (error) {
      showToast('error', 'Error al eliminar cobrador');
    }
  };

  // 4. INSTRUCTORES
  const sanitizeInstructorPayload = (instructor: any) => {
    const payload: any = {};
    if (instructor.nombre !== undefined) payload.nombre = instructor.nombre;
    if (instructor.apellido !== undefined) payload.apellido = instructor.apellido;
    if (instructor.email !== undefined) payload.email = instructor.email;
    if (instructor.telefono !== undefined) payload.telefono = instructor.telefono;
    if (instructor.sueldo !== undefined) payload.sueldo = Number(instructor.sueldo);
    return payload;
  };

  const agregarInstructor = async (nuevoInstructor: any) => {
    try {
      const payload = sanitizeInstructorPayload(nuevoInstructor);
      const data = await instructoresApi.create(payload);
      setInstructores((prev) => [...prev, { ...nuevoInstructor, ...data }]);
      showToast('success', 'Instructor agregado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al agregar instructor';
      showToast('error', 'Error al agregar instructor', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const actualizarInstructor = async (instructorActualizado: Instructor) => {
    try {
      const payload = sanitizeInstructorPayload(instructorActualizado);
      const res = await instructoresApi.update(instructorActualizado.id, payload);
      setInstructores((prev) =>
        prev.map((i) => (i.id === instructorActualizado.id ? { ...i, ...instructorActualizado, ...res } : i)),
      );
      showToast('success', 'Instructor actualizado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al actualizar instructor';
      showToast('error', 'Error al actualizar instructor', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const eliminarInstructor = async (id: string | number) => {
    try {
      await instructoresApi.remove(id);
      setInstructores((prev) => prev.filter((i) => i.id !== id));
      showToast('info', 'Instructor eliminado');
    } catch (error) {
      showToast('error', 'Error al eliminar instructor');
    }
  };

  // 5. ACTIVIDADES E INSCRIPCIONES
  const sanitizeActividadPayload = (actividad: any, isUpdate = false) => {
    const payload: any = {};
    if (actividad.nombre !== undefined) payload.nombre = String(actividad.nombre).trim();

    if ('descripcion' in actividad && actividad.descripcion !== undefined) {
      const desc = actividad.descripcion === null ? '' : String(actividad.descripcion).trim();
      if (desc) payload.descripcion = desc;
      else if (isUpdate) payload.descripcion = null;
    }

    if (actividad.arancel !== undefined) {
      payload.arancel = Number(actividad.arancel);
    } else if (actividad.costoMensual !== undefined) {
      payload.arancel = Number(actividad.costoMensual);
    }

    if (actividad.turno !== undefined) payload.turno = actividad.turno;

    if ('diasSemana' in actividad && actividad.diasSemana !== undefined) {
      const diasVal =
        actividad.diasSemana === null
          ? ''
          : Array.isArray(actividad.diasSemana)
          ? actividad.diasSemana.join(', ')
          : String(actividad.diasSemana).trim();
      if (diasVal) payload.diasSemana = diasVal;
      else if (isUpdate) payload.diasSemana = null;
    } else if ('dias' in actividad && actividad.dias !== undefined) {
      const diasVal =
        actividad.dias === null
          ? ''
          : Array.isArray(actividad.dias)
          ? actividad.dias.join(', ')
          : String(actividad.dias).trim();
      if (diasVal) payload.diasSemana = diasVal;
      else if (isUpdate) payload.diasSemana = null;
    }

    if ('horaInicio' in actividad && actividad.horaInicio !== undefined) {
      const hIni = actividad.horaInicio === null ? '' : String(actividad.horaInicio).trim();
      if (hIni) payload.horaInicio = hIni;
      else if (isUpdate) payload.horaInicio = null;
    }
    if ('horaFin' in actividad && actividad.horaFin !== undefined) {
      const hFin = actividad.horaFin === null ? '' : String(actividad.horaFin).trim();
      if (hFin) payload.horaFin = hFin;
      else if (isUpdate) payload.horaFin = null;
    }

    if ('cupoMaximo' in actividad && actividad.cupoMaximo !== undefined) {
      const rawCupo = actividad.cupoMaximo === null ? '' : String(actividad.cupoMaximo).trim();
      const cupoNum = Number(rawCupo);
      if (rawCupo !== '' && !isNaN(cupoNum) && cupoNum >= 1) payload.cupoMaximo = cupoNum;
      else if (isUpdate) payload.cupoMaximo = null;
    }

    if ('instructorId' in actividad && actividad.instructorId !== undefined) {
      const rawInst =
        actividad.instructorId === null || actividad.instructorId === 'sin-asignar'
          ? ''
          : String(actividad.instructorId).trim();
      const instId = Number(rawInst);
      if (rawInst !== '' && !isNaN(instId) && instId > 0) payload.instructorId = instId;
      else if (isUpdate) payload.instructorId = null;
    }
    return payload;
  };

  const agregarActividad = async (nuevaActividad: any): Promise<boolean> => {
    try {
      const payload = sanitizeActividadPayload(nuevaActividad, false);
      const data = await actividadesApi.create(payload);
      setActividades((prev) => [...prev, { ...nuevaActividad, ...data }]);
      showToast('success', 'Actividad agregada', `${payload.nombre} fue registrada en la base de datos.`);
      await fetchAllData();
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al agregar actividad';
      showToast('error', 'Error al agregar actividad', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  const actualizarActividad = async (
    actividadActualizada: Omit<Partial<Actividad>, 'cupoMaximo' | 'instructorId'> & {
      id: string | number;
      cupoMaximo?: number | null;
      instructorId?: number | null;
    },
  ): Promise<boolean> => {
    try {
      const payload = sanitizeActividadPayload(actividadActualizada, true);
      const res = await actividadesApi.update(actividadActualizada.id, payload);
      setActividades((prev) =>
        prev.map((a) =>
          String(a.id) === String(actividadActualizada.id)
            ? { ...a, ...actividadActualizada, ...res }
            : a,
        ),
      );
      showToast(
        'success',
        'Actividad actualizada',
        `${payload.nombre || 'La disciplina'} fue actualizada en la base de datos.`,
      );
      await fetchAllData();
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al actualizar actividad';
      showToast('error', 'Error al actualizar actividad', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  const eliminarActividad = async (id: string | number): Promise<boolean> => {
    try {
      await actividadesApi.remove(id);
      setActividades((prev) => prev.filter((a) => String(a.id) !== String(id)));
      showToast('info', 'Actividad dada de baja', 'La disciplina fue desactivada en la base de datos.');
      await fetchAllData();
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al eliminar actividad';
      showToast('error', 'Error al dar de baja actividad', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  // ✅ Inscribir socio en actividad mediante POST /api/inscripciones y sincronizar estado
  const enrollSocioInActividad = async (socioId: string, actividadId: string): Promise<boolean> => {
    const sId = Number(socioId);
    const aId = Number(actividadId);
    const socio = socios.find((s) => String(s.id) === String(socioId)) || (currentUser?.socioId && Number(currentUser.socioId) === sId ? { id: sId, actividadesIds: [] } as any : null);
    const actividad = actividades.find((a) => String(a.id) === String(actividadId));

    if (!socio || !actividad) {
      showToast('error', 'Error', 'Socio o actividad no encontrados.');
      return false;
    }

    const actuales = socio.actividadesIds || [];
    if (actuales.some((id: any) => String(id) === String(actividadId))) {
      showToast('warning', 'Ya inscripto', 'El socio ya forma parte de esta actividad.');
      return false;
    }

    try {
      await api.post('/inscripciones', { socioId: sId, actividadId: aId });

      const socioActualizado: Socio = {
        ...socio,
        actividadesIds: [...actuales, actividad.id],
      };

      const actividadActualizada: Actividad = {
        ...actividad,
        cupoOcupado: Number(actividad.cupoOcupado || 0) + 1,
      };

      setSocios((prev) => prev.map((s) => (s.id === socio.id ? socioActualizado : s)));
      setActividades((prev) => prev.map((a) => (a.id === actividad.id ? actividadActualizada : a)));

      showToast('success', 'Inscripción confirmada', `Inscripto en ${actividad.nombre}.`);
      fetchAllData();
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || 'No se pudo guardar la inscripción en el servidor.';
      showToast('error', 'Error al inscribir', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  // ✅ Dar de baja socio de actividad mediante DELETE /api/inscripciones y liberar cupo
  const unenrollSocioFromActividad = async (socioId: string, actividadId: string): Promise<boolean> => {
    const sId = Number(socioId);
    const aId = Number(actividadId);
    const socio =
      socios.find((s) => String(s.id) === String(socioId)) ||
      ({ id: sId, actividadesIds: [] } as any);
    const actividad = actividades.find((a) => String(a.id) === String(actividadId));

    if (!actividad) return false;

    try {
      await api.delete(`/inscripciones/socio/${sId}/actividad/${aId}`);

      const actuales = socio.actividadesIds || [];
      const socioActualizado: Socio = {
        ...socio,
        actividadesIds: actuales.filter((id: any) => String(id) !== String(actividadId)),
      };

      const actividadActualizada: Actividad = {
        ...actividad,
        cupoOcupado: Math.max(0, Number(actividad.cupoOcupado || 1) - 1),
      };

      setSocios((prev) => prev.map((s) => (s.id === socio.id ? socioActualizado : s)));
      setActividades((prev) => prev.map((a) => (a.id === actividad.id ? actividadActualizada : a)));

      const nombreSocio = socio.nombreCompleto || `${socio.nombre || ''} ${socio.apellido || ''}`.trim();
      const detalle = nombreSocio ? `Se dio de baja a ${nombreSocio} de ${actividad.nombre}.` : `Se dio de baja de ${actividad.nombre}.`;
      showToast('info', 'Baja confirmada', detalle);
      fetchAllData();
      return true;
    } catch (error: any) {
      const msg = error.response?.data?.message || 'No se pudo actualizar el registro en el servidor.';
      showToast('error', 'Error al dar de baja', Array.isArray(msg) ? msg.join(', ') : msg);
      return false;
    }
  };

  // 6. CASILLEROS
  const actualizarCasillero = async (casilleroActualizado: Locker) => {
    try {
      const lockerId = casilleroActualizado.id ?? (casilleroActualizado as any).numero;
      const socioObj =
        (casilleroActualizado as any).socio && typeof (casilleroActualizado as any).socio === 'object'
          ? (casilleroActualizado as any).socio
          : casilleroActualizado.socioId && typeof casilleroActualizado.socioId === 'object'
          ? casilleroActualizado.socioId
          : null;
      const rawSocioId = socioObj?.id ?? casilleroActualizado.socioId;
      const socioIdNum =
        rawSocioId && !isNaN(Number(rawSocioId)) && Number(rawSocioId) > 0 ? Number(rawSocioId) : null;
      const esLibre =
        (casilleroActualizado as any).estado === 'DISPONIBLE' ||
        ((casilleroActualizado as any).estado as string) === 'LIBRE' ||
        !socioIdNum;

      const payload: any = {
        numero: Number((casilleroActualizado as any).numero ?? lockerId),
        socioId: esLibre ? null : socioIdNum,
        fechaAlquiler: esLibre ? null : (casilleroActualizado.fechaAlquiler || new Date().toISOString().split('T')[0]),
        costoMensual: Number(casilleroActualizado.costoMensual || 2500),
      };

      await api.patch(`/casilleros/${lockerId}`, payload);

      setLockers((prev) =>
        prev.map((l) =>
          String(l.id ?? (l as any).numero) === String(lockerId)
            ? {
                ...l,
                ...casilleroActualizado,
                socioId: esLibre ? null : socioIdNum,
                socio: esLibre ? null : (socioObj || (l as any).socio),
                estado: esLibre ? 'DISPONIBLE' : 'OCUPADO',
              }
            : l
        )
      );
      showToast('success', 'Casillero actualizado');
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Error al actualizar casillero';
      showToast('error', 'Error al actualizar casillero', Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const value = {
    currentUser,
    setCurrentUser,
    login,
    logout,
    isLoginModalOpen,
    openLoginModal,
    closeLoginModal,
    loginModalEmail,
    refrescarDatos: fetchAllData,
    quickSwitchUser,
    activeTab,
    setActiveTab,
    toast,
    showToast,
    closeToast,
    isLoading,
    usersList,
    socios,
    agregarSocio,
    actualizarSocio,
    eliminarSocio,
    cobradores,
    agregarCobrador,
    actualizarCobrador,
    eliminarCobrador,
    instructores,
    agregarInstructor,
    actualizarInstructor,
    eliminarInstructor,
    lockers,
    actualizarCasillero,
    actividades,
    agregarActividad,
    actualizarActividad,
    eliminarActividad,
    enrollSocioInActividad,
    unenrollSocioFromActividad,
    cupones,
    rendiciones,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useClub = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useClub debe ser utilizado dentro de un AppProvider');
  }
  return context;
};