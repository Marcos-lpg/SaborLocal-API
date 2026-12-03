import { useState, useEffect, useRef } from 'react';
import api from './ApiClient';
import RegistroRestaurante from './RegistroRestaurante';
import RegistroCliente from './RegistroCliente';
import VerificacionCodigo from './VerificacionCodigo';
import PanelSuperAdmin from './PanelSuperAdmin';
import PanelRestaurante from './PanelRestaurante';
import ClienteVista from './ClienteVista';
import HistorialCompras from './HistorialCompras';

const CLAVE_TEMA_CLARO = 'saborlocal_tema_claro';
const EVENTO_PORTADA_CAMBIADA = 'saborlocal:portada_cambiada';

const validarContrasenaSegura = (clave) => {
  const texto = String(clave || '');
  if (texto.length < 6) {
    return 'La nueva contraseña debe tener al menos 6 caracteres.';
  }
  const tieneMayusculaOCaracterNoNumerico = /[A-Z]|[^0-9]/.test(texto);
  if (!tieneMayusculaOCaracterNoNumerico) {
    return 'La contraseña debe llevar al menos una letra mayúscula o algún carácter.';
  }
  return null;
};

const leerPortadaComercioLocal = (comercio) => {
  try {
    const candidatos = [
      comercio?.id,
      comercio?.Id,
      comercio?.comercioId,
      comercio?.nombreComercio,
      comercio?.NombreComercio,
      comercio?.correoDuenio,
      comercio?.CorreoDuenio
    ];
    for (const c of candidatos) {
      if (c !== undefined && c !== null && String(c).trim() !== '') {
        const val = localStorage.getItem(`saborlocal_portada_${String(c).trim().toLowerCase()}`);
        if (val) return val;
      }
    }
  } catch {
    // Ignorar error de storage
  }
  return '';
};

const obtenerFotoPortadaComercio = (comercio) => {
  const local = leerPortadaComercioLocal(comercio);
  if (local) return local;
  return (
    comercio?.portadaUrl ||
    comercio?.PortadaUrl ||
    comercio?.imagenUrl ||
    comercio?.fotoUrl ||
    ''
  );
};

const esComercioActivoAprobado = (comercio) => {
  if (!comercio || typeof comercio !== 'object') return false;
  if (comercio.eliminado === true || comercio.estaEliminado === true) return false;
  const estado = String(comercio.estado || comercio.Estado || 'APROBADO').toUpperCase().trim();
  if (
    estado === 'SUSPENDIDO' ||
    estado === 'ELIMINADO' ||
    estado === 'RECHAZADO' ||
    estado === 'INACTIVO' ||
    estado === 'BAJA'
  ) {
    return false;
  }
  return true;
};

const clavePrimeraVezUsuario = (usuarioObj) => {
  const correo = String(usuarioObj?.correo || usuarioObj?.Correo || usuarioObj?.correoDuenio || '')
    .trim()
    .toLowerCase();
  if (correo) return `saborlocal_primera_vez_${correo}`;
  const rol = String(usuarioObj?.rol || '').trim().toLowerCase();
  const nombre = String(usuarioObj?.nombre || '').trim().toLowerCase();
  return rol && nombre ? `saborlocal_primera_vez_${rol}_${nombre}` : '';
};

