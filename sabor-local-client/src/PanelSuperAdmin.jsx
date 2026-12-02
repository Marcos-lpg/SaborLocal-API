import { useState, useEffect, useRef } from 'react';
import api from './ApiClient';

const MENSAJE_SIN_CONEXION_PANEL = 'Sin conexion tu panel se restablecera cuando regrese la conexion';

const sincronizarCacheOfflineComercios = (listaComercios) => {
  try {
    const activas = (Array.isArray(listaComercios) ? listaComercios : []).filter((com) => {
      if (!com || com.eliminado === true || com.estaEliminado === true) return false;
      const estado = String(com.estado || com.Estado || 'APROBADO').toUpperCase().trim();
      return (
        estado !== 'SUSPENDIDO' &&
        estado !== 'ELIMINADO' &&
        estado !== 'RECHAZADO' &&
        estado !== 'INACTIVO' &&
        estado !== 'BAJA'
      );
    });

    localStorage.setItem('cache_comercios_api', JSON.stringify(activas));
    localStorage.setItem('directorio_offline', JSON.stringify(activas));

    const localesRaw = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
    if (Array.isArray(localesRaw)) {
      const localesFiltrados = localesRaw.filter((loc) => {
        const suspendidoEnLista = activas.some(
          (a) =>
            Number(a?.id ?? a?.Id) === Number(loc?.id ?? loc?.Id) &&
            String(a?.estado || a?.Estado || '').toUpperCase().trim() === 'SUSPENDIDO'
        );
        const sigueActivo = activas.some(
          (a) => Number(a?.id ?? a?.Id) === Number(loc?.id ?? loc?.Id)
        );
        return !suspendidoEnLista && sigueActivo;
      });
      localStorage.setItem('comercios_registrados', JSON.stringify(localesFiltrados));
    }
  } catch {
    // Ignorar error de storage
  }
};

