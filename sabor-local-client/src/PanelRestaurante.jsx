import { useState, useEffect, useRef } from 'react';
import api from './ApiClient';
import {
  MODALIDADES_SERVICIO,
  obtenerEtiquetaModalidad,
  guardarModalidadLocal,
  leerModalidadLocal
} from './modalidadesServicio';

const EVENTO_PROMOCIONES_CAMBIADAS = 'saborlocal:promociones_cambiadas';
const EVENTO_BANCO_CAMBIADO = 'saborlocal:banco_cambiado';
const EVENTO_FOTOS_PLATILLOS_CAMBIADAS = 'saborlocal:fotos_platillos_cambiadas';
const EVENTO_PORTADA_CAMBIADA = 'saborlocal:portada_cambiada';

const MENSAJE_SIN_CONEXION_PANEL =
  'Sin conexión: no podrás agregar menú, actualizar ni modificar tu panel del restaurante hasta que se restablezca la conexión.';
const MENSAJE_BLOQUEO_SIN_CONEXION =
  'Sin conexión tu panel se restablecera cuando regrese la conexión.';

const leerPromocionesComercio = (claveId) => {
  try {
    const raw = localStorage.getItem(`saborlocal_promociones_${claveId}`) || '[]';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const leerFotosPlatillosLocal = (claveId) => {
  try {
    const raw = localStorage.getItem(`saborlocal_fotos_platillos_${claveId}`) || '{}';
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const leerPortadaLocal = ({ idReal, nombreComercio, correoNegocio }) => {
  try {
    const claves = [
      idReal,
      nombreComercio ? String(nombreComercio).trim().toLowerCase() : null,
      correoNegocio ? String(correoNegocio).trim().toLowerCase() : null
    ].filter(Boolean);

    for (const clave of claves) {
      const val = localStorage.getItem(`saborlocal_portada_${clave}`);
      if (val) return val;
    }
  } catch {
    // Ignorar error local
  }
  return '';
};

const leerBancoComercio = ({ idReal, nombreComercio, correoNegocio }) => {
  try {
    const claves = [
      idReal,
      nombreComercio ? String(nombreComercio).trim().toLowerCase() : null,
      correoNegocio ? String(correoNegocio).trim().toLowerCase() : null,
      1
    ].filter(Boolean);

    for (const clave of claves) {
      const raw = localStorage.getItem(`banco_${clave}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.banco || parsed.numeroCuenta || parsed.titular)) {
          return {
            banco: parsed.banco || '',
            numeroCuenta: parsed.numeroCuenta || '',
            titular: parsed.titular || ''
          };
        }
      }
    }
  } catch {
    // Ignorar error de lectura local
  }
  return { banco: '', numeroCuenta: '', titular: '' };
};

const leerRepartidoresGuardados = (claveId) => {
  try {
    const raw = localStorage.getItem(`saborlocal_repartidores_${claveId}`) || '{}';
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const obtenerNombreRepartidorPedido = (pedido, mapaLocal = {}) => {
  const desdeApi =
    pedido?.repartidorNombre ||
    pedido?.nombreRepartidor ||
    pedido?.RepartidorNombre ||
    pedido?.NombreRepartidor ||
    '';
  if (String(desdeApi).trim()) return String(desdeApi).trim();

  const desdeLocal = mapaLocal?.[pedido?.id] ?? mapaLocal?.[String(pedido?.id)] ?? '';
  return String(desdeLocal).trim();
};

const comprimirImagenBase64 = (file, maxSize = 600, quality = 0.78) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else if (height > maxSize) {
          width *= maxSize / height;
          height = maxSize;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

function SelectorDesplegable({
  valor,
  onChange,
  opciones,
  temaClaro = false,
  tInput = '',
  disabled = false
}) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef(null);

  const opcionSeleccionada =
    opciones.find((op) => String(op.value) === String(valor)) || opciones[0];

  useEffect(() => {
    if (disabled && abierto) {
      setAbierto(false);
    }
  }, [disabled, abierto]);

  useEffect(() => {
    if (!abierto) return;

    const manejarClickFuera = (e) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target)) {
        setAbierto(false);
      }
    };

    const manejarTecla = (e) => {
      if (e.key === 'Escape') {
        setAbierto(false);
      }
    };

    document.addEventListener('mousedown', manejarClickFuera);
    document.addEventListener('touchstart', manejarClickFuera);
    document.addEventListener('keydown', manejarTecla);

    return () => {
      document.removeEventListener('mousedown', manejarClickFuera);
      document.removeEventListener('touchstart', manejarClickFuera);
      document.removeEventListener('keydown', manejarTecla);
    };
  }, [abierto]);

  return (
    <div ref={contenedorRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => {
          if (disabled) return;
          setAbierto((prev) => !prev);
        }}
        className={`w-full px-3.5 py-2 border rounded-xl text-xs font-bold flex items-center justify-between gap-2 text-left cursor-pointer focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${tInput}`}
      >
        <span className="truncate">{opcionSeleccionada?.label || ''}</span>
        <span
          className={`text-[10px] transition-transform duration-150 shrink-0 ${
            abierto ? 'rotate-180 text-amber-400' : 'opacity-75'
          }`}
        >
          ▼
        </span>
      </button>

      {abierto && !disabled && (
        <ul
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 z-30 rounded-xl border p-1 shadow-2xl overflow-hidden ${
            temaClaro
              ? 'bg-[#faf8f4] border-slate-300 text-slate-950'
              : 'bg-[#0b1620] border-amber-400/40 text-slate-100 shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
          }`}
        >
          {opciones.map((op) => {
            const activa = String(op.value) === String(valor);
            return (
              <li key={op.value} role="option" aria-selected={activa}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(op.value);
                    setAbierto(false);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                    activa
                      ? temaClaro
                        ? 'bg-amber-200/80 text-amber-950'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                      : temaClaro
                      ? 'text-slate-900 hover:bg-slate-200/70'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span className="truncate">{op.label}</span>
                  {activa && <span className="text-amber-400 text-xs shrink-0">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PanelRestaurante({ comercioId = 1, nombreComercio = "Mi Negocio", correoNegocio = "", temaClaro = false }) {
  const idReal = (comercioId && typeof comercioId === 'number' && comercioId < 1000000) ? comercioId : 1;

  const [tituloNegocio, setTituloNegocio] = useState(nombreComercio || "Mi Negocio");
  const [modalidadServicio, setModalidadServicio] = useState(() =>
    leerModalidadLocal({ id: idReal, nombreComercio, correoDuenio: correoNegocio })
  );

  const [seccionActiva, setSeccionActiva] = useState('COMANDAS');

  const [productos, setProductos] = useState([]);
  const [fotosPlatillos, setFotosPlatillos] = useState(() => leerFotosPlatillosLocal(idReal));
  const [pedidos, setPedidos] = useState([]);
  const [repartidoresPorPedido, setRepartidoresPorPedido] = useState(() => leerRepartidoresGuardados(idReal));
  const [comprobanteAbierto, setComprobanteAbierto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(() => (!navigator.onLine ? MENSAJE_SIN_CONEXION_PANEL : null));
  const [sinConexion, setSinConexion] = useState(() => !navigator.onLine);
  const [mensaje, setMensaje] = useState(null);
  const timerMensajeRef = useRef(null);
  const estadoSinConexionRef = useRef(!navigator.onLine);
  const [confirmarEliminarPlatillo, setConfirmarEliminarPlatillo] = useState(null);
  const [confirmarCerrarCaja, setConfirmarCerrarCaja] = useState(false);

  const inputLogoRef = useRef(null);
  const inputPortadaRef = useRef(null);
  const inputPlatilloRef = useRef(null);

  const [promociones, setPromociones] = useState(() => leerPromocionesComercio(idReal));
  const [editandoPromoId, setEditandoPromoId] = useState(null);
  const [promoForm, setPromoForm] = useState({
    titulo: '',
    descripcion: '',
    precioPromo: '',
    disponible: true
  });

  const [nuevaAlertaPedido, setNuevaAlertaPedido] = useState(false);
  const [ultimoConteoPedidos, setUltimoConteoPedidos] = useState(0);

  const [editandoId, setEditandoId] = useState(null);
  const [formData, setFormData] = useState({
    nombre: '',
    descripcion: '',
    precio: '',
    disponible: true,
    imagenUrl: ''
  });

  const [datosBanco, setDatosBanco] = useState(() =>
    leerBancoComercio({ idReal, nombreComercio, correoNegocio })
  );
  const [guardandoBanco, setGuardandoBanco] = useState(false);
  const [bancoGuardadoFeedback, setBancoGuardadoFeedback] = useState(false);
  const editandoBancoRef = useRef(false);
  const bancoInicializadoRef = useRef(false);

  const [estaAbierto, setEstaAbierto] = useState(true);
  const [ultimoCierreCaja, setUltimoCierreCaja] = useState(null);
  const [cambiandoCaja, setCambiandoCaja] = useState(false);
  const [calificacionStats, setCalificacionStats] = useState({ promedio: 0, total: 0 });

  const [configRestaurante, setConfigRestaurante] = useState(() => ({
    horarioAtencion: 'Lun - Dom: 9:00 AM - 10:00 PM',
    tiempoPreparacion: '25-40 min',
    envioGratis: true,
    costoEnvio: '0',
    logoUrl: '',
    portadaUrl: leerPortadaLocal({ idReal, nombreComercio, correoNegocio })
  }));
  const [procesandoLogo, setProcesandoLogo] = useState(false);
  const [procesandoPortada, setProcesandoPortada] = useState(false);
  const [procesandoFotoPlatillo, setProcesandoFotoPlatillo] = useState(false);
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const configCargadaRef = useRef(false);
  const cargandoRef = useRef(false);

  const tPrincipal = temaClaro ? 'text-slate-950' : 'text-white';
  const tSecundario = temaClaro ? 'text-slate-800' : 'text-slate-300';
  const tSuave = temaClaro ? 'text-slate-700' : 'text-slate-400';
  const tPrecio = temaClaro ? 'text-amber-950' : 'text-amber-400';
  const tSubAcento = temaClaro ? 'text-amber-950' : 'text-amber-300';
  const tRepartidor = temaClaro ? 'text-cyan-900' : 'text-cyan-300';
  const tInput = temaClaro
    ? 'bg-[#faf8f4] border-slate-300 text-slate-950 placeholder:text-slate-500 focus:ring-amber-500 disabled:opacity-50 disabled:cursor-not-allowed'
    : 'bg-[#070e14] border-white/15 text-white focus:ring-amber-400 disabled:opacity-50 disabled:cursor-not-allowed';
  const tInputPromo = temaClaro
    ? 'bg-[#faf8f4] border-slate-300 text-slate-950 placeholder:text-slate-500 focus:ring-amber-500 disabled:opacity-50 disabled:cursor-not-allowed'
    : 'bg-[#0e1b26] border-white/15 text-white focus:ring-amber-400 disabled:opacity-50 disabled:cursor-not-allowed';
  const tCajaSub = temaClaro
    ? 'bg-[#f0ece3] border-slate-200 text-slate-950'
    : 'bg-[#070e14] border-white/10 text-slate-100';

  const mostrarMensaje = (texto, duracionMs = 3500) => {
    setMensaje(texto);
    clearTimeout(timerMensajeRef.current);
    timerMensajeRef.current = setTimeout(() => {
      setMensaje(null);
    }, duracionMs);
  };

  useEffect(() => {
    return () => {
      clearTimeout(timerMensajeRef.current);
    };
  }, []);

  const verificarConexionActiva = async () => {
    if (!navigator.onLine) {
      return false;
    }
    const baseUrlApi = (api?.defaults?.baseURL || 'http://localhost:5037/api').replace(/\/+$/, '');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1100);
    try {
      const res = await fetch(`${baseUrlApi}/comercios`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return res.ok;
    } catch {
      clearTimeout(timeoutId);
      return false;
    }
  };

  const vaciarDatosPorDesconexion = () => {
    estadoSinConexionRef.current = true;
    setSinConexion(true);
    setError(MENSAJE_SIN_CONEXION_PANEL);
    setEditandoId(null);
    setEditandoPromoId(null);
    setPedidos([]);
    setProductos([]);
    setComprobanteAbierto(null);
    setNuevaAlertaPedido(false);
    setUltimoConteoPedidos(0);
    setConfirmarCerrarCaja(false);
    setConfirmarEliminarPlatillo(null);
    setLoading(false);
  };

  const bloquearSiSinConexion = async () => {
    if (sinConexion || !navigator.onLine) {
      vaciarDatosPorDesconexion();
      mostrarMensaje(MENSAJE_BLOQUEO_SIN_CONEXION, 3500);
      return true;
    }
    const conectado = await verificarConexionActiva();
    if (!conectado) {
      vaciarDatosPorDesconexion();
      mostrarMensaje(MENSAJE_BLOQUEO_SIN_CONEXION, 3500);
      return true;
    }
    return false;
  };

  const persistirPortadaLocal = (urlPortada, nombreActual = tituloNegocio) => {
    try {
      const claves = new Set([String(idReal)]);
      if (nombreActual) claves.add(String(nombreActual).trim().toLowerCase());
      if (correoNegocio) claves.add(String(correoNegocio).trim().toLowerCase());

      claves.forEach((clave) => {
        if (urlPortada) {
          localStorage.setItem(`saborlocal_portada_${clave}`, urlPortada);
        } else {
          localStorage.removeItem(`saborlocal_portada_${clave}`);
        }
      });

      window.dispatchEvent(
        new CustomEvent(EVENTO_PORTADA_CAMBIADA, {
          detail: {
            comercioId: idReal,
            nombreComercio: nombreActual,
            correoDuenio: correoNegocio,
            portadaUrl: urlPortada || ''
          }
        })
      );
    } catch {
      // Ignorar error local
    }
  };

  const persistirFotoPlatilloLocal = (idPlatillo, urlImagen) => {
    if (!idPlatillo) return;
    setFotosPlatillos((prev) => {
      const siguiente = { ...prev };
      if (urlImagen) {
        siguiente[String(idPlatillo)] = urlImagen;
      } else {
        delete siguiente[String(idPlatillo)];
      }
      try {
        localStorage.setItem(`saborlocal_fotos_platillos_${idReal}`, JSON.stringify(siguiente));
      } catch {
        // Ignorar error local
      }
      window.dispatchEvent(
        new CustomEvent(EVENTO_FOTOS_PLATILLOS_CAMBIADAS, {
          detail: {
            comercioId: idReal,
            platilloId: String(idPlatillo),
            imagenUrl: urlImagen || '',
            fotosPlatillos: siguiente
          }
        })
      );
      return siguiente;
    });
  };

  useEffect(() => {
    setTituloNegocio(nombreComercio || "Mi Negocio");
  }, [nombreComercio]);

  useEffect(() => {
    setRepartidoresPorPedido(leerRepartidoresGuardados(idReal));
    setFotosPlatillos(leerFotosPlatillosLocal(idReal));
  }, [idReal]);

  const handleRepartidorChange = (idPedido, nombreRepartidor) => {
    if (sinConexion || !navigator.onLine) return;
    setRepartidoresPorPedido((prev) => {
      const siguiente = { ...prev, [idPedido]: nombreRepartidor };
      try {
        localStorage.setItem(`saborlocal_repartidores_${idReal}`, JSON.stringify(siguiente));
      } catch {
        // Ignorar error de storage
      }
      return siguiente;
    });
  };

  const persistirPromociones = (listaActualizada, nombreActual = tituloNegocio) => {
    try {
      const claves = new Set([String(idReal)]);
      if (nombreActual) claves.add(String(nombreActual).trim().toLowerCase());
      if (correoNegocio) claves.add(String(correoNegocio).trim().toLowerCase());

      claves.forEach((clave) => {
        localStorage.setItem(`saborlocal_promociones_${clave}`, JSON.stringify(listaActualizada));
      });

      setPromociones(listaActualizada);
      window.dispatchEvent(
        new CustomEvent(EVENTO_PROMOCIONES_CAMBIADAS, {
          detail: { comercioId: idReal, nombreComercio: nombreActual, promociones: listaActualizada }
        })
      );
    } catch (e) {
      console.error('Error al guardar promociones:', e);
    }
  };

  useEffect(() => {
    const cargadas = leerPromocionesComercio(idReal);
    setPromociones(cargadas);
  }, [idReal]);

  useEffect(() => {
    const buscarComercioEnLista = (lista) => {
      if (!Array.isArray(lista)) return null;
      const correoBuscado = String(correoNegocio || '').toLowerCase().trim();
      return (
        lista.find(
          c =>
            Number(c?.id ?? c?.Id ?? c?.comercioId ?? c?.ComercioId) === Number(idReal) ||
            (correoBuscado &&
              String(c?.correoDuenio || c?.CorreoDuenio || c?.correo || c?.Correo || '').toLowerCase().trim() ===
                correoBuscado)
        ) || null
      );
    };

    const resolverNombreRealNegocio = async () => {
      try {
        const cacheApi = JSON.parse(localStorage.getItem('cache_comercios_api') || '[]');
        const dirOffline = JSON.parse(localStorage.getItem('directorio_offline') || '[]');
        const locales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
        const matchLocal =
          buscarComercioEnLista(cacheApi) ||
          buscarComercioEnLista(dirOffline) ||
          buscarComercioEnLista(locales);

        const nombreLocal = matchLocal?.nombreComercio || matchLocal?.NombreComercio || '';
        if (nombreLocal) {
          setTituloNegocio(nombreLocal);
        }

        const modalidadGuardada = leerModalidadLocal({
          ...(matchLocal || {}),
          id: idReal,
          nombreComercio: nombreLocal || nombreComercio,
          correoDuenio: correoNegocio
        });
        setModalidadServicio(modalidadGuardada);

        const resComercio = await api.get(`/comercios/${idReal}`, { timeout: 2500 });
        const dataComercio = resComercio?.data;
        const nombreApi = dataComercio?.nombreComercio || dataComercio?.NombreComercio;
        if (nombreApi) {
          setTituloNegocio(nombreApi);
        }
        const modalidadApi = dataComercio?.modalidadServicio || dataComercio?.ModalidadServicio;
        if (modalidadApi) {
          setModalidadServicio(modalidadApi);
          guardarModalidadLocal(idReal, modalidadApi);
          if (nombreApi) guardarModalidadLocal(nombreApi, modalidadApi);
        }
        return;
      } catch {
        // Si falla el endpoint directo, busca en la lista completa /comercios
      }

      try {
        const resLista = await api.get('/comercios', { timeout: 2500 });
        const matchLista = buscarComercioEnLista(resLista?.data);
        const nombreDesdeLista = matchLista?.nombreComercio || matchLista?.NombreComercio;
        if (nombreDesdeLista) {
          setTituloNegocio(nombreDesdeLista);
        }
        const modalidadLista = matchLista?.modalidadServicio || matchLista?.ModalidadServicio;
        if (modalidadLista) {
          setModalidadServicio(modalidadLista);
          guardarModalidadLocal(idReal, modalidadLista);
        }
      } catch {
        // Conserva el nombre local o el recibido por props
      }
    };

    resolverNombreRealNegocio();
  }, [idReal, correoNegocio, nombreComercio]);

  const handleCambiarModalidad = async (nuevaModalidad) => {
    if (await bloquearSiSinConexion()) return;

    setModalidadServicio(nuevaModalidad);
    guardarModalidadLocal(idReal, nuevaModalidad);
    if (tituloNegocio) guardarModalidadLocal(tituloNegocio, nuevaModalidad);
    if (correoNegocio) guardarModalidadLocal(correoNegocio, nuevaModalidad);

    try {
      await api.put(`/comercios/${idReal}/modalidad`, { modalidadServicio: nuevaModalidad });
    } catch {
      // Queda guardado localmente si el endpoint aún no existe
    }

    mostrarMensaje(`Modalidad actualizada: ${obtenerEtiquetaModalidad(nuevaModalidad)}.`, 3500);
  };

  useEffect(() => {
    bancoInicializadoRef.current = false;
  }, [idReal, correoNegocio]);

  useEffect(() => {
    if (editandoBancoRef.current || bancoInicializadoRef.current) return;
    const bancoLeido = leerBancoComercio({
      idReal,
      nombreComercio: tituloNegocio || nombreComercio,
      correoNegocio
    });
    setDatosBanco(bancoLeido);
    bancoInicializadoRef.current = true;
  }, [idReal, tituloNegocio, nombreComercio, correoNegocio]);

  const sincronizarBancoLocalYEvento = (bancoObj, nombreRef = tituloNegocio, actualizarEstado = true) => {
    const limpio = {
      banco: String(bancoObj?.banco ?? bancoObj?.Banco ?? '').trim(),
      numeroCuenta: String(bancoObj?.numeroCuenta ?? bancoObj?.NumeroCuenta ?? '').trim(),
      titular: String(bancoObj?.titular ?? bancoObj?.Titular ?? '').trim()
    };

    const claves = new Set([String(idReal), '1']);
    if (nombreRef) claves.add(String(nombreRef).trim().toLowerCase());
    if (nombreComercio) claves.add(String(nombreComercio).trim().toLowerCase());
    if (correoNegocio) claves.add(String(correoNegocio).trim().toLowerCase());

    claves.forEach((clave) => {
      localStorage.setItem(`banco_${clave}`, JSON.stringify(limpio));
    });

    if (actualizarEstado && !editandoBancoRef.current) {
      setDatosBanco(limpio);
    }
    window.dispatchEvent(
      new CustomEvent(EVENTO_BANCO_CAMBIADO, {
        detail: { comercioId: idReal, nombreComercio: nombreRef, banco: limpio }
      })
    );
    return limpio;
  };

  const guardarDatosBanco = async (e) => {
    e.preventDefault();
    if (await bloquearSiSinConexion()) return;
    if (guardandoBanco) return;

    setGuardandoBanco(true);
    setBancoGuardadoFeedback(false);
    editandoBancoRef.current = false;

    const limpio = {
      banco: datosBanco.banco.trim(),
      numeroCuenta: datosBanco.numeroCuenta.trim(),
      titular: datosBanco.titular.trim()
    };

    try {
      await api.put(`/comercios/${idReal}/banco`, limpio);
      sincronizarBancoLocalYEvento(limpio, tituloNegocio, true);
      bancoInicializadoRef.current = true;

      setGuardandoBanco(false);
      setBancoGuardadoFeedback(true);
      mostrarMensaje("🏦 Datos bancarios actualizados correctamente para tus clientes.", 3500);
      setTimeout(() => {
        setBancoGuardadoFeedback(false);
      }, 2000);
    } catch (err) {
      console.error("Error al guardar datos bancarios:", err);
      setGuardandoBanco(false);
      vaciarDatosPorDesconexion();
    }
  };

  const handlePromoInputChange = (e) => {
    if (sinConexion || !navigator.onLine) return;
    const { name, value, type, checked } = e.target;
    setPromoForm({
      ...promoForm,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  const handleGuardarPromocion = async (e) => {
    e.preventDefault();
    if (await bloquearSiSinConexion()) return;
    if (!promoForm.titulo.trim()) return;

    const precioNum = promoForm.precioPromo !== '' ? parseFloat(promoForm.precioPromo) : null;
    const precioValido = precioNum !== null && !Number.isNaN(precioNum) && precioNum >= 0 ? precioNum : null;

    if (editandoPromoId) {
      const actualizada = promociones.map((p) =>
        p.id === editandoPromoId
          ? {
              ...p,
              titulo: promoForm.titulo.trim(),
              descripcion: promoForm.descripcion.trim(),
              precioPromo: precioValido,
              disponible: Boolean(promoForm.disponible)
            }
          : p
      );
      persistirPromociones(actualizada);
      setEditandoPromoId(null);
      mostrarMensaje("🔥 Promoción actualizada.", 3500);
    } else {
      const nuevaPromo = {
        id: `promo-${Date.now()}`,
        titulo: promoForm.titulo.trim(),
        descripcion: promoForm.descripcion.trim(),
        precioPromo: precioValido,
        disponible: Boolean(promoForm.disponible)
      };
      persistirPromociones([nuevaPromo, ...promociones]);
      mostrarMensaje("🔥 Promoción publicada para tus clientes.", 3500);
    }

    setPromoForm({
      titulo: '',
      descripcion: '',
      precioPromo: '',
      disponible: true
    });
  };

  const iniciarEdicionPromo = async (promo) => {
    if (await bloquearSiSinConexion()) return;
    setEditandoPromoId(promo.id);
    setPromoForm({
      titulo: promo.titulo || '',
      descripcion: promo.descripcion || '',
      precioPromo: promo.precioPromo !== null && promo.precioPromo !== undefined ? String(promo.precioPromo) : '',
      disponible: Boolean(promo.disponible)
    });
  };

  const cancelarEdicionPromo = () => {
    setEditandoPromoId(null);
    setPromoForm({
      titulo: '',
      descripcion: '',
      precioPromo: '',
      disponible: true
    });
  };

  const alternarEstadoPromo = async (promoId) => {
    if (await bloquearSiSinConexion()) return;
    const actualizada = promociones.map((p) =>
      p.id === promoId ? { ...p, disponible: !p.disponible } : p
    );
    persistirPromociones(actualizada);
    mostrarMensaje("🔄 Estado de la promoción actualizado.", 3500);
  };

  const eliminarPromocion = async (promoId) => {
    if (await bloquearSiSinConexion()) return;
    const actualizada = promociones.filter((p) => p.id !== promoId);
    if (editandoPromoId === promoId) {
      cancelarEdicionPromo();
    }
    persistirPromociones(actualizada);
    mostrarMensaje("🗑️ Promoción eliminada.", 3500);
  };

  const comprobarEnlaceRedYBackend = async () => {
    return verificarConexionActiva();
  };

  const cargarDatosRestaurante = async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;

    try {
      const enlaceActivo = await comprobarEnlaceRedYBackend();
      if (!enlaceActivo) {
        vaciarDatosPorDesconexion();
        return;
      }

      try {
        const resCom = await api.get(`/comercios/${idReal}`);
        const com = resCom.data;
        if (com) {
          const nombreResuelto = com.nombreComercio || com.NombreComercio || tituloNegocio;
          if (com.nombreComercio || com.NombreComercio) {
            setTituloNegocio(com.nombreComercio || com.NombreComercio);
          }
          setEstaAbierto(com.estaAbierto !== false);
          setUltimoCierreCaja(com.ultimoCierreCaja || null);
          setCalificacionStats({
            promedio: Number(com.calificacionPromedio || 0),
            total: Number(com.totalCalificaciones || 0)
          });

          const bancoApi = com.banco ?? com.Banco;
          const cuentaApi = com.numeroCuenta ?? com.NumeroCuenta;
          const titularApi = com.titular ?? com.Titular;
          if (
            !editandoBancoRef.current &&
            !bancoInicializadoRef.current &&
            (bancoApi !== undefined || cuentaApi !== undefined || titularApi !== undefined)
          ) {
            sincronizarBancoLocalYEvento(
              {
                banco: bancoApi ?? '',
                numeroCuenta: cuentaApi ?? '',
                titular: titularApi ?? ''
              },
              nombreResuelto,
              true
            );
            bancoInicializadoRef.current = true;
          }

          if (!configCargadaRef.current) {
            const portadaGuardada = leerPortadaLocal({
              idReal,
              nombreComercio: com.nombreComercio || nombreComercio,
              correoNegocio
            });
            setConfigRestaurante({
              horarioAtencion: com.horarioAtencion || 'Lun - Dom: 9:00 AM - 10:00 PM',
              tiempoPreparacion: com.tiempoPreparacion || '25-40 min',
              envioGratis: com.envioGratis !== false,
              costoEnvio: String(com.costoEnvio ?? 0),
              logoUrl: com.logoUrl || '',
              portadaUrl: com.portadaUrl || com.PortadaUrl || portadaGuardada || ''
            });
            configCargadaRef.current = true;
          }
        }
      } catch {
        // Si falla la carga puntual del comercio, continuamos con productos y pedidos
      }

      let listaProductos = [];
      try {
        const resProd = await api.get(`/productos/comercio/${idReal}`);
        listaProductos = Array.isArray(resProd.data) ? resProd.data : [];
        if (listaProductos.length === 0) {
          const resGen = await api.get('/productos');
          listaProductos = Array.isArray(resGen.data) ? resGen.data : [];
        }
      } catch {
        const resGen = await api.get('/productos');
        listaProductos = Array.isArray(resGen.data) ? resGen.data : [];
      }

      const resPedidos = await api.get(`/pedidos/comercio/${idReal}`);
      const listaPedidos = (Array.isArray(resPedidos.data) ? resPedidos.data : []).filter(
        p => p.tenantId === idReal || !p.tenantId
      );

      const recibidosActuales = listaPedidos.filter(p => p.estado === 'RECIBIDO' || p.estado === 'PENDIENTE').length;
      if (ultimoConteoPedidos > 0 && recibidosActuales > ultimoConteoPedidos) {
        setNuevaAlertaPedido(true);
        setTimeout(() => setNuevaAlertaPedido(false), 7000);
      }
      setUltimoConteoPedidos(recibidosActuales);
      setProductos(listaProductos);
      setPedidos(listaPedidos);

      estadoSinConexionRef.current = false;
      setSinConexion(false);
      setError(null);
    } catch (err) {
      console.error("Error al cargar datos del panel:", err);
      vaciarDatosPorDesconexion();
    } finally {
      cargandoRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!navigator.onLine) {
      vaciarDatosPorDesconexion();
    }

    const manejarPerdidaRed = () => {
      vaciarDatosPorDesconexion();
    };
    const manejarReconexionRed = () => {
      cargarDatosRestaurante();
    };

    window.addEventListener('offline', manejarPerdidaRed);
    window.addEventListener('online', manejarReconexionRed);

    cargarDatosRestaurante();
    const intervalo = setInterval(cargarDatosRestaurante, 1000);
    return () => {
      window.removeEventListener('offline', manejarPerdidaRed);
      window.removeEventListener('online', manejarReconexionRed);
      clearInterval(intervalo);
    };
  }, [idReal, ultimoConteoPedidos]);

  const ejecutarCambioCaja = async (abrir) => {
    if (await bloquearSiSinConexion()) return;

    setConfirmarCerrarCaja(false);
    setCambiandoCaja(true);
    setError(null);
    try {
      const res = await api.put(`/comercios/${idReal}/caja`, { estaAbierto: abrir });
      setEstaAbierto(res.data?.estaAbierto ?? abrir);
      setUltimoCierreCaja(res.data?.ultimoCierreCaja ?? (!abrir ? new Date().toISOString() : ultimoCierreCaja));
      mostrarMensaje(
        abrir
          ? "🟢 ¡Ventas iniciadas! Tu restaurante ya aparece ABIERTO para los clientes."
          : "🔒 Caja cerrada. Ingresos del día reiniciados y restaurante marcado como CERRADO.",
        4000
      );
      cargarDatosRestaurante();
    } catch (err) {
      console.error("Error al actualizar estado de caja:", err);
      vaciarDatosPorDesconexion();
    } finally {
      setCambiandoCaja(false);
    }
  };

  const handleToggleCaja = async (abrir) => {
    if (await bloquearSiSinConexion()) return;
    if (!abrir) {
      setConfirmarCerrarCaja(true);
      return;
    }
    await ejecutarCambioCaja(true);
  };

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (await bloquearSiSinConexion()) return;
    if (!file) return;

    setProcesandoLogo(true);
    try {
      const compressedBase64 = await comprimirImagenBase64(file, 256, 0.8);
      setConfigRestaurante((prev) => ({ ...prev, logoUrl: compressedBase64 }));
    } catch {
      setError("No se pudo procesar el logo.");
    } finally {
      setProcesandoLogo(false);
    }
  };

  const handlePortadaChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (await bloquearSiSinConexion()) return;
    if (!file) return;

    setProcesandoPortada(true);
    try {
      const compressedBase64 = await comprimirImagenBase64(file, 720, 0.78);
      setConfigRestaurante((prev) => ({ ...prev, portadaUrl: compressedBase64 }));
      persistirPortadaLocal(compressedBase64);
    } catch {
      setError("No se pudo procesar la foto de portada.");
    } finally {
      setProcesandoPortada(false);
    }
  };

  const handleFotoPlatilloChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (await bloquearSiSinConexion()) return;
    if (!file) return;

    setProcesandoFotoPlatillo(true);
    try {
      const compressedBase64 = await comprimirImagenBase64(file, 600, 0.78);
      setFormData((prev) => ({ ...prev, imagenUrl: compressedBase64 }));
    } catch {
      setError("No se pudo procesar la foto del platillo.");
    } finally {
      setProcesandoFotoPlatillo(false);
    }
  };

  const handleGuardarConfiguracion = async (e) => {
    e.preventDefault();
    if (await bloquearSiSinConexion()) return;

    setGuardandoConfig(true);
    setError(null);

    try {
      const costo = configRestaurante.envioGratis ? 0 : Math.max(0, parseFloat(configRestaurante.costoEnvio || '0') || 0);
      await api.put(`/comercios/${idReal}/configuracion`, {
        horarioAtencion: configRestaurante.horarioAtencion,
        tiempoPreparacion: configRestaurante.tiempoPreparacion,
        envioGratis: configRestaurante.envioGratis,
        costoEnvio: costo,
        logoUrl: configRestaurante.logoUrl || '',
        portadaUrl: configRestaurante.portadaUrl || ''
      });
      persistirPortadaLocal(configRestaurante.portadaUrl || '');
      mostrarMensaje("🏪 Perfil, portada, horarios, envío y logo guardados correctamente.", 3500);
      cargarDatosRestaurante();
    } catch (err) {
      console.error("Error al guardar configuración:", err);
      vaciarDatosPorDesconexion();
    } finally {
      setGuardandoConfig(false);
    }
  };

  const handleInputChange = (e) => {
    if (sinConexion || !navigator.onLine) return;
    const { name, value, type, checked } = e.target;
    setFormData({ ...formData, [name]: type === 'checkbox' ? checked : value });
  };

  const handleGuardarProducto = async (e) => {
    e.preventDefault();
    if (await bloquearSiSinConexion()) return;
    if (procesandoFotoPlatillo) return;

    try {
      const payload = {
        nombre: formData.nombre,
        descripcion: formData.descripcion,
        disponible: Boolean(formData.disponible),
        tenantId: idReal,
        precio: parseFloat(formData.precio),
        imagenUrl: formData.imagenUrl || ''
      };

      if (editandoId) {
        await api.put(`/productos/${editandoId}`, {
          ...payload,
          id: editandoId
        });
        persistirFotoPlatilloLocal(editandoId, formData.imagenUrl || '');
        mostrarMensaje("Platillo actualizado exitosamente.", 3500);
        setEditandoId(null);
      } else {
        const res = await api.post('/productos', payload);
        const nuevoId = res?.data?.id ?? res?.data?.Id;
        if (nuevoId) {
          persistirFotoPlatilloLocal(nuevoId, formData.imagenUrl || '');
        }
        mostrarMensaje("Platillo agregado al menú.", 3500);
      }

      setFormData({ nombre: '', descripcion: '', precio: '', disponible: true, imagenUrl: '' });
      cargarDatosRestaurante();
    } catch {
      vaciarDatosPorDesconexion();
    }
  };

  const iniciarEdicion = async (prod) => {
    if (await bloquearSiSinConexion()) return;
    const fotoActual = prod.imagenUrl || prod.ImagenUrl || fotosPlatillos[String(prod.id)] || '';
    setEditandoId(prod.id);
    setFormData({
      nombre: prod.nombre,
      descripcion: prod.descripcion || '',
      precio: prod.precio,
      disponible: prod.disponible,
      imagenUrl: fotoActual
    });
    setSeccionActiva('MENU');
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    setFormData({ nombre: '', descripcion: '', precio: '', disponible: true, imagenUrl: '' });
  };

  const confirmarEliminarProducto = async () => {
    if (await bloquearSiSinConexion()) return;
    if (!confirmarEliminarPlatillo) return;
    const { id, nombre } = confirmarEliminarPlatillo;
    setConfirmarEliminarPlatillo(null);

    try {
      await api.delete(`/productos/${id}`);
      persistirFotoPlatilloLocal(id, '');
      mostrarMensaje(`Platillo '${nombre}' eliminado del menú.`, 3500);
      cargarDatosRestaurante();
    } catch {
      vaciarDatosPorDesconexion();
    }
  };

  const cambiarEstadoPedido = async (idPedido, nuevoEstado) => {
    if (await bloquearSiSinConexion()) return;

    const repartidorLimpio = String(repartidoresPorPedido[idPedido] ?? '').trim();
    const esRecogerPedido = String(
      pedidos.find(p => p.id === idPedido)?.direccionCliente || ''
    ).toLowerCase().includes('recoger');

    if (nuevoEstado === 'HACIA_DOMICILIO' && !esRecogerPedido && !repartidorLimpio) {
      setError(`Asigna el nombre del repartidor para ORD-${idPedido} antes de enviarlo a domicilio.`);
      setTimeout(() => setError(null), 3500);
      return;
    }

    try {
      await api.put(`/pedidos/estado/${idPedido}`, {
        estado: nuevoEstado,
        ...(repartidorLimpio ? { repartidorNombre: repartidorLimpio } : {})
      });
      cargarDatosRestaurante();
    } catch {
      vaciarDatosPorDesconexion();
    }
  };

  const modalidadUpper = String(modalidadServicio || 'LOCAL_Y_DOMICILIO').toUpperCase().trim();
  const esSoloLocal = modalidadUpper === 'SOLO_LOCAL';
  const permiteRecoger = modalidadUpper === 'DOMICILIO_Y_RECOGER';
  const panelBloqueadoSinConexion = sinConexion || !navigator.onLine;

  const pedidosRecibidos = pedidos.filter(p => p.estado === 'RECIBIDO' || p.estado === 'PENDIENTE');
  const pedidosEnPreparacion = pedidos.filter(p => p.estado === 'EN_PREPARACION' || p.estado === 'PREPARANDO');
  const pedidosHaciaDomicilio = pedidos.filter(p => p.estado === 'HACIA_DOMICILIO');

  const pedidosCompletados = !estaAbierto
    ? []
    : pedidos.filter(p => {
        if (p.estado !== 'COMPLETADO') return false;
        if (!ultimoCierreCaja) return true;
        const fechaRef = new Date(p.fechaCompletado || p.fechaCreacion);
        return fechaRef > new Date(ultimoCierreCaja);
      });

  const ventasDelDiaTotal = pedidosCompletados.reduce((acc, p) => acc + (p.total || 0), 0);

  const ventasPorPlatilloYRepartidor = [];
  pedidosCompletados.forEach(pedido => {
    const repNombre = obtenerNombreRepartidorPedido(pedido, repartidoresPorPedido) || 'Sin repartidor asignado';
    pedido.detalles?.forEach(det => {
      const clave = `${det.nombreProducto}__${repNombre.toLowerCase()}`;
      const existente = ventasPorPlatilloYRepartidor.find(v => v.clave === clave);
      const subtotal = Number(det.precio || 0) * Number(det.cantidad || 0);
      if (existente) {
        existente.cantidad += Number(det.cantidad || 0);
        existente.totalVendido += subtotal;
      } else {
        ventasPorPlatilloYRepartidor.push({
          clave,
          nombre: det.nombreProducto,
          repartidor: repNombre,
          cantidad: Number(det.cantidad || 0),
          totalVendido: subtotal
        });
      }
    });
  });

  const seccionVisible = esSoloLocal && seccionActiva === 'COMANDAS' ? 'MENU' : seccionActiva;

  return (
    <div className={`max-w-6xl mx-auto space-y-5 relative ${temaClaro ? 'text-slate-950' : 'text-slate-100'}`}>

      <input
        ref={inputLogoRef}
        type="file"
        accept="image/*"
        disabled={panelBloqueadoSinConexion}
        onChange={handleLogoChange}
        className="hidden"
      />
      <input
        ref={inputPortadaRef}
        type="file"
        accept="image/*"
        disabled={panelBloqueadoSinConexion}
        onChange={handlePortadaChange}
        className="hidden"
      />
      <input
        ref={inputPlatilloRef}
        type="file"
        accept="image/*"
        disabled={panelBloqueadoSinConexion}
        onChange={handleFotoPlatilloChange}
        className="hidden"
      />

      {error && (
        <div
          className={`p-3.5 rounded-xl text-center text-xs font-bold border ${
            temaClaro
              ? 'bg-red-100 border-red-400 text-red-950'
              : 'bg-red-500/15 border-red-400/50 text-red-200'
          }`}
        >
          {error}
        </div>
      )}

      {nuevaAlertaPedido && !esSoloLocal && !panelBloqueadoSinConexion && (
        <div className="neon-btn-orange text-white p-3.5 rounded-2xl flex items-center justify-between animate-bounce z-50">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🚨</span>
            <div>
              <p className="font-black text-xs">¡Nuevo Pedido Entrante!</p>
              <p className="text-[11px] text-amber-100">Un cliente acaba de enviar una orden a tu establecimiento.</p>
            </div>
          </div>
          <span className="bg-black/30 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full">
            ¡Revisa Recibidos!
          </span>
        </div>
      )}

      <div
        className="relative overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-[#0d2a32] flex flex-col sm:flex-row justify-between items-stretch sm:items-center min-h-[118px]"
        style={{
          boxShadow:
            '0 0 24px rgba(245, 158, 11, 0.28), 0 14px 30px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.14)'
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 360 140"
          preserveAspectRatio="none"
          className="hidden sm:block absolute top-0 right-0 bottom-0 h-full w-[42%]"
        >
          <defs>
            <linearGradient id="goldWaveNegocio" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3cf83" />
              <stop offset="52%" stopColor="#e0a83e" />
              <stop offset="100%" stopColor="#c47e18" />
            </linearGradient>
          </defs>
          <path
            d="M 115 0 C 48 34, 88 76, 36 106 C 12 120, 6 132, 0 140 L 360 140 L 360 0 Z"
            fill="url(#goldWaveNegocio)"
          />
        </svg>

        <div className="relative z-10 px-5 sm:px-6 py-5 flex items-center gap-3.5">
          <div className="icon-3d-pod w-14 h-14 rounded-full overflow-hidden flex items-center justify-center text-2xl shrink-0 border-2 border-amber-400/60">
            {configRestaurante.logoUrl ? (
              <img src={configRestaurante.logoUrl} alt={`Logo ${tituloNegocio}`} className="w-full h-full object-cover" />
            ) : (
              <span>👨‍🍳</span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-black uppercase border ${
                panelBloqueadoSinConexion
                  ? 'bg-red-500/20 text-red-300 border-red-400/40'
                  : estaAbierto
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-red-500/20 text-red-300 border-red-400/40'
              }`}>
                {panelBloqueadoSinConexion
                  ? '🔴 Sin conexión'
                  : estaAbierto
                  ? '🟢 Abierto'
                  : '🔴 Cerrado'}
              </span>
              {calificacionStats.total > 0 && (
                <span className="bg-[#070e14]/80 text-amber-300 border border-amber-400/40 text-[10px] px-2.5 py-0.5 rounded-full font-black">
                  ⭐ {calificacionStats.promedio.toFixed(1)} ({calificacionStats.total})
                </span>
              )}
            </div>
            <h2
              className="text-2xl sm:text-[28px] font-black leading-tight drop-shadow-xs"
              style={temaClaro ? { color: '#f8fafc' } : undefined}
            >
              {tituloNegocio}
            </h2>
            <p
              className="text-[11px] font-extrabold uppercase tracking-wider mt-0.5"
              style={{ color: '#fde68a' }}
            >
              PANEL ADMINISTRATIVO • {obtenerEtiquetaModalidad(modalidadServicio)}
            </p>
          </div>
        </div>

        <div className="relative z-10 px-4 sm:pr-6 py-3 sm:py-4 flex items-center justify-end">
          <div
            className="bg-[#1b1914]/95 border-2 border-amber-300 px-5 py-3 rounded-2xl text-center w-full sm:w-auto min-w-[215px] space-y-2"
            style={{ boxShadow: '0 0 24px rgba(251, 191, 36, 0.65), 0 8px 18px rgba(0, 0, 0, 0.55)' }}
          >
            <div>
              <p
                className="text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1"
                style={{ color: '#fcd34d' }}
              >
                <span>💰</span>
                <span>VENTAS DEL DÍA</span>
              </p>
              <p
                className="text-xl sm:text-2xl font-black leading-tight mt-0.5"
                style={{ color: '#f8fafc' }}
              >
                ${ventasDelDiaTotal.toFixed(2)}{' '}
                <span
                  className="text-[10px] font-extrabold"
                  style={{ color: '#fde68a' }}
                >
                  MXN
                </span>
              </p>
              <p
                className="text-[10px] font-semibold mt-0.5"
                style={{ color: '#fef3c7' }}
              >
                {panelBloqueadoSinConexion
                  ? 'Sin señal • Panel bloqueado'
                  : estaAbierto
                  ? `${pedidosCompletados.length} órdenes completadas`
                  : 'Turno cerrado • Inicia ventas'}
              </p>
            </div>
            {estaAbierto ? (
              <button
                type="button"
                disabled={cambiandoCaja || panelBloqueadoSinConexion}
                onClick={() => handleToggleCaja(false)}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-black py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cambiandoCaja ? 'Cerrando...' : '🔒 Cerrar Día / Caja'}
              </button>
            ) : (
              <button
                type="button"
                disabled={cambiandoCaja || panelBloqueadoSinConexion}
                onClick={() => handleToggleCaja(true)}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cambiandoCaja ? 'Abriendo...' : '🟢 Iniciar Ventas (Abrir)'}
              </button>
            )}
          </div>
        </div>
      </div>

      {mensaje && (
        <div
          className={`p-3 rounded-xl text-center text-xs font-bold border ${
            temaClaro
              ? 'bg-emerald-100 border-emerald-400 text-emerald-950'
              : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.25)]'
          }`}
        >
          {mensaje}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

        <aside className={`lg:col-span-3 neon-amber-card p-3.5 rounded-2xl space-y-2 lg:sticky lg:top-24 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
          <p className={`text-[10px] font-black uppercase tracking-wider px-2.5 pt-1 pb-1 ${tSuave}`}>
            Módulos del Negocio
          </p>

          {!esSoloLocal && (
            <button
              type="button"
              onClick={() => setSeccionActiva('COMANDAS')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-between ${
                seccionVisible === 'COMANDAS'
                  ? temaClaro
                    ? 'bg-amber-200/80 text-slate-950 border border-amber-500'
                    : 'bg-amber-400/15 text-amber-300 border border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                  : temaClaro
                  ? 'text-slate-900 hover:bg-[#ebe6dc] border border-transparent'
                  : 'text-slate-300 hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2">
                <span>🕒</span>
                <span>Comandas</span>
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] border ${
                temaClaro
                  ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
              }`}>
                {pedidosRecibidos.length + pedidosEnPreparacion.length + pedidosHaciaDomicilio.length}
              </span>
            </button>
          )}

          {!esSoloLocal && (
            <button
              type="button"
              onClick={() => setSeccionActiva('VENTAS')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-between ${
                seccionVisible === 'VENTAS'
                  ? temaClaro
                    ? 'bg-amber-200/80 text-slate-950 border border-amber-500'
                    : 'bg-amber-400/15 text-amber-300 border border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                  : temaClaro
                  ? 'text-slate-900 hover:bg-[#ebe6dc] border border-transparent'
                  : 'text-slate-300 hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2">
                <span>📊</span>
                <span>Ventas del Día</span>
              </span>
              <span className={`text-[10px] font-extrabold ${tSubAcento}`}>
                ${ventasDelDiaTotal.toFixed(0)}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSeccionActiva('MENU')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-between ${
              seccionVisible === 'MENU'
                ? temaClaro
                  ? 'bg-amber-200/80 text-slate-950 border border-amber-500'
                  : 'bg-amber-400/15 text-amber-300 border border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                : temaClaro
                ? 'text-slate-900 hover:bg-[#ebe6dc] border border-transparent'
                : 'text-slate-300 hover:bg-white/5 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2">
              <span>📜</span>
              <span>Menú</span>
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] ${
              temaClaro ? 'bg-slate-200 text-slate-950' : 'bg-white/10 text-slate-200'
            }`}>
              {productos.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSeccionActiva('PROMOS')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-between ${
              seccionVisible === 'PROMOS'
                ? temaClaro
                  ? 'bg-amber-200/80 text-slate-950 border border-amber-500'
                  : 'bg-amber-400/15 text-amber-300 border border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                : temaClaro
                ? 'text-slate-900 hover:bg-[#ebe6dc] border border-transparent'
                : 'text-slate-300 hover:bg-white/5 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2">
              <span>🔥</span>
              <span>Promociones</span>
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${
              temaClaro
                ? 'bg-orange-100 text-orange-950 border-orange-400'
                : 'bg-orange-500/20 text-orange-300 border-orange-400/35'
            }`}>
              {promociones.filter(p => p.disponible).length}
            </span>
          </button>

          <div className={`border-t pt-2 mt-1 ${temaClaro ? 'border-slate-200' : 'border-white/10'}`}>
            <button
              type="button"
              onClick={() => setSeccionActiva('CONFIG')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-between ${
                seccionVisible === 'CONFIG'
                  ? temaClaro
                    ? 'bg-amber-200/80 text-slate-950 border border-amber-500'
                    : 'bg-amber-400/15 text-amber-300 border border-amber-400/60 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                  : temaClaro
                  ? 'text-slate-900 hover:bg-[#ebe6dc] border border-transparent'
                  : 'text-slate-300 hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2">
                <span>🏛️</span>
                <span>Banco y Modalidad</span>
              </span>
            </button>
          </div>
        </aside>

        <section className="lg:col-span-9 space-y-5 min-w-0">

          {seccionVisible === 'COMANDAS' && !esSoloLocal && (
            <div
              className="bg-[#d7eee7] text-[#0f172a] p-5 sm:p-6 rounded-2xl border-2 border-emerald-300/80 space-y-4"
              style={{ boxShadow: '0 0 22px rgba(16, 185, 129, 0.22), 0 14px 30px rgba(0, 0, 0, 0.6)' }}
            >
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-emerald-900/15 pb-3">
                <h3 className="text-sm sm:text-base font-black text-[#0f172a] flex items-center gap-2">
                  <span>🕒</span>
                  <span>
                    {permiteRecoger
                      ? 'Comandas en Tiempo Real (Domicilio y Recoger)'
                      : 'Comandas y Pedidos en Tiempo Real'}
                  </span>
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                <div
                  className="bg-[#123c33] text-white p-3.5 rounded-2xl border-2 border-emerald-400/65 space-y-2.5 min-w-0"
                  style={{ boxShadow: '0 0 16px rgba(16, 185, 129, 0.22)' }}
                >
                  <div className="flex justify-between items-center pb-2 border-b border-white/15">
                    <span className="font-black text-emerald-200 text-xs flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]"></span>
                      <span>Recibidos</span>
                    </span>
                    <span className="bg-amber-400 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black shadow-[0_0_10px_rgba(251,191,36,0.55)]">
                      {pedidosRecibidos.length}
                    </span>
                  </div>

                  {loading && pedidos.length === 0 ? (
                    <p className="text-[11px] text-emerald-100/70 text-center py-6">Cargando...</p>
                  ) : pedidosRecibidos.length === 0 ? (
                    <p className="text-[11px] text-emerald-100/70 text-center py-6 font-medium">
                      {panelBloqueadoSinConexion ? 'Sin conexión: esperando señal' : 'Sin pedidos en este estado'}
                    </p>
                  ) : (
                    pedidosRecibidos.map(ped => {
                      const imagenComprobante = ped.comprobanteUrl || ped.comprobante || ped.imagenComprobante || ped.voucher || ped.urlComprobante;
                      const srcComprobante = imagenComprobante
                        ? (imagenComprobante.startsWith('data:') || imagenComprobante.startsWith('http') || imagenComprobante.startsWith('/')
                            ? imagenComprobante
                            : `data:image/png;base64,${imagenComprobante}`)
                        : '';

                      return (
                        <div key={ped.id} className="bg-white text-slate-900 p-3 rounded-xl border border-emerald-200 shadow-sm space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="font-black text-[11px] text-slate-900">ORD-{ped.id}</span>
                            <span className="text-[10px] text-slate-500 font-semibold">
                              {new Date(ped.fechaCreacion || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="space-y-0.5 text-[11px]">
                            <p className="font-extrabold text-slate-900 truncate">{ped.clienteNombre}</p>
                            <p className="text-slate-600 truncate">📞 {ped.telefonoCliente}</p>
                            <p className="text-emerald-700 font-bold truncate">📍 {ped.direccionCliente || "Pasar a recoger"}</p>
                          </div>
                          <div className="bg-slate-100 p-2 rounded-lg text-[11px] space-y-0.5 font-semibold text-slate-800">
                            {ped.detalles?.map((d, i) => <div key={i} className="truncate">• {d.cantidad}x {d.nombreProducto}</div>)}
                          </div>

                          {srcComprobante && (
                            <div className="bg-slate-100 p-2 rounded-lg border border-slate-200 text-center space-y-1">
                              <p className="text-[10px] font-extrabold text-indigo-700">📎 Comprobante de Pago:</p>
                              <button
                                type="button"
                                onClick={() => setComprobanteAbierto({ src: srcComprobante, orden: ped.id, cliente: ped.clienteNombre })}
                                className="block w-full cursor-pointer"
                              >
                                <img
                                  src={srcComprobante}
                                  alt="Comprobante"
                                  className="w-full h-24 object-cover rounded-md border border-slate-300"
                                />
                              </button>
                            </div>
                          )}

                          <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 text-[11px]">
                            <span className="text-slate-500 truncate">Pago: {ped.metodoPago}</span>
                            <span className="font-black text-emerald-700">${ped.total?.toFixed(2)}</span>
                          </div>
                          <button
                            type="button"
                            disabled={panelBloqueadoSinConexion}
                            onClick={() => cambiarEstadoPedido(ped.id, 'EN_PREPARACION')}
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black py-1.5 rounded-full transition cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.5)] disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Preparar →
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="bg-[#0f463a] text-white p-3.5 rounded-2xl border-2 border-emerald-400/75 space-y-2.5 min-w-0"
                  style={{ boxShadow: '0 0 18px rgba(16, 185, 129, 0.28)' }}
                >
                  <div className="flex justify-between items-center pb-2 border-b border-white/15">
                    <span className="font-black text-emerald-200 text-xs flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7]"></span>
                      <span>En Preparación</span>
                    </span>
                    <span className="bg-emerald-400 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black shadow-[0_0_10px_rgba(52,211,153,0.6)]">
                      {pedidosEnPreparacion.length}
                    </span>
                  </div>

                  {pedidosEnPreparacion.length === 0 ? (
                    <p className="text-[11px] text-emerald-100/70 text-center py-6 font-medium">
                      {panelBloqueadoSinConexion ? 'Sin conexión: esperando señal' : 'Sin pedidos en este estado'}
                    </p>
                  ) : (
                    pedidosEnPreparacion.map(ped => {
                      const esRecoger = String(ped.direccionCliente || '').toLowerCase().includes('recoger');
                      const repActual = repartidoresPorPedido[ped.id] ?? obtenerNombreRepartidorPedido(ped, repartidoresPorPedido);

                      return (
                        <div key={ped.id} className="bg-white text-slate-900 p-3 rounded-xl border border-emerald-200 shadow-sm space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="font-black text-[11px] text-slate-900">ORD-{ped.id}</span>
                            <span className="text-[10px] text-slate-500 font-semibold">
                              {new Date(ped.fechaCreacion || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="space-y-0.5 text-[11px]">
                            <p className="font-extrabold text-slate-900 truncate">{ped.clienteNombre}</p>
                            <p className="text-slate-600 truncate">📞 {ped.telefonoCliente}</p>
                            <p className="text-emerald-700 font-bold truncate">📍 {ped.direccionCliente || "Pasar a recoger"}</p>
                          </div>
                          <div className="bg-slate-100 p-2 rounded-lg text-[11px] space-y-0.5 font-semibold text-slate-800">
                            {ped.detalles?.map((d, i) => <div key={i} className="truncate">• {d.cantidad}x {d.nombreProducto}</div>)}
                          </div>

                          {!esRecoger && (
                            <div className="space-y-1">
                              <label className="block text-[10px] font-extrabold text-slate-700">
                                🛵 Repartidor asignado
                              </label>
                              <input
                                type="text"
                                value={repActual}
                                disabled={panelBloqueadoSinConexion}
                                onChange={(e) => handleRepartidorChange(ped.id, e.target.value)}
                                placeholder="Nombre del repartidor"
                                className="w-full px-2.5 py-1.5 bg-slate-100 border border-slate-300 rounded-lg text-[11px] text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                              />
                            </div>
                          )}

                          <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 text-[11px]">
                            <span className="text-slate-500 truncate">Pago: {ped.metodoPago}</span>
                            <span className="font-black text-emerald-700">${ped.total?.toFixed(2)}</span>
                          </div>
                          <button
                            type="button"
                            disabled={panelBloqueadoSinConexion}
                            onClick={() => cambiarEstadoPedido(ped.id, 'HACIA_DOMICILIO')}
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black py-1.5 rounded-full transition cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.5)] disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {esRecoger ? 'Listo para Recoger 🛍️' : 'Enviar a Domicilio 🛵'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="bg-[#123c33] text-white p-3.5 rounded-2xl border-2 border-emerald-400/65 space-y-2.5 min-w-0"
                  style={{ boxShadow: '0 0 16px rgba(16, 185, 129, 0.22)' }}
                >
                  <div className="flex justify-between items-center pb-2 border-b border-white/15">
                    <span className="font-black text-emerald-200 text-xs flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span>
                      <span>{permiteRecoger ? 'En Camino / Recogida' : 'Hacia el Domicilio'}</span>
                    </span>
                    <span className="bg-emerald-400 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black shadow-[0_0_10px_rgba(52,211,153,0.6)]">
                      {pedidosHaciaDomicilio.length}
                    </span>
                  </div>

                  {pedidosHaciaDomicilio.length === 0 ? (
                    <p className="text-[11px] text-emerald-100/70 text-center py-6 font-medium">
                      {panelBloqueadoSinConexion ? 'Sin conexión: esperando señal' : 'Sin pedidos en este estado'}
                    </p>
                  ) : (
                    pedidosHaciaDomicilio.map(ped => {
                      const nombreRep = obtenerNombreRepartidorPedido(ped, repartidoresPorPedido);
                      return (
                        <div key={ped.id} className="bg-white text-slate-900 p-3 rounded-xl border border-emerald-200 shadow-sm space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="font-black text-[11px] text-slate-900">ORD-{ped.id}</span>
                            <span className="text-[10px] text-slate-500 font-semibold">
                              {new Date(ped.fechaCreacion || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="space-y-0.5 text-[11px]">
                            <p className="font-extrabold text-slate-900 truncate">{ped.clienteNombre}</p>
                            <p className="text-slate-600 truncate">📞 {ped.telefonoCliente}</p>
                            <p className="text-emerald-700 font-bold truncate">📍 {ped.direccionCliente || "Pasar a recoger"}</p>
                            <p className="text-indigo-700 font-extrabold truncate">
                              🛵 Repartidor: {nombreRep || "No asignado"}
                            </p>
                          </div>
                          <div className="bg-slate-100 p-2 rounded-lg text-[11px] space-y-0.5 font-semibold text-slate-800">
                            {ped.detalles?.map((d, i) => <div key={i} className="truncate">• {d.cantidad}x {d.nombreProducto}</div>)}
                          </div>
                          <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 text-[11px]">
                            <span className="text-slate-500 truncate">Pago: {ped.metodoPago}</span>
                            <span className="font-black text-emerald-700">${ped.total?.toFixed(2)}</span>
                          </div>
                          <button
                            type="button"
                            disabled={panelBloqueadoSinConexion}
                            onClick={() => cambiarEstadoPedido(ped.id, 'COMPLETADO')}
                            className="neon-btn-orange w-full text-white text-[11px] font-black py-1.5 rounded-full transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Completar / Entregado ✅
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

              </div>
            </div>
          )}

          {seccionVisible === 'VENTAS' && !esSoloLocal && (
            <div className={`neon-amber-card p-5 sm:p-6 rounded-2xl space-y-3.5 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
              <h3 className={`text-sm font-black flex items-center gap-2 ${tPrincipal}`}>
                <span className="icon-3d-pod w-8 h-8 rounded-xl flex items-center justify-center text-base">📊</span>
                <span>Desglose de Ventas del Día por Producto</span>
              </h3>
              {ventasPorPlatilloYRepartidor.length === 0 ? (
                <div className={`p-6 rounded-xl text-center border border-dashed ${temaClaro ? 'bg-[#faf8f4] border-slate-300' : 'bg-[#070e14] border-white/15'}`}>
                  <p className={`text-xs font-medium ${tSuave}`}>
                    {panelBloqueadoSinConexion
                      ? 'Sin conexión: los datos de ventas aparecerán cuando se restablezca la conexión.'
                      : 'Aún no hay ventas completadas hoy.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className={`border-b text-[10px] font-black uppercase tracking-wider ${temaClaro ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'}`}>
                        <th className="py-2.5 px-3">Producto / Platillo</th>
                        <th className="py-2.5 px-3">Repartidor</th>
                        <th className="py-2.5 px-3 text-center">Cantidad Vendida</th>
                        <th className="py-2.5 px-3 text-right">Total Generado</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y text-xs font-medium ${temaClaro ? 'divide-slate-200' : 'divide-white/10'}`}>
                      {ventasPorPlatilloYRepartidor.map((item) => (
                        <tr key={item.clave} className={`transition ${temaClaro ? 'hover:bg-[#faf8f4]' : 'hover:bg-white/5'}`}>
                          <td className={`py-2.5 px-3 font-bold ${tPrincipal}`}>🍔 {item.nombre}</td>
                          <td className={`py-2.5 px-3 font-semibold ${tRepartidor}`}>🛵 {item.repartidor}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                              temaClaro
                                ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                            }`}>
                              {item.cantidad} pzas
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-black ${tPrecio}`}>
                            ${item.totalVendido.toFixed(2)} MXN
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {seccionVisible === 'MENU' && (
            <div className="space-y-5">
              <div className={`neon-amber-card p-5 sm:p-6 rounded-2xl ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
                <div className="mb-3.5">
                  <h3 className={`text-sm font-black flex items-center gap-2 ${tPrincipal}`}>
                    <span className="icon-3d-pod w-8 h-8 rounded-xl flex items-center justify-center text-base">
                      {editandoId ? "✏️" : "➕"}
                    </span>
                    <span>{editandoId ? "Editar Platillo" : "Registrar Nuevo Platillo al Menú"}</span>
                  </h3>
                  {panelBloqueadoSinConexion && (
                    <p className={`text-[11px] font-bold mt-1 ${temaClaro ? 'text-rose-700' : 'text-rose-300'}`}>
                      {MENSAJE_SIN_CONEXION_PANEL}
                    </p>
                  )}
                </div>

                <form onSubmit={handleGuardarProducto} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Nombre del Platillo</label>
                      <input
                        type="text"
                        name="nombre"
                        value={formData.nombre}
                        onChange={handleInputChange}
                        disabled={panelBloqueadoSinConexion}
                        required
                        className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInput}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Precio ($ MXN)</label>
                      <input
                        type="number"
                        step="0.50"
                        name="precio"
                        value={formData.precio}
                        onChange={handleInputChange}
                        disabled={panelBloqueadoSinConexion}
                        required
                        className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInput}`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Descripción</label>
                    <input
                      type="text"
                      name="descripcion"
                      value={formData.descripcion}
                      onChange={handleInputChange}
                      disabled={panelBloqueadoSinConexion}
                      className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInput}`}
                    />
                  </div>

                  <div className={`flex flex-col sm:flex-row items-start sm:items-center gap-3.5 p-3.5 rounded-xl border ${tCajaSub}`}>
                    <div className={`w-20 h-16 rounded-xl overflow-hidden border border-amber-400/40 flex items-center justify-center shrink-0 ${temaClaro ? 'bg-slate-200' : 'bg-[#122332]'}`}>
                      {formData.imagenUrl ? (
                        <img src={formData.imagenUrl} alt="Vista previa platillo" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl">🍽️</span>
                      )}
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <label className={`block text-[11px] font-bold ${tPrincipal}`}>
                        Foto del Platillo
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={panelBloqueadoSinConexion}
                          onClick={() => inputPlatilloRef.current?.click()}
                          className={`border border-amber-400/35 font-bold px-3 py-1.5 rounded-lg text-[11px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            temaClaro
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                              : 'bg-[#172836] hover:bg-[#1f3446] text-amber-200'
                          }`}
                        >
                          🖼️ Elegir foto de galería
                        </button>
                        {formData.imagenUrl && !procesandoFotoPlatillo && !panelBloqueadoSinConexion && (
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, imagenUrl: '' }))}
                            className={`text-[10px] hover:underline font-bold cursor-pointer ${temaClaro ? 'text-rose-700' : 'text-rose-300'}`}
                          >
                            Quitar foto
                          </button>
                        )}
                      </div>
                      {procesandoFotoPlatillo && (
                        <p className={`text-[10px] font-semibold ${tSubAcento}`}>Procesando foto...</p>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={procesandoFotoPlatillo || panelBloqueadoSinConexion}
                      className="neon-btn-orange text-white font-black px-5 py-2 rounded-xl text-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {editandoId ? "Actualizar Platillo" : "Guardar en el Menú"}
                    </button>
                    {editandoId && (
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                          temaClaro
                            ? 'bg-slate-200 hover:bg-slate-300 text-slate-950'
                            : 'bg-[#172836] hover:bg-[#1f3446] text-slate-200'
                        }`}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className={`neon-amber-card p-5 sm:p-6 rounded-2xl ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
                <h3 className={`text-sm font-black mb-3.5 flex items-center gap-2 ${tPrincipal}`}>
                  <span className="icon-3d-pod w-8 h-8 rounded-xl flex items-center justify-center text-base">📜</span>
                  <span>Menú Publicado Actual</span>
                </h3>
                {productos.length === 0 ? (
                  <p className={`text-center py-6 text-xs font-medium ${tSuave}`}>
                    {panelBloqueadoSinConexion ? MENSAJE_SIN_CONEXION_PANEL : 'No hay platillos registrados.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {productos.map(prod => {
                      const fotoProd = prod.imagenUrl || prod.ImagenUrl || fotosPlatillos[String(prod.id)] || '';
                      return (
                        <div key={prod.id} className={`p-3.5 rounded-xl border border-amber-400/25 flex justify-between items-start gap-3 ${tCajaSub}`}>
                          <div className="flex items-start gap-3 min-w-0">
                            <div className={`w-14 h-14 rounded-lg overflow-hidden border flex items-center justify-center shrink-0 ${temaClaro ? 'bg-slate-200 border-slate-300' : 'bg-[#122332] border-white/10'}`}>
                              {fotoProd ? (
                                <img src={fotoProd} alt={prod.nombre} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xl">🍔</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <h4 className={`font-extrabold text-xs truncate ${tPrincipal}`}>{prod.nombre}</h4>
                              <p className={`text-[11px] mt-0.5 line-clamp-2 ${tSuave}`}>{prod.descripcion}</p>
                              <p className={`text-xs font-black mt-1.5 ${tPrecio}`}>${prod.precio.toFixed(2)} MXN</p>
                            </div>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={panelBloqueadoSinConexion}
                              onClick={() => iniciarEdicion(prod)}
                              className="icon-3d-pod p-1.5 rounded-lg hover:brightness-110 transition text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Editar"
                            >
                              ✏️
                            </button>
                            <button
                              type="button"
                              disabled={panelBloqueadoSinConexion}
                              onClick={() => setConfirmarEliminarPlatillo({ id: prod.id, nombre: prod.nombre })}
                              className="icon-3d-pod p-1.5 rounded-lg hover:border-red-400/60 transition text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Eliminar"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {seccionVisible === 'PROMOS' && (
            <div className={`neon-amber-card p-5 sm:p-6 rounded-2xl space-y-4 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
              <div className={`flex flex-wrap justify-between items-center gap-2 border-b pb-3 ${temaClaro ? 'border-slate-200' : 'border-white/10'}`}>
                <div>
                  <h3 className={`text-sm sm:text-base font-black flex items-center gap-2 ${tPrincipal}`}>
                    <span className="icon-3d-pod w-8 h-8 rounded-xl flex items-center justify-center text-base">🔥</span>
                    <span>Promociones del Negocio</span>
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${panelBloqueadoSinConexion ? (temaClaro ? 'text-rose-700 font-bold' : 'text-rose-300 font-bold') : tSuave}`}>
                    {panelBloqueadoSinConexion
                      ? MENSAJE_SIN_CONEXION_PANEL
                      : 'Publica promociones y cámbialas entre disponible o agotada cuando se terminen.'}
                  </p>
                </div>
                <span className={`text-[10px] font-extrabold px-3 py-1 rounded-full border ${
                  temaClaro
                    ? 'bg-amber-100 text-amber-950 border-amber-400'
                    : 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                }`}>
                  {promociones.filter(p => p.disponible).length} disponibles
                </span>
              </div>

              <form onSubmit={handleGuardarPromocion} className={`space-y-3 p-4 rounded-xl border ${tCajaSub}`}>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Título de la Promoción</label>
                    <input
                      type="text"
                      name="titulo"
                      value={promoForm.titulo}
                      onChange={handlePromoInputChange}
                      disabled={panelBloqueadoSinConexion}
                      placeholder="Ej. 2x1 en Hamburguesas Clásicas"
                      required
                      className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInputPromo}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Precio Promo ($ MXN opcional)</label>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      name="precioPromo"
                      value={promoForm.precioPromo}
                      onChange={handlePromoInputChange}
                      disabled={panelBloqueadoSinConexion}
                      placeholder="Ej. 99.00"
                      className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInputPromo}`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>Detalles o Condiciones</label>
                  <input
                    type="text"
                    name="descripcion"
                    value={promoForm.descripcion}
                    onChange={handlePromoInputChange}
                    disabled={panelBloqueadoSinConexion}
                    placeholder="Ej. Válido hoy hasta agotar existencias."
                    className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 font-medium ${tInputPromo}`}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={panelBloqueadoSinConexion}
                    className="neon-btn-orange text-white font-black px-4 py-2 rounded-xl text-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {editandoPromoId ? 'Guardar Cambios' : 'Publicar Promoción'}
                  </button>
                  {editandoPromoId && (
                    <button
                      type="button"
                      onClick={cancelarEdicionPromo}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        temaClaro
                          ? 'bg-slate-200 hover:bg-slate-300 text-slate-950'
                          : 'bg-[#172836] hover:bg-[#1f3446] text-slate-200'
                      }`}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              {panelBloqueadoSinConexion ? (
                <div className={`p-5 rounded-xl text-center border border-dashed ${temaClaro ? 'bg-[#faf8f4] border-slate-300' : 'bg-[#070e14] border-white/15'}`}>
                  <p className={`text-xs font-bold ${tSuave}`}>{MENSAJE_SIN_CONEXION_PANEL}</p>
                </div>
              ) : promociones.length === 0 ? (
                <div className={`p-5 rounded-xl text-center border border-dashed ${temaClaro ? 'bg-[#faf8f4] border-slate-300' : 'bg-[#070e14] border-white/15'}`}>
                  <p className={`text-xs font-medium ${tSuave}`}>Aún no has agregado promociones para este negocio.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {promociones.map((promo) => (
                    <div
                      key={promo.id}
                      className={`p-3.5 rounded-xl border border-amber-400/25 flex flex-col justify-between gap-3 ${tCajaSub}`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                              promo.disponible
                                ? temaClaro
                                  ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                : temaClaro
                                ? 'bg-rose-100 text-rose-950 border-rose-400'
                                : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                            }`}
                          >
                            {promo.disponible ? 'Promociones 🔥' : 'Promociones agotadas'}
                          </span>
                          {promo.precioPromo !== null && promo.precioPromo !== undefined && (
                            <span className={`text-xs font-black ${tPrecio}`}>
                              ${Number(promo.precioPromo).toFixed(2)} MXN
                            </span>
                          )}
                        </div>

                        <h4 className={`font-extrabold text-xs pt-1 ${tPrincipal}`}>{promo.titulo}</h4>
                        {promo.descripcion && (
                          <p className={`text-[11px] ${tSuave}`}>{promo.descripcion}</p>
                        )}
                      </div>

                      <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${temaClaro ? 'border-slate-200' : 'border-white/10'}`}>
                        <button
                          type="button"
                          disabled={panelBloqueadoSinConexion}
                          onClick={() => alternarEstadoPromo(promo.id)}
                          className={`px-3 py-1 rounded-lg text-[10px] font-black transition cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed ${
                            promo.disponible
                              ? temaClaro
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/35'
                              : temaClaro
                              ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-400'
                              : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/35'
                          }`}
                        >
                          {promo.disponible ? 'Marcar Agotada' : 'Marcar Disponible'}
                        </button>

                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={panelBloqueadoSinConexion}
                            onClick={() => iniciarEdicionPromo(promo)}
                            className="icon-3d-pod p-1.5 rounded-lg hover:brightness-110 transition text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Editar promoción"
                          >
                            ✏️
                          </button>
                          <button
                            type="button"
                            disabled={panelBloqueadoSinConexion}
                            onClick={() => eliminarPromocion(promo.id)}
                            className="icon-3d-pod p-1.5 rounded-lg hover:border-red-400/60 transition text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Eliminar promoción"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {seccionVisible === 'CONFIG' && (
            <div className="space-y-5">
              <div className={`neon-amber-card px-5 py-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
                <div className="space-y-0.5">
                  <p className={`text-xs font-black ${tSubAcento}`}>
                    🏷️ Modalidad de Servicio del Negocio
                  </p>
                  <p className={`text-[11px] ${panelBloqueadoSinConexion ? (temaClaro ? 'text-rose-700 font-bold' : 'text-rose-300 font-bold') : tSecundario}`}>
                    {panelBloqueadoSinConexion
                      ? MENSAJE_SIN_CONEXION_PANEL
                      : esSoloLocal
                      ? 'Modo solo local activo: enfocado en tu cuenta de transferencias, promociones y menú.'
                      : permiteRecoger
                      ? 'Modo domicilio y pasar a recoger activo: ideal para negocios que inician.'
                      : 'Modo con envío a domicilio activo.'}
                  </p>
                </div>

                <div className="w-full sm:w-64">
                  <SelectorDesplegable
                    valor={modalidadUpper}
                    disabled={panelBloqueadoSinConexion}
                    onChange={handleCambiarModalidad}
                    temaClaro={temaClaro}
                    tInput={tInput}
                    opciones={MODALIDADES_SERVICIO.map((modo) => ({
                      value: modo.value,
                      label: modo.label
                    }))}
                  />
                </div>
              </div>

              <div className={`neon-amber-card p-5 sm:p-6 rounded-2xl space-y-4 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}>
                <div>
                  <h3 className={`text-sm sm:text-base font-black flex items-center gap-2 ${tPrincipal}`}>
                    <span>🏪</span>
                    <span>Perfil, Portada, Horarios, Tiempo de Preparación y Envío</span>
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${tSuave}`}>
                    Estos datos se mostrarán a los clientes en la lista de comercios y dentro de tu menú.
                  </p>
                </div>

                <form onSubmit={handleGuardarConfiguracion} className="space-y-4">
                  <div className={`flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border ${tCajaSub}`}>
                    <div className={`w-16 h-16 rounded-full overflow-hidden border-2 border-amber-400/70 flex items-center justify-center shrink-0 ${temaClaro ? 'bg-slate-200' : 'bg-[#122332]'}`}>
                      {configRestaurante.logoUrl ? (
                        <img
                          src={configRestaurante.logoUrl}
                          alt="Logo del restaurante"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl">🍔</span>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1">
                      <label className={`block text-[11px] font-bold ${tPrincipal}`}>
                        Logo / Foto de Perfil del Restaurante
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={panelBloqueadoSinConexion}
                          onClick={() => inputLogoRef.current?.click()}
                          className={`border border-amber-400/35 font-bold px-3 py-1.5 rounded-lg text-[11px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            temaClaro
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                              : 'bg-[#172836] hover:bg-[#1f3446] text-amber-200'
                          }`}
                        >
                          🖼️ Elegir logo de galería
                        </button>
                        {configRestaurante.logoUrl && !procesandoLogo && !panelBloqueadoSinConexion && (
                          <button
                            type="button"
                            onClick={() => setConfigRestaurante((prev) => ({ ...prev, logoUrl: '' }))}
                            className={`text-[10px] hover:underline font-bold cursor-pointer ${temaClaro ? 'text-rose-700' : 'text-rose-300'}`}
                          >
                            Quitar logo actual
                          </button>
                        )}
                      </div>
                      {procesandoLogo && (
                        <p className={`text-[10px] font-semibold ${tSubAcento}`}>Procesando logo...</p>
                      )}
                    </div>
                  </div>

                  <div className={`flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border ${tCajaSub}`}>
                    <div className={`w-24 h-16 rounded-xl overflow-hidden border border-amber-400/50 flex items-center justify-center shrink-0 ${temaClaro ? 'bg-slate-200' : 'bg-[#122332]'}`}>
                      {configRestaurante.portadaUrl ? (
                        <img
                          src={configRestaurante.portadaUrl}
                          alt="Portada del restaurante"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl opacity-35">📸</span>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1">
                      <label className={`block text-[11px] font-bold ${tPrincipal}`}>
                        Foto de Portada / Platillo Estrella
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={panelBloqueadoSinConexion}
                          onClick={() => inputPortadaRef.current?.click()}
                          className={`border border-amber-400/35 font-bold px-3 py-1.5 rounded-lg text-[11px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            temaClaro
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                              : 'bg-[#172836] hover:bg-[#1f3446] text-amber-200'
                          }`}
                        >
                          🖼️ Elegir portada de galería
                        </button>
                        {configRestaurante.portadaUrl && !procesandoPortada && !panelBloqueadoSinConexion && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfigRestaurante((prev) => ({ ...prev, portadaUrl: '' }));
                              persistirPortadaLocal('');
                            }}
                            className={`text-[10px] hover:underline font-bold cursor-pointer ${temaClaro ? 'text-rose-700' : 'text-rose-300'}`}
                          >
                            Quitar portada actual
                          </button>
                        )}
                      </div>
                      {procesandoPortada && (
                        <p className={`text-[10px] font-semibold ${tSubAcento}`}>Procesando portada...</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>
                        Días y Horario de Atención
                      </label>
                      <input
                        type="text"
                        disabled={panelBloqueadoSinConexion}
                        value={configRestaurante.horarioAtencion}
                        onChange={(e) =>
                          setConfigRestaurante((prev) => ({ ...prev, horarioAtencion: e.target.value }))
                        }
                        placeholder="Ej. Lun - Dom: 9:00 AM - 10:00 PM"
                        required
                        className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 ${tInput}`}
                      />
                    </div>

                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>
                        Tiempo Aproximado de Preparación
                      </label>
                      <input
                        type="text"
                        disabled={panelBloqueadoSinConexion}
                        value={configRestaurante.tiempoPreparacion}
                        onChange={(e) =>
                          setConfigRestaurante((prev) => ({ ...prev, tiempoPreparacion: e.target.value }))
                        }
                        placeholder="Ej. 25-40 min"
                        required
                        className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 ${tInput}`}
                      />
                    </div>
                  </div>

                  <div className={`p-4 rounded-xl border space-y-3 ${tCajaSub}`}>
                    <label className={`inline-flex items-center gap-2 text-xs font-bold ${panelBloqueadoSinConexion ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${tPrincipal}`}>
                      <input
                        type="checkbox"
                        disabled={panelBloqueadoSinConexion}
                        checked={Boolean(configRestaurante.envioGratis)}
                        onChange={(e) =>
                          setConfigRestaurante((prev) => ({
                            ...prev,
                            envioGratis: e.target.checked,
                            costoEnvio: e.target.checked ? '0' : prev.costoEnvio
                          }))
                        }
                        className="rounded accent-emerald-500 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <span>Envío gratis</span>
                    </label>

                    {!configRestaurante.envioGratis && (
                      <div className="max-w-xs">
                        <label className={`block text-[11px] font-bold mb-1 ${tSecundario}`}>
                          Costo de Envío ($ MXN)
                        </label>
                        <input
                          type="number"
                          step="0.50"
                          min="0"
                          disabled={panelBloqueadoSinConexion}
                          value={configRestaurante.costoEnvio}
                          onChange={(e) =>
                            setConfigRestaurante((prev) => ({ ...prev, costoEnvio: e.target.value }))
                          }
                          placeholder="Ej. 25.00"
                          required
                          className={`w-full px-3.5 py-2 border rounded-xl text-xs focus:outline-none focus:ring-2 ${tInputPromo}`}
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={guardandoConfig || procesandoLogo || procesandoPortada || panelBloqueadoSinConexion}
                    className="neon-btn-orange text-white font-black px-5 py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {guardandoConfig ? 'Guardando...' : 'Guardar Perfil del Restaurante'}
                  </button>
                </form>
              </div>

              <div
                className="bg-[#d7eee7] text-[#0f172a] p-5 sm:p-6 rounded-2xl border-2 border-emerald-300/80"
                style={{ boxShadow: '0 0 22px rgba(16, 185, 129, 0.22), 0 12px 26px rgba(0, 0, 0, 0.55)' }}
              >
                <div className="mb-3.5">
                  <h3 className="text-sm sm:text-base font-black text-[#0f172a] flex items-center gap-2">
                    <span className="text-teal-800 text-base">🏛️</span>
                    <span>Configuración de Cuenta para Transferencias</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Estos datos se mostrarán automáticamente a los clientes cuando elijan pagar por transferencia.
                  </p>
                </div>

                <form onSubmit={guardarDatosBanco} className="space-y-3.5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Banco</label>
                      <input
                        type="text"
                        disabled={panelBloqueadoSinConexion}
                        value={datosBanco.banco}
                        onFocus={() => { editandoBancoRef.current = true; }}
                        onBlur={() => { editandoBancoRef.current = false; }}
                        onChange={(e) => {
                          editandoBancoRef.current = true;
                          const val = e.target.value;
                          setDatosBanco((prev) => ({ ...prev, banco: val }));
                        }}
                        placeholder="Ej. BBVA / Banco Azteca"
                        required
                        className="w-full px-3.5 py-2 bg-[#ebf7f3] border border-emerald-800/15 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Número de Tarjeta / CLABE</label>
                      <input
                        type="text"
                        disabled={panelBloqueadoSinConexion}
                        value={datosBanco.numeroCuenta}
                        onFocus={() => { editandoBancoRef.current = true; }}
                        onBlur={() => { editandoBancoRef.current = false; }}
                        onChange={(e) => {
                          editandoBancoRef.current = true;
                          const val = e.target.value;
                          setDatosBanco((prev) => ({ ...prev, numeroCuenta: val }));
                        }}
                        placeholder="Ej. 2343 4567 8765 1234"
                        required
                        className="w-full px-3.5 py-2 bg-[#ebf7f3] border border-emerald-800/15 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Nombre del Titular</label>
                      <input
                        type="text"
                        disabled={panelBloqueadoSinConexion}
                        value={datosBanco.titular}
                        onFocus={() => { editandoBancoRef.current = true; }}
                        onBlur={() => { editandoBancoRef.current = false; }}
                        onChange={(e) => {
                          editandoBancoRef.current = true;
                          const val = e.target.value;
                          setDatosBanco((prev) => ({ ...prev, titular: val }));
                        }}
                        placeholder="Ej. Marcos Antonio Lopez Garcia"
                        required
                        className="w-full px-3.5 py-2 bg-[#ebf7f3] border border-emerald-800/15 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="pt-0.5">
                    <button
                      type="submit"
                      disabled={guardandoBanco || panelBloqueadoSinConexion}
                      className="neon-btn-violet text-white font-extrabold px-4 py-2 rounded-xl text-xs transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span>
                        {guardandoBanco
                          ? 'Guardando...'
                          : bancoGuardadoFeedback
                          ? '¡Guardar Datos Bancarios!'
                          : 'Guardar Datos Bancarios'}
                      </span>
                      <span>💾</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </section>
      </div>

      {comprobanteAbierto && !panelBloqueadoSinConexion && (
        <div
          onClick={() => setComprobanteAbierto(null)}
          className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`neon-amber-card rounded-2xl max-w-lg w-full p-5 space-y-3.5 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className={`text-sm font-black ${tPrincipal}`}>
                  📎 Comprobante de Pago • ORD-{comprobanteAbierto.orden}
                </h3>
                {comprobanteAbierto.cliente && (
                  <p className={`text-[11px] font-semibold ${tSuave}`}>
                    Cliente: {comprobanteAbierto.cliente}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setComprobanteAbierto(null)}
                className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                  temaClaro
                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-950'
                    : 'bg-[#172836] hover:bg-[#1f3446] text-slate-200'
                }`}
              >
                Cerrar ✕
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-amber-400/30 bg-black/40 flex items-center justify-center max-h-[70vh]">
              <img
                src={comprobanteAbierto.src}
                alt={`Comprobante ORD-${comprobanteAbierto.orden}`}
                className="max-w-full max-h-[68vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {confirmarCerrarCaja && !panelBloqueadoSinConexion && (
        <div
          onClick={() => setConfirmarCerrarCaja(false)}
          className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`neon-amber-card rounded-2xl max-w-md w-full p-6 space-y-4 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}
          >
            <div className="space-y-1.5">
              <span className={`text-[10px] font-black uppercase tracking-wider ${tSubAcento}`}>
                Confirmar Acción
              </span>
              <h3 className={`text-base font-black ${tPrincipal}`}>Cerrar Día / Caja</h3>
              <p className={`text-xs leading-relaxed ${tSecundario}`}>
                ¿Cerrar caja / cerrar día? Las ventas del turno se reiniciarán a{' '}
                <strong className={tPrecio}>$0.00</strong> y tu restaurante aparecerá como{' '}
                <strong className={temaClaro ? 'text-rose-700' : 'text-rose-300'}>CERRADO</strong> para los clientes hasta que inicies ventas de nuevo.
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmarCerrarCaja(false)}
                className={`flex-1 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer ${
                  temaClaro
                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-950'
                    : 'bg-[#172836] hover:bg-[#1f3446] text-slate-200'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={cambiandoCaja || panelBloqueadoSinConexion}
                onClick={() => ejecutarCambioCaja(false)}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
              >
                Sí, Cerrar Caja
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmarEliminarPlatillo && !panelBloqueadoSinConexion && (
        <div
          onClick={() => setConfirmarEliminarPlatillo(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`neon-amber-card rounded-2xl max-w-sm w-full p-6 space-y-4 ${temaClaro ? 'bg-[#f6f3ec] text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}
          >
            <div className="space-y-1.5">
              <span className={`text-[10px] font-black uppercase tracking-wider ${temaClaro ? 'text-rose-700' : 'text-rose-400'}`}>
                Confirmar Acción
              </span>
              <h3 className={`text-base font-black ${tPrincipal}`}>Eliminar Platillo</h3>
              <p className={`text-xs leading-relaxed ${tSecundario}`}>
                ¿Eliminar <strong className={tPrincipal}>{confirmarEliminarPlatillo.nombre}</strong> del menú?
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmarEliminarPlatillo(null)}
                className={`flex-1 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer ${
                  temaClaro
                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-950'
                    : 'bg-[#172836] hover:bg-[#1f3446] text-slate-200'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={panelBloqueadoSinConexion}
                onClick={confirmarEliminarProducto}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default PanelRestaurante;