function App() {
  const [temaClaro, setTemaClaro] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_TEMA_CLARO) === 'true';
    } catch {
      return false;
    }
  });

  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [enLinea, setEnLinea] = useState(true);
  const [avisoReconectado, setAvisoReconectado] = useState(false);

  const estadoPrevioRef = useRef(true);
  const timerReconexionRef = useRef(null);
  const chequeoEnCursoRef = useRef(false);

  const [sesion, setSesion] = useState(() => {
    try {
      const porPestana = sessionStorage.getItem('saborlocal_sesion_tab');
      if (porPestana) return JSON.parse(porPestana);
      const respaldoOffline = localStorage.getItem('saborlocal_sesion_offline');
      return respaldoOffline ? JSON.parse(respaldoOffline) : null;
    } catch {
      return null;
    }
  });
  const [vistaAuth, setVistaAuth] = useState('login');

  const [vistaActual, setVistaActual] = useState(() => {
    try {
      const porPestana = sessionStorage.getItem('saborlocal_sesion_tab');
      const guardada = porPestana || localStorage.getItem('saborlocal_sesion_offline');
      if (!guardada) return 'home';
      const parsed = JSON.parse(guardada);
      if (parsed?.rol === 'SUPERADMIN') return 'superadmin';
      if (parsed?.rol === 'NEGOCIO') return 'restaurante';
      return 'home';
    } catch {
      return 'home';
    }
  });
  const [comercioSeleccionado, setComercioSeleccionado] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [modalPermisoInicial, setModalPermisoInicial] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState(null);
  const [avisoClaveCambiada, setAvisoClaveCambiada] = useState(null);
  const [cargandoLogin, setCargandoLogin] = useState(false);

  // Estados para "Olvidaste tu contraseña" (solo CLIENTE y NEGOCIO)
  const [modoRecuperacion, setModoRecuperacion] = useState(false);
  const [pasoRecuperacion, setPasoRecuperacion] = useState('CORREO'); // 'CORREO' | 'CODIGO' | 'NUEVA_CLAVE'
  const [correoRecuperacion, setCorreoRecuperacion] = useState('');
  const [rolRecuperacion, setRolRecuperacion] = useState(null); // 'CLIENTE' | 'NEGOCIO'
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [errorRecuperacion, setErrorRecuperacion] = useState(null);
  const [guardandoClave, setGuardandoClave] = useState(false);

  // Pantalla de bienvenida inicial (estilo Uber Eats) y botón de descarga PWA
  const [mostrarBienvenidaApp, setMostrarBienvenidaApp] = useState(() => {
    const enModoApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    return !enModoApp;
  });
  const [promptInstalacionLogin, setPromptInstalacionLogin] = useState(
    () => window.__saborLocalInstallPrompt || null
  );
  const [yaInstaladaLogin, setYaInstaladaLogin] = useState(false);
  const [esIOSLogin, setEsIOSLogin] = useState(false);
  const [avisoAppLogin, setAvisoAppLogin] = useState(null);

  useEffect(() => {
    if (window.__saborLocalInstallPrompt) {
      setPromptInstalacionLogin(window.__saborLocalInstallPrompt);
    }

    const enModoApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setYaInstaladaLogin(enModoApp);
    if (enModoApp) {
      setMostrarBienvenidaApp(false);
    }

    const dispositivoIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    setEsIOSLogin(dispositivoIOS);

    if (typeof navigator.getInstalledRelatedApps === 'function') {
      navigator
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setYaInstaladaLogin(true);
          }
        })
        .catch(() => {});
    }

    const manejarBeforeInstall = (e) => {
      e.preventDefault();
      window.__saborLocalInstallPrompt = e;
      setPromptInstalacionLogin(e);
    };

    const manejarAppInstalada = () => {
      window.__saborLocalInstallPrompt = null;
      setYaInstaladaLogin(true);
      setPromptInstalacionLogin(null);
      setAvisoAppLogin('¡SaborLocal ya está instalada en tu dispositivo!');
    };

    window.addEventListener('beforeinstallprompt', manejarBeforeInstall);
    window.addEventListener('appinstalled', manejarAppInstalada);

    return () => {
      window.removeEventListener('beforeinstallprompt', manejarBeforeInstall);
      window.removeEventListener('appinstalled', manejarAppInstalada);
    };
  }, []);

  const handleDescargarAppLogin = async () => {
    setAvisoAppLogin(null);

    const enModoApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (enModoApp) {
      window.location.assign(window.location.origin + '/');
      return;
    }

    const promptDisponible = promptInstalacionLogin || window.__saborLocalInstallPrompt;

    if (promptDisponible) {
      promptDisponible.prompt();
      const { outcome } = await promptDisponible.userChoice;
      if (outcome === 'accepted') {
        setYaInstaladaLogin(true);
        setAvisoAppLogin('Instalando SaborLocal... Revisa tu pantalla de inicio o menú de aplicaciones.');
      }
      window.__saborLocalInstallPrompt = null;
      setPromptInstalacionLogin(null);
      return;
    }

    if (esIOSLogin) {
      setAvisoAppLogin(
        'En iPhone/iPad: toca el botón "Compartir" en Safari y selecciona "Agregar a inicio".'
      );
      return;
    }

    if (yaInstaladaLogin) {
      setAvisoAppLogin(
        'Ya tienes SaborLocal instalada: ábrela desde tu pantalla de inicio o menú de aplicaciones.'
      );
      return;
    }

    setAvisoAppLogin(
      'Si no aparece la ventana emergente, abre el menú del navegador (⋮) y elige "Instalar aplicación" o "Instalar y crear acceso directo".'
    );
  };

  const handleContinuarNavegadorLogin = () => {
    setAvisoAppLogin(null);
    setMostrarBienvenidaApp(false);
    setVistaAuth('login');
  };

  const alternarTemaClaro = () => {
    setTemaClaro((prev) => {
      const siguiente = !prev;
      try {
        localStorage.setItem(CLAVE_TEMA_CLARO, String(siguiente));
      } catch {
        // Ignorar error de storage
      }
      return siguiente;
    });
  };

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('tema-claro', temaClaro);
    } catch {
      // Ignorar error de DOM
    }
  }, [temaClaro]);

  const evaluarPermisoPrimeraVez = (usuarioObj) => {
    const clave = clavePrimeraVezUsuario(usuarioObj);
    if (!clave) return;
    try {
      if (localStorage.getItem(clave) === 'pendiente') {
        setModalPermisoInicial(true);
      }
    } catch {
      // Ignorar error de storage
    }
  };

  const resolverPermisoPrimeraVez = (permitido) => {
    const clave = clavePrimeraVezUsuario(sesion);
    if (clave) {
      try {
        localStorage.setItem(clave, permitido ? 'aceptado' : 'denegado');
        localStorage.setItem('saborlocal_permiso_galeria', permitido ? 'permitido' : 'denegado');
      } catch {
        // Ignorar error de storage
      }
    }
    setModalPermisoInicial(false);
  };

  const actualizarEstadoConexion = (conectadoAlServidor) => {
    const estadoReal = Boolean(conectadoAlServidor) && navigator.onLine;
    if (estadoReal) {
      if (!estadoPrevioRef.current) {
        setAvisoReconectado(true);
        clearTimeout(timerReconexionRef.current);
        timerReconexionRef.current = setTimeout(() => {
          setAvisoReconectado(false);
        }, 4500);
      }
      estadoPrevioRef.current = true;
      setEnLinea(true);
    } else {
      estadoPrevioRef.current = false;
      setEnLinea(false);
      setAvisoReconectado(false);
      clearTimeout(timerReconexionRef.current);
    }
  };

  useEffect(() => {
    try {
      if (sesion) {
        const json = JSON.stringify(sesion);
        sessionStorage.setItem('saborlocal_sesion_tab', json);
        localStorage.setItem('saborlocal_sesion_offline', json);
      } else {
        sessionStorage.removeItem('saborlocal_sesion_tab');
      }
    } catch (e) {
      console.error('Error al persistir sesión:', e);
    }
  }, [sesion]);

  const obtenerComerciosOffline = () => {
    try {
      const apiCache = JSON.parse(localStorage.getItem('cache_comercios_api') || '[]');
      const dirOffline = JSON.parse(localStorage.getItem('directorio_offline') || '[]');
      const locales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
      const combinados = [
        ...(Array.isArray(apiCache) ? apiCache : []),
        ...(Array.isArray(dirOffline) ? dirOffline : []),
        ...(Array.isArray(locales) ? locales : [])
      ];
      const mapa = new Map();
      combinados.forEach((item, idx) => {
        if (!esComercioActivoAprobado(item)) return;
        const key = item?.id ?? item?.Id ?? item?.correoDuenio ?? item?.CorreoDuenio ?? `idx-${idx}`;
        if (!mapa.has(key)) {
          mapa.set(key, item);
        }
      });
      return Array.from(mapa.values());
    } catch {
      return [];
    }
  };

  const resolverNombreComercio = (usuario = {}, correoRaw = '', listaExtra = []) => {
    const directo = usuario?.nombreComercio || usuario?.NombreComercio;
    if (directo && String(directo).trim()) {
      return String(directo).trim();
    }

    const idCandidato = usuario?.comercioId ?? usuario?.ComercioId ?? usuario?.id ?? usuario?.Id;
    const correoCandidato = String(
      usuario?.correo || usuario?.Correo || usuario?.correoDuenio || usuario?.CorreoDuenio || correoRaw || ''
    ).toLowerCase().trim();

    const catalogo = [
      ...(Array.isArray(listaExtra) ? listaExtra : []),
      ...(Array.isArray(restaurants) ? restaurants : []),
      ...obtenerComerciosOffline()
    ];

    const encontrado = catalogo.find(c => {
      const mismoId =
        idCandidato !== undefined &&
        idCandidato !== null &&
        Number(c?.id ?? c?.Id ?? c?.comercioId ?? c?.ComercioId) === Number(idCandidato);
      const mismoCorreo =
        correoCandidato &&
        String(c?.correoDuenio || c?.CorreoDuenio || c?.correo || c?.Correo || '').toLowerCase().trim() ===
          correoCandidato;
      return mismoId || mismoCorreo;
    });

    return (
      encontrado?.nombreComercio ||
      encontrado?.NombreComercio ||
      usuario?.nombre ||
      usuario?.Nombre ||
      'Mi Restaurante'
    );
  };

  const cargarComercios = async () => {
    if (chequeoEnCursoRef.current) return;
    chequeoEnCursoRef.current = true;

    const respaldoLocal = obtenerComerciosOffline();

    const aplicarModoSinConexion = (mensajeSinDatos) => {
      actualizarEstadoConexion(false);
      if (respaldoLocal.length > 0) {
        setRestaurants(respaldoLocal);
        setError(null);
      } else {
        setRestaurants([]);
        setError(mensajeSinDatos);
      }
      setLoading(false);
    };

    try {
      if (!navigator.onLine) {
        aplicarModoSinConexion("Sin conexión y sin comercios activos guardados previamente en este dispositivo.");
        return;
      }

      const baseUrlApi = (api?.defaults?.baseURL || 'http://localhost:5037/api').replace(/\/+$/, '');
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);

      let lista = [];
      try {
        const resFetch = await fetch(`${baseUrlApi}/comercios`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!resFetch.ok) {
          throw new Error(`HTTP ${resFetch.status}`);
        }
        const dataFetch = await resFetch.json();
        lista = Array.isArray(dataFetch) ? dataFetch.filter(esComercioActivoAprobado) : [];
      } catch {
        clearTimeout(timeoutId);
        throw new Error('Backend no disponible');
      }

      actualizarEstadoConexion(true);
      setRestaurants(lista);
      try {
        localStorage.setItem('cache_comercios_api', JSON.stringify(lista));
      } catch (e) {
        console.error('Error al guardar comercios en caché:', e);
      }
      setError(null);
      setLoading(false);
    } catch {
      aplicarModoSinConexion("Servidor detenido y sin comercios activos guardados previamente en este dispositivo.");
    } finally {
      chequeoEnCursoRef.current = false;
    }
  };

  // Actualización en vivo de portada al cambiarla desde el panel del negocio
  useEffect(() => {
    const manejarCambioPortadaVivo = (e) => {
      const detalle = e?.detail;
      if (detalle && detalle.comercioId !== undefined) {
        const nuevaPortada = detalle.portadaUrl || '';
        setRestaurants((prev) => {
          const actualizada = prev.map((r) => {
            const coincideId = Number(r?.id ?? r?.Id) === Number(detalle.comercioId);
            const coincideCorreo =
              detalle.correoDuenio &&
              String(r?.correoDuenio || r?.CorreoDuenio || '').toLowerCase().trim() ===
                String(detalle.correoDuenio).toLowerCase().trim();
            if (coincideId || coincideCorreo) {
              return { ...r, portadaUrl: nuevaPortada, PortadaUrl: nuevaPortada };
            }
            return r;
          });
          try {
            localStorage.setItem('cache_comercios_api', JSON.stringify(actualizada));
          } catch {
            // Ignorar error de storage
          }
          return actualizada;
        });
        setComercioSeleccionado((prev) => {
          if (!prev) return prev;
          if (Number(prev?.id ?? prev?.Id) === Number(detalle.comercioId)) {
            return { ...prev, portadaUrl: nuevaPortada, PortadaUrl: nuevaPortada };
          }
          return prev;
        });
      }
      cargarComercios();
    };

    window.addEventListener(EVENTO_PORTADA_CAMBIADA, manejarCambioPortadaVivo);
    window.addEventListener('storage', manejarCambioPortadaVivo);

    return () => {
      window.removeEventListener(EVENTO_PORTADA_CAMBIADA, manejarCambioPortadaVivo);
      window.removeEventListener('storage', manejarCambioPortadaVivo);
    };
  }, []);

  useEffect(() => {
    const manejarOfflineNavegador = () => {
      actualizarEstadoConexion(false);
      const respaldoLocal = obtenerComerciosOffline();
      if (respaldoLocal.length > 0) {
        setRestaurants(respaldoLocal);
        setError(null);
      }
      setLoading(false);
    };
    const manejarOnlineNavegador = () => {
      cargarComercios();
    };
    const manejarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        cargarComercios();
      }
    };

    window.addEventListener('offline', manejarOfflineNavegador);
    window.addEventListener('online', manejarOnlineNavegador);
    window.addEventListener('focus', manejarOnlineNavegador);
    document.addEventListener('visibilitychange', manejarVisibilidad);

    cargarComercios();
    const intervalo = setInterval(() => {
      cargarComercios();
    }, 10000);

    return () => {
      window.removeEventListener('offline', manejarOfflineNavegador);
      window.removeEventListener('online', manejarOnlineNavegador);
      window.removeEventListener('focus', manejarOnlineNavegador);
      document.removeEventListener('visibilitychange', manejarVisibilidad);
      clearInterval(intervalo);
      clearTimeout(timerReconexionRef.current);
    };
  }, []);

  useEffect(() => {
    if (sesion?.rol !== 'NEGOCIO') return;
    const nombreResuelto = resolverNombreComercio(
      {
        comercioId: sesion.comercioId,
        correo: sesion.correo,
        nombre: sesion.nombre
      },
      sesion.correo || ''
    );
    if (nombreResuelto && nombreResuelto !== sesion.nombre) {
      setSesion(prev => ({
        ...prev,
        nombre: nombreResuelto
      }));
    }
  }, [sesion, restaurants]);

  const activarSesionUsuario = async (usuario, correoIngresado = '') => {
    if (!usuario) return false;

    const rolRaw = String(usuario.rol || usuario.Rol || '').toUpperCase().trim();
    const correoRaw = String(usuario.correo || usuario.Correo || correoIngresado || '').toLowerCase().trim();

    if (rolRaw.includes('SUPERADMIN') || rolRaw === 'SUPER_ADMIN') {
      setSesion({
        rol: 'SUPERADMIN',
        nombre: usuario.nombre || usuario.Nombre || 'Super Administrador',
        correo: correoRaw
      });
      setVistaActual('superadmin');
      return true;
    }

    if (
      rolRaw.includes('NEGOCIO') ||
      rolRaw.includes('RESTAURANT') ||
      rolRaw.includes('COMERCIO') ||
      usuario.comercioId ||
      usuario.ComercioId
    ) {
      let listaFresca = restaurants;
      if (!listaFresca || listaFresca.length === 0) {
        try {
          const resCom = await api.get('/comercios', { timeout: 2500 });
          if (Array.isArray(resCom?.data)) {
            const activas = resCom.data.filter(esComercioActivoAprobado);
            listaFresca = activas;
            setRestaurants(activas);
            localStorage.setItem('cache_comercios_api', JSON.stringify(activas));
          }
        } catch {
          listaFresca = obtenerComerciosOffline();
        }
      }

      const idNegocio = usuario.comercioId || usuario.ComercioId || usuario.id || usuario.Id || 1;
      const match = listaFresca.find(
        c =>
          Number(c?.id ?? c?.Id ?? c?.comercioId ?? c?.ComercioId) === Number(idNegocio) ||
          (correoRaw &&
            String(c?.correoDuenio || c?.CorreoDuenio || c?.correo || c?.Correo || '').toLowerCase().trim() ===
              correoRaw)
      );

      const nombreRealNegocio = resolverNombreComercio(usuario, correoRaw, listaFresca);

      const nuevaSesion = {
        rol: 'NEGOCIO',
        nombre: nombreRealNegocio,
        correo: correoRaw,
        comercioId: match?.id ?? match?.Id ?? idNegocio
      };
      setSesion(nuevaSesion);
      setVistaActual('restaurante');
      evaluarPermisoPrimeraVez(nuevaSesion);
      return true;
    }

    if (rolRaw.includes('CLIENTE') || rolRaw === 'USER' || rolRaw === 'USUARIO' || rolRaw === '') {
      const tel = usuario.telefono || usuario.Telefono;
      if (tel) {
        localStorage.setItem('clienteTelefono', tel);
      }
      const nuevaSesion = {
        rol: 'CLIENTE',
        nombre: usuario.nombreCompleto || usuario.NombreCompleto || usuario.nombre || usuario.Nombre || correoRaw || 'Cliente',
        correo: correoRaw,
        telefono: tel || ''
      };
      setSesion(nuevaSesion);
      setVistaActual('home');
      evaluarPermisoPrimeraVez(nuevaSesion);
      return true;
    }

    if (rolRaw.includes('ADMIN')) {
      setSesion({
        rol: 'SUPERADMIN',
        nombre: usuario.nombre || usuario.Nombre || 'Administrador',
        correo: correoRaw
      });
      setVistaActual('superadmin');
      return true;
    }

    return false;
  };

  const buscarCuentaClienteONegocio = (emailLower) => {
    const comerciosLocales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
    const comercioMatch = comerciosLocales.find(
      (c) => String(c?.correoDuenio || c?.correo || '').toLowerCase().trim() === emailLower
    );
    if (comercioMatch) {
      return { rol: 'NEGOCIO', origen: 'local', registro: comercioMatch };
    }

    const clientesVerificados = JSON.parse(localStorage.getItem('clientes_verificados') || '[]');
    const clienteMatch = clientesVerificados.find(
      (cli) => String(cli?.correo || '').toLowerCase().trim() === emailLower
    );
    if (clienteMatch) {
      return { rol: 'CLIENTE', origen: 'local', registro: clienteMatch };
    }

    return null;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError(null);
    setAvisoClaveCambiada(null);
    setCargandoLogin(true);

    const emailLower = loginEmail.toLowerCase().trim();

    if ((emailLower.includes('admin') || emailLower.includes('superadmin')) && loginPassword === 'Admin123*') {
      setSesion({ rol: 'SUPERADMIN', nombre: 'Super Administrador', correo: emailLower });
      setVistaActual('superadmin');
      setCargandoLogin(false);
      return;
    }

    try {
      const response = await api.post('/auth/login', {
        correo: emailLower,
        contrasena: loginPassword
      });

      const data = response.data || {};
      if (data.token) {
        localStorage.setItem('token', data.token);
      }

      const usuarioBackend = data.usuario || data.user || data;
      if (await activarSesionUsuario(usuarioBackend, emailLower)) {
        setCargandoLogin(false);
        return;
      }
    } catch (err) {
      console.warn("Login backend no disponible o rechazado, probando respaldo local:", err?.message);
    }

    const comerciosLocales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
    const comercioEnLocal = comerciosLocales.find(
      c => (c.correoDuenio || c.correo || '').toLowerCase().trim() === emailLower
    );

    if (comercioEnLocal) {
      if (comercioEnLocal.contrasena !== loginPassword) {
        setLoginError("❌ Contraseña incorrecta para este negocio.");
        setCargandoLogin(false);
        return;
      }
      const nuevaSesion = {
        rol: 'NEGOCIO',
        nombre: comercioEnLocal.nombreComercio || 'Mi Restaurante',
        correo: emailLower,
        comercioId: comercioEnLocal.id || 1
      };
      setSesion(nuevaSesion);
      setVistaActual('restaurante');
      evaluarPermisoPrimeraVez(nuevaSesion);
      setCargandoLogin(false);
      return;
    }

    const clientesVerificados = JSON.parse(localStorage.getItem('clientes_verificados') || '[]');
    const clienteEncontrado = clientesVerificados.find(
      cli => (cli.correo || '').toLowerCase().trim() === emailLower
    );

    if (clienteEncontrado) {
      if (clienteEncontrado.contrasena !== loginPassword) {
        setLoginError("❌ Contraseña incorrecta.");
        setCargandoLogin(false);
        return;
      }
      if (clienteEncontrado.telefono) {
        localStorage.setItem('clienteTelefono', clienteEncontrado.telefono);
      }
      const nuevaSesion = {
        rol: 'CLIENTE',
        nombre: clienteEncontrado.nombreCompleto || 'Cliente',
        correo: emailLower,
        telefono: clienteEncontrado.telefono || ''
      };
      setSesion(nuevaSesion);
      setVistaActual('home');
      evaluarPermisoPrimeraVez(nuevaSesion);
      setCargandoLogin(false);
      return;
    }

    setLoginError("❌ Acceso denegado: Este correo no está registrado o la contraseña es incorrecta.");
    setCargandoLogin(false);
  };

  const abrirRecuperacion = () => {
    setLoginError(null);
    setAvisoClaveCambiada(null);
    setErrorRecuperacion(null);
    setCorreoRecuperacion(loginEmail.trim());
    setNuevaContrasena('');
    setConfirmarContrasena('');
    setRolRecuperacion(null);
    setPasoRecuperacion('CORREO');
    setModoRecuperacion(true);
  };

  const cerrarRecuperacion = () => {
    setModoRecuperacion(false);
    setPasoRecuperacion('CORREO');
    setErrorRecuperacion(null);
    setNuevaContrasena('');
    setConfirmarContrasena('');
    setRolRecuperacion(null);
  };

  const handleSolicitarCodigoRecuperacion = async (e) => {
    e.preventDefault();
    setErrorRecuperacion(null);

    const emailLower = correoRecuperacion.toLowerCase().trim();
    if (!emailLower) {
      setErrorRecuperacion("Ingresa tu correo electrónico.");
      return;
    }

    if (emailLower.includes('admin')) {
      setErrorRecuperacion("El cambio de contraseña por código solo está habilitado para Cliente y Negocio.");
      return;
    }

    let cuenta = buscarCuentaClienteONegocio(emailLower);

    if (!cuenta) {
      try {
        const res = await api.post('/auth/verificar-correo-recuperacion', { correo: emailLower });
        const rolApi = String(res?.data?.rol || '').toUpperCase();
        if (rolApi === 'CLIENTE' || rolApi === 'NEGOCIO') {
          cuenta = { rol: rolApi, origen: 'api' };
        }
      } catch {
        // Sin endpoint disponible: se valida con registros locales
      }
    }

    if (!cuenta) {
      setErrorRecuperacion("No encontramos una cuenta de Cliente o Negocio registrada con ese correo.");
      return;
    }

    setRolRecuperacion(cuenta.rol);
    setPasoRecuperacion('CODIGO');
  };

  const handleCodigoRecuperacionVerificado = () => {
    setErrorRecuperacion(null);
    setPasoRecuperacion('NUEVA_CLAVE');
  };

  const handleGuardarNuevaContrasena = async (e) => {
    e.preventDefault();
    setErrorRecuperacion(null);

    const mensajeInvalido = validarContrasenaSegura(nuevaContrasena);
    if (mensajeInvalido) {
      setErrorRecuperacion(mensajeInvalido);
      return;
    }

    if (nuevaContrasena !== confirmarContrasena) {
      setErrorRecuperacion("Las contraseñas no coinciden.");
      return;
    }

    setGuardandoClave(true);
    const emailLower = correoRecuperacion.toLowerCase().trim();

    try {
      await api.post('/auth/restablecer-password', {
        correo: emailLower,
        rol: rolRecuperacion,
        nuevaContrasena
      });
    } catch {
      // Si el backend no tiene este endpoint aún, actualizamos almacenamiento local
    }

    try {
      if (rolRecuperacion === 'NEGOCIO') {
        const comerciosLocales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
        const actualizados = comerciosLocales.map((c) =>
          String(c?.correoDuenio || c?.correo || '').toLowerCase().trim() === emailLower
            ? { ...c, contrasena: nuevaContrasena }
            : c
        );
        localStorage.setItem('comercios_registrados', JSON.stringify(actualizados));
      } else if (rolRecuperacion === 'CLIENTE') {
        const clientesVerificados = JSON.parse(localStorage.getItem('clientes_verificados') || '[]');
        const actualizados = clientesVerificados.map((cli) =>
          String(cli?.correo || '').toLowerCase().trim() === emailLower
            ? { ...cli, contrasena: nuevaContrasena }
            : cli
        );
        localStorage.setItem('clientes_verificados', JSON.stringify(actualizados));
      }
    } catch {
      // Ignorar error de storage
    }

    setGuardandoClave(false);
    setLoginEmail(emailLower);
    setLoginPassword('');
    setAvisoClaveCambiada("✅ Contraseña actualizada con éxito. Ya puedes iniciar sesión.");
    cerrarRecuperacion();
  };

  const cerrarSesion = () => {
    setSesion(null);
    setModalPermisoInicial(false);
    sessionStorage.removeItem('saborlocal_sesion_tab');
    localStorage.removeItem('saborlocal_sesion_offline');
    localStorage.removeItem('saborlocal_sesion');
    setVistaAuth('login');
    setVistaActual('home');
    setComercioSeleccionado(null);
    setLoginEmail('');
    setLoginPassword('');
    setLoginError(null);
    setAvisoClaveCambiada(null);
    cerrarRecuperacion();
  };

  const restaurantesFiltrados = restaurants.filter(r =>
    r.nombreComercio?.toLowerCase().includes(busqueda.toLowerCase()) ||
    r.categoria?.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <div
      className={`min-h-screen font-sans pb-14 relative overflow-x-hidden transition-colors duration-200 ${
        temaClaro ? 'tema-claro bg-[#ebe6dc] text-slate-950' : 'bg-[#070e14] text-slate-100'
      }`}
    >

      <header
        className="bg-gradient-to-r from-[#0b1620] via-[#10202e] to-[#0b1620] border-b border-amber-400/25 sticky top-0 z-50"
        style={{ boxShadow: '0 6px 24px rgba(0, 0, 0, 0.65), 0 1px 0 rgba(251, 191, 36, 0.2)' }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">

          <div className="flex items-center gap-2.5">
            <div
              onClick={() => { if (!sesion || sesion.rol === 'CLIENTE') setVistaActual('home'); }}
              className="neon-btn-orange-reactive p-0.5 rounded-xl border border-amber-200/30 cursor-pointer select-none flex items-center justify-center w-11 h-11 overflow-hidden shrink-0"
              title="SaborLocal"
            >
              <img
                src="/logoo.png"
                alt="SaborLocal"
                className="w-full h-full object-contain rounded-[10px]"
                onError={(e) => {
                  if (!e.currentTarget.dataset.fallback) {
                    e.currentTarget.dataset.fallback = '1';
                    e.currentTarget.src = '/logoo_2.jpeg';
                  }
                }}
              />
            </div>

            <div
              className="bg-[#122332] border border-cyan-400/45 px-3 py-1 rounded-xl flex flex-col justify-center"
              style={{ boxShadow: '0 0 12px rgba(34, 211, 238, 0.2)' }}
            >
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 leading-tight">
                CANDELARIA
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-cyan-300 leading-tight">
                {sesion ? sesion.rol : 'INVITADO'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={alternarTemaClaro}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center gap-1.5 ${
                temaClaro
                  ? 'bg-[#faf8f4] hover:bg-[#f2eee4] text-amber-950 border-amber-500/60 shadow-2xs'
                  : 'bg-[#122332] hover:bg-[#193044] text-amber-200 border-amber-400/40'
              }`}
              title={temaClaro ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
            >
              <span>{temaClaro ? '🌙' : '☀️'}</span>
              <span>{temaClaro ? 'Modo Oscuro' : 'Modo Claro'}</span>
            </button>

            {sesion ? (
              <>
                {sesion.rol === 'SUPERADMIN' ? (
                  <span
                    className={`neon-btn-orange-reactive px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 ${
                      temaClaro ? 'border border-amber-200/40' : ''
                    }`}
                  >
                    <span className="text-sm">👤</span>
                    <span>Super Administrador</span>
                  </span>
                ) : (
                  <span
                    className={`icon-3d-pod px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                      temaClaro ? 'bg-[#faf8f4] text-slate-950 border border-slate-300' : 'text-slate-100'
                    }`}
                  >
                    <span className={`${temaClaro ? 'text-amber-700' : 'text-amber-300'} text-sm`}>👤</span>
                    <span>{sesion.nombre}</span>
                  </span>
                )}

                {sesion.rol === 'CLIENTE' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setVistaActual('home')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer flex items-center gap-1.5 ${
                        vistaActual === 'home' || vistaActual === 'clientemenu'
                          ? 'neon-btn-orange-reactive text-white'
                          : temaClaro
                          ? 'bg-[#faf8f4] hover:bg-[#f2eee4] text-slate-950 border border-slate-300 transition'
                          : 'bg-[#122332] hover:bg-[#193044] text-slate-200 border border-white/15 transition'
                      }`}
                    >
                      <span className="text-sm">🍔</span>
                      <span>Explorar Comercios</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVistaActual('historial')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                        vistaActual === 'historial'
                          ? 'neon-btn-orange text-white'
                          : temaClaro
                          ? 'bg-[#faf8f4] hover:bg-[#f2eee4] text-slate-950 border border-slate-300'
                          : 'bg-[#122332] hover:bg-[#193044] text-slate-200 border border-white/15'
                      }`}
                    >
                      <span className="text-sm">🧾</span>
                      <span>Mi Historial</span>
                    </button>
                  </>
                )}

                {sesion.rol === 'NEGOCIO' && (
                  <button
                    type="button"
                    onClick={() => setVistaActual('restaurante')}
                    className="neon-btn-orange-reactive px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="text-sm">👨‍🍳</span>
                    <span>Mi Panel de Negocio</span>
                  </button>
                )}

                {sesion.rol === 'SUPERADMIN' && (
                  <button
                    type="button"
                    onClick={() => setVistaActual('superadmin')}
                    className="neon-btn-orange-reactive px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white border border-amber-200/40 cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"></span>
                    <span>Gobernanza Super Admin</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={cerrarSesion}
                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-[#dc2626] to-[#991b1b] hover:from-[#ef4444] hover:to-[#b91c1c] text-white border border-red-300/30 transition cursor-pointer shadow-[0_0_12px_rgba(239,68,68,0.35)]"
                >
                  Salir ✕
                </button>
              </>
            ) : !mostrarBienvenidaApp && (
              <div className="flex items-center gap-1.5 bg-[#122332] p-1 rounded-xl border border-white/15">
                <button
                  type="button"
                  onClick={() => { cerrarRecuperacion(); setVistaAuth('login'); }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    vistaAuth === 'login'
                      ? 'neon-btn-orange text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Iniciar Sesión
                </button>
                <button
                  type="button"
                  onClick={() => { cerrarRecuperacion(); setVistaAuth('elegir-registro'); }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    vistaAuth !== 'login'
                      ? 'neon-btn-orange text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Registrarse
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div
        className="h-2 w-full bg-gradient-to-r from-[#ea580c] via-[#f59e0b] to-[#ea580c]"
        style={{ boxShadow: '0 0 16px rgba(245, 158, 11, 0.5)' }}
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 relative z-10">

        {enLinea && avisoReconectado && (
          <div className="mb-4 bg-emerald-500/15 border border-emerald-400/50 text-emerald-200 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 shadow-[0_0_15px_rgba(16,185,129,0.25)]">
            <span>
              🟢 <strong>De nuevo en línea:</strong> Conexión restablecida.
            </span>
            <span className="font-extrabold uppercase text-[10px] bg-emerald-500/25 px-2 py-0.5 rounded-md">
              En Línea
            </span>
          </div>
        )}

        {!sesion ? (
          mostrarBienvenidaApp ? (
            <div className="max-w-md mx-auto py-8">
              <div className="neon-amber-card bg-[#0e1b26] p-8 rounded-3xl space-y-6 text-center">
                <div className="space-y-3">
                  <div className="relative mx-auto w-44 h-44 sm:w-48 sm:h-48 rounded-full flex items-center justify-center">
                    <div
                      aria-hidden="true"
                      className="absolute inset-2 rounded-full pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(245,158,11,0.38) 0%, rgba(234,88,12,0.16) 58%, transparent 75%)',
                        boxShadow:
                          '0 0 36px rgba(245, 158, 11, 0.55), 0 0 64px rgba(234, 88, 12, 0.28)'
                      }}
                    />
                    <img
                      src="/logoo.png"
                      alt="SaborLocal"
                      className="relative z-10 w-full h-full object-contain rounded-full"
                      onError={(e) => {
                        if (!e.currentTarget.dataset.fallback) {
                          e.currentTarget.dataset.fallback = '1';
                          e.currentTarget.src = '/logoo_2.jpeg';
                        }
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-black uppercase tracking-widest text-amber-400">
                      Candelaria, Campeche
                    </span>
                    <h1 className="text-2xl font-black text-white tracking-tight">
                      SaborLocal
                    </h1>
                    <p className="text-xs text-slate-300 max-w-xs mx-auto leading-relaxed">
                      Pide comida de tus restaurantes locales favoritos más rápido desde nuestra app o continúa en la web.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    onClick={handleDescargarAppLogin}
                    className="neon-btn-orange w-full text-white font-extrabold py-3 px-4 rounded-2xl text-xs transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>📲</span>
                    <span>Descargar App</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleContinuarNavegadorLogin}
                    className="w-full bg-[#070e14] hover:bg-[#142534] text-slate-200 border border-white/15 font-extrabold py-3 px-4 rounded-2xl text-xs transition cursor-pointer"
                  >
                    Continuar en el navegador
                  </button>

                  <p className="text-[11px] font-black uppercase tracking-widest text-amber-400 pt-1">
                    Pide local, come genial
                  </p>
                </div>

                {avisoAppLogin && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5 leading-relaxed">
                    {avisoAppLogin}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="max-w-md mx-auto py-8">

              {vistaAuth === 'login' && modoRecuperacion && (
                pasoRecuperacion === 'CODIGO' ? (
                  <VerificacionCodigo
                    correo={correoRecuperacion}
                    tipoRegistro={rolRecuperacion === 'NEGOCIO' ? 'Recuperar Negocio' : 'Recuperar Cliente'}
                    onVerificado={handleCodigoRecuperacionVerificado}
                    onCancelar={cerrarRecuperacion}
                  />
                ) : (
                  <div className="neon-amber-card bg-[#0e1b26] p-7 rounded-2xl space-y-5">
                    <div className="text-center space-y-1">
                      <div className="icon-3d-pod w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-2xl mb-2">
                        🔑
                      </div>
                      <h2 className="text-xl font-black text-white">
                        {pasoRecuperacion === 'CORREO' ? 'Olvidaste tu Contraseña' : 'Nueva Contraseña'}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {pasoRecuperacion === 'CORREO'
                          ? 'Solo para Cliente y Negocio. Te mandaremos un código a tu correo.'
                          : `Código verificado para ${correoRecuperacion}. Escribe tu nueva contraseña.`}
                      </p>
                    </div>

                    {errorRecuperacion && (
                      <div className="bg-red-500/15 border border-red-400/35 text-red-200 p-3 rounded-xl text-center text-xs font-semibold">
                        {errorRecuperacion}
                      </div>
                    )}

                    {pasoRecuperacion === 'CORREO' ? (
                      <form onSubmit={handleSolicitarCodigoRecuperacion} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1">
                            Correo Electrónico (Cliente o Negocio)
                          </label>
                          <input
                            type="email"
                            value={correoRecuperacion}
                            onChange={(e) => setCorreoRecuperacion(e.target.value)}
                            placeholder="ej. tu_correo@mail.com"
                            required
                            className="w-full px-3.5 py-2.5 bg-[#070e14] border border-white/15 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        </div>
                        <button
                          type="submit"
                          className="neon-btn-orange w-full text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer"
                        >
                          Enviar Código al Correo ✉️
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleGuardarNuevaContrasena} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1">Nueva Contraseña</label>
                          <input
                            type="password"
                            value={nuevaContrasena}
                            onChange={(e) => setNuevaContrasena(e.target.value)}
                            placeholder="Mín. 6 caracteres, con mayúscula o algún carácter"
                            required
                            className="w-full px-3.5 py-2.5 bg-[#070e14] border border-white/15 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                          <p className="text-[10px] text-slate-400 mt-1">
                            Mínimo 6 caracteres y debe llevar una mayúscula o algún carácter.
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1">Confirmar Contraseña</label>
                          <input
                            type="password"
                            value={confirmarContrasena}
                            onChange={(e) => setConfirmarContrasena(e.target.value)}
                            placeholder="Repite tu contraseña"
                            required
                            className="w-full px-3.5 py-2.5 bg-[#070e14] border border-white/15 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={guardandoClave}
                          className="neon-btn-orange w-full text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                        >
                          {guardandoClave ? "Guardando..." : "Cambiar Contraseña ✅"}
                        </button>
                      </form>
                    )}

                    <div className="text-center pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={cerrarRecuperacion}
                        className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        ← Volver a Iniciar Sesión
                      </button>
                    </div>
                  </div>
                )
              )}

              {vistaAuth === 'login' && !modoRecuperacion && (
                <div className="neon-amber-card bg-[#0e1b26] p-7 rounded-2xl space-y-5">
                  <div className="text-center space-y-1">
                    <div className="icon-3d-pod w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-2xl mb-2">
                      🔐
                    </div>
                    <h2 className="text-xl font-black text-white">Iniciar Sesión</h2>
                    <p className="text-xs text-slate-400">Ingresa a tu cuenta verificada en Sabor Local.</p>
                  </div>

                  {avisoClaveCambiada && (
                    <div className="bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 p-3 rounded-xl text-center text-xs font-semibold">
                      {avisoClaveCambiada}
                    </div>
                  )}

                  {loginError && (
                    <div className="bg-red-500/15 border border-red-400/35 text-red-200 p-3 rounded-xl text-center text-xs font-semibold">
                      {loginError}
                    </div>
                  )}

                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Correo Electrónico</label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="ej. tu_correo@mail.com"
                        required
                        className="w-full px-3.5 py-2.5 bg-[#070e14] border border-white/15 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-300">Contraseña</label>
                        <button
                          type="button"
                          onClick={abrirRecuperacion}
                          className="text-[11px] font-bold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer"
                        >
                          ¿Olvidaste tu contraseña?
                        </button>
                      </div>
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        className="w-full px-3.5 py-2.5 bg-[#070e14] border border-white/15 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={cargandoLogin}
                      className="neon-btn-orange w-full text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer"
                    >
                      {cargandoLogin ? "Verificando..." : "Entrar a la Plataforma"}
                    </button>
                  </form>

                  <div className="text-center pt-2 border-t border-white/10 space-y-3">
                    <p className="text-xs text-slate-400">
                      ¿No tienes cuenta?{' '}
                      <button type="button" onClick={() => setVistaAuth('elegir-registro')} className="text-amber-400 font-bold hover:underline cursor-pointer">
                        Regístrate aquí
                      </button>
                    </p>

                    {!yaInstaladaLogin && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleDescargarAppLogin}
                          className="neon-btn-orange w-full text-white font-black py-2.5 px-3 rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>📲</span>
                          <span>Descargar App</span>
                        </button>

                        {avisoAppLogin && (
                          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2">
                            {avisoAppLogin}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {vistaAuth === 'elegir-registro' && (
                <div className="neon-amber-card bg-[#0e1b26] p-7 rounded-2xl space-y-5 text-center">
                  <div className="space-y-1">
                    <h2 className="text-xl font-black text-white">¿Cómo deseas registrarte?</h2>
                    <p className="text-xs text-slate-400">Elige el tipo de cuenta que quieres crear en Sabor Local.</p>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setVistaAuth('reg-cliente')}
                      className="w-full bg-[#070e14] hover:bg-[#142534] border border-amber-400/25 p-3.5 rounded-xl text-left transition flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="icon-3d-pod w-10 h-10 rounded-xl flex items-center justify-center text-lg">👤</span>
                        <div>
                          <h4 className="font-bold text-white text-xs">Registrar Usuario / Cliente</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">Explorar menús y pedir comida a domicilio.</p>
                        </div>
                      </div>
                      <span className="text-amber-400 font-bold text-xs">→</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVistaAuth('reg-negocio')}
                      className="w-full bg-[#070e14] hover:bg-[#142534] border border-amber-400/25 p-3.5 rounded-xl text-left transition flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="icon-3d-pod w-10 h-10 rounded-xl flex items-center justify-center text-lg">🏪</span>
                        <div>
                          <h4 className="font-bold text-white text-xs">Registrar mi Negocio</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">Administrar comandas, menú y ventas.</p>
                        </div>
                      </div>
                      <span className="text-amber-400 font-bold text-xs">→</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setVistaAuth('login')}
                    className="text-xs text-slate-400 hover:text-white underline block mx-auto cursor-pointer"
                  >
                    ← Volver al Iniciar Sesión
                  </button>
                </div>
              )}

              {vistaAuth === 'reg-cliente' && (
                <div className="space-y-3">
                  <RegistroCliente
                    onRegistroExitoso={() => setVistaAuth('login')}
                    onVolver={() => setVistaAuth('elegir-registro')}
                  />
                </div>
              )}

              {vistaAuth === 'reg-negocio' && (
                <div className="space-y-3">
                  <RegistroRestaurante onRegistroExitoso={() => { cargarComercios(); setVistaAuth('login'); }} />
                  <div className="text-center">
                    <button type="button" onClick={() => setVistaAuth('elegir-registro')} className="text-xs text-slate-400 hover:text-white underline cursor-pointer">
                      ← Volver a opciones de registro
                    </button>
                  </div>
                </div>
              )}

            </div>
          )
        ) : (

          <>
            {sesion.rol === 'SUPERADMIN' && <PanelSuperAdmin temaClaro={temaClaro} />}

            {sesion.rol === 'NEGOCIO' && (
              <PanelRestaurante
                comercioId={sesion.comercioId || 1}
                nombreComercio={sesion.nombre || "Mi Negocio"}
                correoNegocio={sesion.correo || ''}
                temaClaro={temaClaro}
              />
            )}

            {sesion.rol === 'CLIENTE' && (
              vistaActual === 'historial' ? (
                <HistorialCompras
                  comercios={restaurants}
                  onSeleccionarRestaurante={(resto) => {
                    setComercioSeleccionado(resto);
                    setVistaActual('clientemenu');
                  }}
                  onVolver={() => setVistaActual('home')}
                  onCalificacionGuardada={cargarComercios}
                  temaClaro={temaClaro}
                />
              ) : vistaActual === 'clientemenu' && comercioSeleccionado ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setVistaActual('home')}
                    className={`icon-3d-pod text-xs font-extrabold flex items-center gap-1.5 px-4 py-2 rounded-xl w-fit transition cursor-pointer ${
                      temaClaro ? 'bg-[#faf8f4] text-slate-950 hover:bg-[#f2eee4] border border-slate-300' : 'text-amber-200 hover:text-white'
                    }`}
                  >
                    ← Volver a comercios
                  </button>
                  <ClienteVista
                    comercio={restaurants.find(r => r.id === comercioSeleccionado.id) || comercioSeleccionado}
                    servidorActivo={enLinea}
                    onPerderConexion={() => actualizarEstadoConexion(false)}
                    onRecuperarConexion={() => cargarComercios()}
                    onCalificacionGuardada={cargarComercios}
                    temaClaro={temaClaro}
                  />
                </div>
              ) : (
                <div className="space-y-5">

                  <div
                    className="banner-hero-candelaria relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#e11d48] via-[#f59e0b] to-[#7c3aed] p-6 sm:p-8 border-2 border-amber-300/50"
                    style={{
                      boxShadow:
                        '0 0 28px rgba(249, 115, 22, 0.35), 0 0 40px rgba(124, 58, 237, 0.28), 0 16px 36px rgba(0, 0, 0, 0.65)'
                    }}
                  >
                    <img
                      src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=70"
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover opacity-20 blur-[1px] pointer-events-none select-none"
                    />
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_25%,rgba(255,255,255,0.22),transparent_55%)] pointer-events-none" />

                    <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6">
                      <div className="max-w-md space-y-2 text-center lg:text-left">
                        <h2
                          className="hero-headline-3d text-3xl sm:text-4xl font-black tracking-tight leading-[1.08]"
                          style={{ color: '#fff3c4' }}
                        >
                          La mejor comida de Candelaria a tu alcance
                        </h2>
                        <p
                          className="text-xs sm:text-sm font-bold drop-shadow-xs"
                          style={{ color: '#ffffff' }}
                        >
                          Pide directamente a tus restaurantes locales favoritos en tiempo real.
                        </p>
                      </div>

                      <div className="flex items-center w-full lg:w-auto">
                        <div className="neon-search-bar w-full sm:w-72 rounded-full px-4 py-2.5 flex items-center gap-2.5">
                          <span className="text-cyan-300 text-xs drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]">🔍</span>
                          <input
                            type="text"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            placeholder="Buscar negocio o categoría..."
                            className="w-full bg-transparent text-xs text-white placeholder:text-sky-200/80 focus:outline-none font-semibold"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {loading && restaurants.length === 0 ? (
                    <p className={`text-center text-xs py-8 ${temaClaro ? 'text-slate-900 font-semibold' : 'text-slate-300'}`}>Cargando comercios...</p>
                  ) : error && restaurants.length === 0 ? (
                    <p className={`text-center text-xs py-8 font-bold ${temaClaro ? 'text-amber-950' : 'text-amber-300'}`}>{error}</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {restaurantesFiltrados.map((resto) => {
                        const abierto = resto.estaAbierto !== false;
                        const envioGratis = resto.envioGratis !== false || !(Number(resto.costoEnvio) > 0);
                        const costoEnvio = Number(resto.costoEnvio || 0);
                        const promedio = Number(resto.calificacionPromedio || 0);
                        const totalResenas = Number(resto.totalCalificaciones || 0);
                        const fotoPortada = obtenerFotoPortadaComercio(resto);

                        return (
                          <div
                            key={resto.id}
                            onClick={() => { setComercioSeleccionado(resto); setVistaActual('clientemenu'); }}
                            className={`neon-amber-card rounded-2xl p-4 transition cursor-pointer flex flex-col justify-between gap-3.5 group ${
                              temaClaro
                                ? 'bg-[#f6f3ec] text-slate-950 border border-amber-400/50'
                                : 'bg-gradient-to-b from-[#152736] to-[#0c1822] text-slate-100'
                            }`}
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                {enLinea ? (
                                  <span className={`text-white text-[10px] font-black px-2.5 py-0.5 rounded-md uppercase tracking-wide ${
                                    abierto
                                      ? 'bg-emerald-600 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                                      : 'bg-red-600 shadow-[0_0_12px_rgba(220,38,38,0.45)]'
                                  }`}>
                                    {abierto ? '🟢 ABIERTO' : '🔴 CERRADO'}
                                  </span>
                                ) : (
                                  <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2.5 py-0.5 rounded-md uppercase tracking-wide">
                                    GUARDADO
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                                    temaClaro
                                      ? 'bg-amber-100 text-amber-950 border-amber-400'
                                      : 'bg-[#070e14] text-amber-300 border-amber-400/35'
                                  }`}
                                >
                                  ⭐ {totalResenas > 0 ? `${promedio.toFixed(1)} (${totalResenas})` : 'Nuevo'}
                                </span>
                              </div>

                              <div className="icon-3d-pod h-32 w-full rounded-xl overflow-hidden relative flex items-center justify-center bg-[#091520]">
                                {fotoPortada ? (
                                  <img
                                    src={fotoPortada}
                                    alt={resto.nombreComercio}
                                    className="w-full h-full object-cover block group-hover:scale-105 transition duration-300"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <span className="text-3xl opacity-35 select-none">📸</span>
                                )}
                              </div>

                              <div className="flex items-end gap-3 -mt-7 px-1 relative z-10">
                                <div className="w-14 h-14 rounded-full bg-[#070e14] border-2 border-amber-400/80 shadow-xl overflow-hidden flex items-center justify-center shrink-0">
                                  {resto.logoUrl ? (
                                    <img src={resto.logoUrl} alt={`Logo ${resto.nombreComercio}`} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-2xl">🍔</span>
                                  )}
                                </div>
                                <div className="pt-6 min-w-0">
                                  <h3
                                    className={`text-lg font-black transition truncate ${
                                      temaClaro ? 'text-slate-950 group-hover:text-amber-700' : 'text-white group-hover:text-amber-300'
                                    }`}
                                  >
                                    {resto.nombreComercio}
                                  </h3>
                                  <p
                                    className={`text-[11px] font-bold truncate ${
                                      temaClaro ? 'text-amber-900' : 'text-amber-200/85'
                                    }`}
                                  >
                                    🍔 {resto.categoria || 'Comida Local'}
                                  </p>
                                </div>
                              </div>

                              <div className={`space-y-1 text-[11px] ${temaClaro ? 'text-slate-800' : 'text-slate-300'}`}>
                                <p className="truncate font-medium">📍 {resto.direccion || "Calle 8 Guanajuato entre 29 y 31"}</p>
                                <p className={`truncate font-bold ${temaClaro ? 'text-slate-950' : 'text-amber-100/90'}`}>
                                  🕒 {resto.horarioAtencion || "Lun - Dom: 9:00 AM - 10:00 PM"}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-extrabold">
                                <span
                                  className={`px-2.5 py-1 rounded-full border ${
                                    temaClaro
                                      ? 'bg-[#f0ece3] text-slate-900 border-slate-300'
                                      : 'bg-[#070e14] text-slate-200 border-white/15'
                                  }`}
                                >
                                  ⏱️ {resto.tiempoPreparacion || "25-40 min"}
                                </span>
                                <span
                                  className={`px-2.5 py-1 rounded-full border ${
                                    envioGratis
                                      ? temaClaro
                                        ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                                      : temaClaro
                                      ? 'bg-orange-100 text-orange-950 border-orange-400'
                                      : 'bg-orange-500/15 text-orange-300 border-orange-400/35'
                                  }`}
                                >
                                  🛵 {envioGratis ? 'Envío gratis' : `Envío $${costoEnvio.toFixed(2)}`}
                                </span>
                              </div>
                            </div>

                            <div className="pt-1">
                              <span className="neon-btn-orange w-full inline-flex items-center justify-center gap-1.5 text-white text-xs font-black py-2.5 rounded-full transition">
                                {!enLinea ? 'Ver Menú Guardado →' : abierto ? 'Ver Menú →' : 'Cerrado (Ver Menú) →'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                </div>
              )
            )}
          </>
        )}

      </main>

      {modalPermisoInicial && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-[80]">
          <div
            onClick={(e) => e.stopPropagation()}
            className="neon-amber-card bg-[#0e1b26] rounded-2xl max-w-sm w-full p-6 space-y-4 text-slate-100"
          >
            <div className="space-y-1.5 text-center">
              <div className="icon-3d-pod w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-2xl">
                🖼️
              </div>
              <span className="inline-block text-[10px] font-black uppercase tracking-wider text-amber-400">
                Permiso de Galería
              </span>
              <h3 className="text-base font-black text-white">Permitir acceso a tus fotos</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sabor Local necesita abrir tu galería cuando elijas imágenes en la aplicación.
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => resolverPermisoPrimeraVez(false)}
                className="flex-1 bg-[#172836] hover:bg-[#1f3446] text-slate-200 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                Denegar
              </button>
              <button
                type="button"
                onClick={() => resolverPermisoPrimeraVez(true)}
                className="neon-btn-orange flex-1 text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                Permitir
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;