function PanelSuperAdmin({ temaClaro = false }) {
  const [comercios, setComercios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(() => (!navigator.onLine ? MENSAJE_SIN_CONEXION_PANEL : null));
  const [toastNoti, setToastNoti] = useState(null);
  const [confirmacionEliminar, setConfirmacionEliminar] = useState(null);
  const cargandoRef = useRef(false);
  const estadoSinConexionRef = useRef(!navigator.onLine);

  const mostrarToast = (mensaje, tipo = 'exito') => {
    setToastNoti({ mensaje, tipo });
    setTimeout(() => setToastNoti(null), 3500);
  };

  const comprobarEnlaceRedYBackend = async () => {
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
    setError(MENSAJE_SIN_CONEXION_PANEL);
    setComercios([]);
    setConfirmacionEliminar(null);
    setLoading(false);
  };

  const cargarComerciosAdmin = async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;

    try {
      const enlaceActivo = await comprobarEnlaceRedYBackend();
      if (!enlaceActivo) {
        vaciarDatosPorDesconexion();
        return;
      }

      try {
        const res = await api.get('/comercios/admin/todos');
        const lista = Array.isArray(res.data) ? res.data : [];
        setComercios(lista);
        sincronizarCacheOfflineComercios(lista);
      } catch {
        try {
          const resAlt = await api.get('/comercios');
          const listaAlt = Array.isArray(resAlt.data) ? resAlt.data : [];
          setComercios(listaAlt);
          sincronizarCacheOfflineComercios(listaAlt);
        } catch {
          vaciarDatosPorDesconexion();
          return;
        }
      }

      estadoSinConexionRef.current = false;
      setError(null);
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
      cargarComerciosAdmin();
    };

    window.addEventListener('offline', manejarPerdidaRed);
    window.addEventListener('online', manejarReconexionRed);

    cargarComerciosAdmin();
    const intervalo = setInterval(() => {
      cargarComerciosAdmin();
    }, 1000);
    return () => {
      window.removeEventListener('offline', manejarPerdidaRed);
      window.removeEventListener('online', manejarReconexionRed);
      clearInterval(intervalo);
    };
  }, []);

  const cambiarEstadoComercio = async (id, nuevoEstado) => {
    try {
      await api.put(`/comercios/estado/${id}`, { estado: nuevoEstado });
      const actualizada = comercios.map((c) => (c.id === id ? { ...c, estado: nuevoEstado } : c));
      setComercios(actualizada);
      sincronizarCacheOfflineComercios(actualizada);
      mostrarToast(`Comercio actualizado a: ${nuevoEstado}`, 'exito');
      cargarComerciosAdmin();
    } catch {
      mostrarToast("No se pudo actualizar el estado del comercio.", 'error');
    }
  };

  const confirmarEliminacionComercio = async () => {
    if (!confirmacionEliminar) return;
    const { id, nombre } = confirmacionEliminar;
    setConfirmacionEliminar(null);

    try {
      await api.delete(`/comercios/${id}`);
      const restante = comercios.filter((c) => c.id !== id);
      setComercios(restante);
      sincronizarCacheOfflineComercios(restante);
      mostrarToast(`Comercio '${nombre}' eliminado.`, 'exito');
      cargarComerciosAdmin();
    } catch {
      mostrarToast("No se pudo eliminar el comercio.", 'error');
    }
  };

  return (
    <div className={`max-w-5xl mx-auto space-y-5 relative ${temaClaro ? 'text-slate-950' : 'text-slate-100'}`}>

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

      {toastNoti && (
        <div
          className={`text-xs px-4 py-2.5 rounded-xl flex items-center justify-between gap-2 z-50 border ${
            toastNoti.tipo === 'error'
              ? temaClaro
                ? 'bg-rose-100 border-rose-400 text-rose-950'
                : 'bg-rose-500/20 border-rose-400/50 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.3)]'
              : temaClaro
              ? 'bg-emerald-100 border-emerald-400 text-emerald-950'
              : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{toastNoti.tipo === 'error' ? '⚠️' : '🛡️'}</span>
            <span className="font-bold">{toastNoti.mensaje}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastNoti(null)}
            className={`${temaClaro ? 'text-slate-700 hover:text-slate-950' : 'text-white/75 hover:text-white'} cursor-pointer`}
          >
            ✕
          </button>
        </div>
      )}

      <div
        className="relative overflow-hidden rounded-2xl border-2 border-violet-400/65 bg-[#231d52] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-h-[128px]"
        style={{
          boxShadow:
            '0 0 26px rgba(139, 92, 246, 0.35), 0 14px 32px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.14)'
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 360 140"
          preserveAspectRatio="none"
          className="hidden sm:block absolute top-0 right-0 bottom-0 h-full w-[42%]"
        >
          <defs>
            <linearGradient id="goldWaveAdmin" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3cf83" />
              <stop offset="52%" stopColor="#e0a83e" />
              <stop offset="100%" stopColor="#c47e18" />
            </linearGradient>
          </defs>
          <path
            d="M 115 0 C 48 34, 88 76, 36 106 C 12 120, 6 132, 0 140 L 360 140 L 360 0 Z"
            fill="url(#goldWaveAdmin)"
          />
        </svg>

        <div className="relative z-10 max-w-xl px-6 sm:px-8 py-5 space-y-1.5">
          <span
            className="inline-block bg-[#19143d] border border-amber-300/45 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider"
            style={{ color: '#facc15' }}
          >
            GOBERNANZA CENTRAL
          </span>
          <h2
            className="text-2xl sm:text-[28px] font-black tracking-tight leading-tight drop-shadow-xs"
            style={{ color: '#ffffff' }}
          >
            Administración Multi-Tenant de Candelaria
          </h2>
          <p
            className="text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: '#facc15' }}
          >
            Supervisión, validación de solicitudes y control de comercios.
          </p>
        </div>

        <div className="relative z-10 px-6 sm:pr-7 pb-4 sm:pb-0 flex items-center gap-2.5 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 bg-[#261f59] border border-violet-300/40 px-3.5 py-1.5 rounded-full text-[11px] font-extrabold shadow-md"
            style={{ color: '#facc15' }}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span>
            <span style={{ color: '#facc15' }}>Gobernanza Super Admin</span>
          </span>
        </div>
      </div>

      <div
        className="bg-[#f3e5c6] text-[#18181b] p-5 sm:p-6 rounded-2xl border-2 border-amber-300/80 space-y-4"
        style={{ boxShadow: '0 0 22px rgba(251, 191, 36, 0.25), 0 14px 32px rgba(0, 0, 0, 0.6)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/15 pb-3">
          <h3 className="text-sm sm:text-base font-black text-[#18181b] flex items-center gap-2">
            <span className="text-rose-600 text-base">📋</span>
            <span>Solicitudes y Comercios Registrados</span>
          </h3>
          <span className="text-[11px] font-extrabold text-[#18181b] bg-white/85 px-3 py-0.5 rounded-full border border-amber-300 shadow-2xs">
            {comercios.length} registros
          </span>
        </div>

        {loading ? (
          <p className="text-center text-[#3f3f46] py-8 text-xs font-semibold">Cargando registros...</p>
        ) : comercios.length === 0 ? (
          <p className="text-center text-[#3f3f46] py-8 text-xs font-semibold">No hay comercios registrados en el sistema.</p>
        ) : (
          <div className="overflow-x-auto bg-[#fbf4e4] rounded-xl border border-amber-900/15 shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-amber-900/15 bg-[#efe0bf] text-[10px] font-black text-[#27272a] uppercase tracking-wider">
                  <th className="py-3 px-3">TENANT ID</th>
                  <th className="py-3 px-3">NOMBRE COMERCIO</th>
                  <th className="py-3 px-3">CATEGORÍA</th>
                  <th className="py-3 px-3">TELÉFONO</th>
                  <th className="py-3 px-3">ESTADO</th>
                  <th className="py-3 px-3 text-right">ACCIÓN MANUAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-900/10 text-xs font-semibold text-[#18181b]">
                {comercios.map((com) => (
                  <tr key={com.id} className="hover:bg-[#f7ebd2] transition align-middle">
                    <td className="py-3.5 px-3 font-mono text-[11px] text-[#27272a] whitespace-nowrap">
                      rest_{com.id < 10 ? `0${com.id}` : com.id}
                    </td>
                    <td className="py-3.5 px-3 font-black text-[#18181b] text-xs whitespace-nowrap">
                      {com.nombreComercio}
                    </td>
                    <td className="py-3.5 px-3 text-[#27272a] text-xs whitespace-nowrap">
                      {com.categoria || "Comida General"}
                    </td>
                    <td className="py-3.5 px-3 text-[#18181b] font-bold text-xs whitespace-nowrap">
                      {com.telefonoComercio || com.telefono || "S/N"}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className={`inline-block text-[10px] px-3 py-0.5 rounded-full font-black uppercase ${
                        com.estado === 'APROBADO' ? 'bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.55)]' :
                        com.estado === 'SUSPENDIDO' ? 'bg-amber-400 text-slate-950 border border-amber-500' : 'bg-slate-200 text-slate-900 border border-slate-300'
                      }`}>
                        {com.estado || 'PENDIENTE'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {com.estado !== 'APROBADO' && (
                          <button
                            type="button"
                            onClick={() => cambiarEstadoComercio(com.id, 'APROBADO')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded-full text-[10px] transition cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                          >
                            Aprobar ✓
                          </button>
                        )}

                        {com.estado === 'APROBADO' && (
                          <button
                            type="button"
                            onClick={() => cambiarEstadoComercio(com.id, 'SUSPENDIDO')}
                            className="bg-amber-500 hover:bg-amber-600 text-white font-black px-3 py-1 rounded-full text-[10px] transition cursor-pointer shadow-[0_0_12px_rgba(245,158,11,0.55)]"
                          >
                            Suspender
                          </button>
                        )}

                        {com.estado === 'SUSPENDIDO' && (
                          <button
                            type="button"
                            onClick={() => cambiarEstadoComercio(com.id, 'APROBADO')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded-full text-[10px] transition cursor-pointer"
                          >
                            Reactivar 🔄
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setConfirmacionEliminar({ id: com.id, nombre: com.nombreComercio })}
                          className="bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1 rounded-full text-[10px] transition cursor-pointer inline-flex items-center gap-1 shadow-[0_0_12px_rgba(220,38,38,0.45)]"
                        >
                          <span>Eliminar</span>
                          <span>✕</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmacionEliminar && (
        <div
          onClick={() => setConfirmacionEliminar(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`neon-amber-card rounded-2xl max-w-sm w-full p-6 space-y-4 ${temaClaro ? 'bg-white text-slate-950' : 'bg-[#0e1b26] text-slate-100'}`}
          >
            <div className="space-y-1.5">
              <span className={`text-[10px] font-black uppercase tracking-wider ${temaClaro ? 'text-rose-700' : 'text-rose-400'}`}>
                Confirmar Acción
              </span>
              <h3 className={`text-base font-black ${temaClaro ? 'text-slate-950' : 'text-white'}`}>Eliminar Comercio</h3>
              <p className={`text-xs leading-relaxed ${temaClaro ? 'text-slate-700' : 'text-slate-300'}`}>
                ¿Estás seguro de eliminar permanentemente a <strong className={temaClaro ? 'text-slate-950' : 'text-white'}>{confirmacionEliminar.nombre}</strong>?
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmacionEliminar(null)}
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
                onClick={confirmarEliminacionComercio}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-black py-2.5 rounded-xl text-xs transition cursor-pointer"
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

export default PanelSuperAdmin;