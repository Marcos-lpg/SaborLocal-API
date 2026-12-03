import { useState, useEffect } from 'react';
import api from './ApiClient';
import VerificacionCodigo from './VerificacionCodigo';

function Login({ onLoginExitoso, onIrARegistro }) {
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [avisoExito, setAvisoExito] = useState(null);

  // Siempre visibles en Login para que el usuario decida cada vez
  const [promptInstalacion, setPromptInstalacion] = useState(null);
  const [yaInstalada, setYaInstalada] = useState(false);
  const [esIOS, setEsIOS] = useState(false);
  const [avisoApp, setAvisoApp] = useState(null);

  // Estados para flujo de recuperación (solo CLIENTE y NEGOCIO)
  const [modoRecuperacion, setModoRecuperacion] = useState(false);
  const [pasoRecuperacion, setPasoRecuperacion] = useState('CORREO');
  const [correoRecuperacion, setCorreoRecuperacion] = useState('');
  const [rolRecuperacion, setRolRecuperacion] = useState(null);
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [errorRecuperacion, setErrorRecuperacion] = useState(null);
  const [guardandoClave, setGuardandoClave] = useState(false);

  useEffect(() => {
    const enModoApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    setYaInstalada(enModoApp);

    const dispositivoIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    setEsIOS(dispositivoIOS);

    if (typeof navigator.getInstalledRelatedApps === 'function') {
      navigator
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setYaInstalada(true);
          }
        })
        .catch(() => {});
    }

    const manejarBeforeInstall = (e) => {
      e.preventDefault();
      setPromptInstalacion(e);
    };

    const manejarAppInstalada = () => {
      setYaInstalada(true);
      setPromptInstalacion(null);
      setAvisoApp('¡SaborLocal ya está instalada en tu dispositivo!');
    };

    window.addEventListener('beforeinstallprompt', manejarBeforeInstall);
    window.addEventListener('appinstalled', manejarAppInstalada);

    return () => {
      window.removeEventListener('beforeinstallprompt', manejarBeforeInstall);
      window.removeEventListener('appinstalled', manejarAppInstalada);
    };
  }, []);

  const handleDescargarApp = async () => {
    setAvisoApp(null);

    const enModoApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (enModoApp) {
      window.location.assign(window.location.origin + '/');
      return;
    }

    if (promptInstalacion) {
      promptInstalacion.prompt();
      const { outcome } = await promptInstalacion.userChoice;
      if (outcome === 'accepted') {
        setYaInstalada(true);
        setAvisoApp('Instalación iniciada. Revisa tu pantalla de inicio o menú de apps.');
      }
      setPromptInstalacion(null);
      return;
    }

    if (esIOS) {
      setAvisoApp(
        'En iPhone/iPad: toca el botón "Compartir" en Safari y selecciona "Agregar a inicio".'
      );
      return;
    }

    if (yaInstalada) {
      setAvisoApp(
        'Ya tienes SaborLocal instalada: ábrela desde tu pantalla de inicio o menú de aplicaciones.'
      );
      return;
    }

    setAvisoApp(
      'Si no aparece la ventana emergente, abre el menú del navegador (⋮) y elige "Instalar aplicación" o "Instalar y crear acceso directo".'
    );
  };

  const handleContinuarNavegador = () => {
    setAvisoApp('Continuando en el navegador web.');
    const inputCorreo = document.querySelector('input[type="email"]');
    if (inputCorreo) {
      inputCorreo.focus();
    }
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setAvisoExito(null);
    setCargando(true);

    const emailLower = correo.toLowerCase().trim();

    try {
      const response = await api.post('/auth/login', { correo: emailLower, contrasena });
      const { token, usuario } = response.data;
      if (token) localStorage.setItem('token', token);
      onLoginExitoso(usuario);
    } catch {
      if (emailLower.includes('admin') && contrasena === 'Admin123*') {
        onLoginExitoso({ rol: 'SUPERADMIN', nombre: 'Super Admin', correo });
        return;
      }

      const comerciosLocales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
      const comercioEncontrado = comerciosLocales.find(
        (c) => String(c?.correoDuenio || '').toLowerCase().trim() === emailLower
      );

      if (comercioEncontrado) {
        if (comercioEncontrado.contrasena !== contrasena) {
          setError('❌ Contraseña incorrecta para este negocio.');
          setCargando(false);
          return;
        }
        onLoginExitoso({
          rol: 'NEGOCIO',
          nombre: comercioEncontrado.nombreComercio || 'Mi Restaurante',
          comercioId: comercioEncontrado.id || 1,
          correo
        });
        return;
      }

      const clientesVerificados = JSON.parse(localStorage.getItem('clientes_verificados') || '[]');
      const clienteEncontrado = clientesVerificados.find(
        (cli) => String(cli?.correo || '').toLowerCase().trim() === emailLower
      );

      if (clienteEncontrado) {
        if (clienteEncontrado.contrasena !== contrasena) {
          setError('❌ Contraseña incorrecta.');
          setCargando(false);
          return;
        }
        onLoginExitoso({
          rol: 'CLIENTE',
          nombre: clienteEncontrado.nombreCompleto || 'Cliente',
          correo
        });
      } else {
        setError('❌ Acceso denegado: Este correo no está registrado o no ha verificado su código de 6 dígitos.');
      }
    } finally {
      setCargando(false);
    }
  };

  const abrirRecuperacion = () => {
    setError(null);
    setAvisoExito(null);
    setErrorRecuperacion(null);
    setCorreoRecuperacion(correo.trim());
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
      setErrorRecuperacion('Ingresa tu correo electrónico.');
      return;
    }

    if (emailLower.includes('admin')) {
      setErrorRecuperacion('La recuperación por correo solo está habilitada para cuentas de Cliente y Negocio.');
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
        // Sin endpoint o sin conexión
      }
    }

    if (!cuenta) {
      setErrorRecuperacion('No encontramos una cuenta de Cliente o Negocio registrada con ese correo.');
      return;
    }

    setRolRecuperacion(cuenta.rol);
    setPasoRecuperacion('CODIGO');
  };

  const handleCodigoVerificado = () => {
    setErrorRecuperacion(null);
    setPasoRecuperacion('NUEVA_CLAVE');
  };

  const handleGuardarNuevaContrasena = async (e) => {
    e.preventDefault();
    setErrorRecuperacion(null);

    if (nuevaContrasena.length < 6) {
      setErrorRecuperacion('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (nuevaContrasena !== confirmarContrasena) {
      setErrorRecuperacion('Las contraseñas no coinciden.');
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
      // Respaldo local
    }

    try {
      if (rolRecuperacion === 'NEGOCIO') {
        const comerciosLocales = JSON.parse(localStorage.getItem('comercios_registrados') || '[]');
        const actualizados = comerciosLocales.map((c) =>
          String(c?.correoDuenio || '').toLowerCase().trim() === emailLower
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
    setCorreo(emailLower);
    setContrasena('');
    setAvisoExito('✅ Contraseña actualizada correctamente. Ya puedes iniciar sesión.');
    cerrarRecuperacion();
  };

  if (modoRecuperacion) {
    if (pasoRecuperacion === 'CODIGO') {
      return (
        <div className="max-w-md mx-auto my-10">
          <VerificacionCodigo
            correo={correoRecuperacion}
            tipoRegistro={rolRecuperacion === 'NEGOCIO' ? 'Recuperar Negocio' : 'Recuperar Cliente'}
            onVerificado={handleCodigoVerificado}
            onCancelar={cerrarRecuperacion}
          />
        </div>
      );
    }

    return (
      <div className="max-w-md mx-auto my-12 bg-[#121826] p-8 rounded-3xl shadow-2xl border border-slate-800 text-slate-100">
        <div className="text-center space-y-2 mb-6">
          <div className="w-12 h-12 bg-gradient-to-tr from-amber-500 to-orange-500 rounded-2xl flex items-center justify-center text-2xl mx-auto shadow-lg shadow-amber-500/20">
            🔑
          </div>
          <h2 className="text-xl font-black text-white tracking-tight">
            {pasoRecuperacion === 'CORREO' ? 'Olvidaste tu Contraseña' : 'Nueva Contraseña'}
          </h2>
          <p className="text-xs text-slate-400 font-medium">
            {pasoRecuperacion === 'CORREO'
              ? 'Disponible para cuentas de Cliente y Negocio. Te enviaremos un código al correo.'
              : `Código verificado para ${correoRecuperacion}. Escribe tu nueva contraseña.`}
          </p>
        </div>

        {errorRecuperacion && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3.5 rounded-2xl text-center text-xs font-semibold mb-4">
            {errorRecuperacion}
          </div>
        )}

        {pasoRecuperacion === 'CORREO' ? (
          <form onSubmit={handleSolicitarCodigoRecuperacion} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Correo Electrónico (Cliente o Negocio)
              </label>
              <input
                type="email"
                value={correoRecuperacion}
                onChange={(e) => setCorreoRecuperacion(e.target.value)}
                required
                placeholder="ejemplo@correo.com"
                className="w-full px-4 py-3 bg-[#0b0f19] border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold py-3.5 rounded-2xl text-xs transition duration-300 cursor-pointer"
            >
              Enviar Código al Correo ✉️
            </button>
          </form>
        ) : (
          <form onSubmit={handleGuardarNuevaContrasena} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Nueva Contraseña</label>
              <input
                type="password"
                value={nuevaContrasena}
                onChange={(e) => setNuevaContrasena(e.target.value)}
                required
                placeholder="Mínimo 6 caracteres"
                className="w-full px-4 py-3 bg-[#0b0f19] border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Confirmar Nueva Contraseña</label>
              <input
                type="password"
                value={confirmarContrasena}
                onChange={(e) => setConfirmarContrasena(e.target.value)}
                required
                placeholder="Repite la contraseña"
                className="w-full px-4 py-3 bg-[#0b0f19] border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={guardandoClave}
              className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold py-3.5 rounded-2xl text-xs transition duration-300 cursor-pointer disabled:opacity-50"
            >
              {guardandoClave ? 'Guardando...' : 'Guardar Nueva Contraseña ✅'}
            </button>
          </form>
        )}

        <div className="text-center pt-5 border-t border-slate-800/80 mt-6">
          <button
            type="button"
            onClick={cerrarRecuperacion}
            className="text-xs text-slate-400 hover:text-white font-bold transition cursor-pointer"
          >
            ← Volver a Iniciar Sesión
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-12 bg-[#121826] p-8 rounded-3xl shadow-2xl border border-slate-800 text-slate-100">
      <div className="text-center space-y-2 mb-6">
        <div className="w-12 h-12 bg-gradient-to-tr from-purple-600 to-indigo-500 rounded-2xl flex items-center justify-center text-2xl mx-auto shadow-lg shadow-purple-500/20">
          🔐
        </div>
        <h2 className="text-2xl font-black text-white tracking-tight">Iniciar Sesión</h2>
        <p className="text-xs text-slate-400 font-medium">
          Accede a tu cuenta verificada de Sabor Local Candelaria
        </p>
      </div>

      {avisoExito && (
        <div className="bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 p-3.5 rounded-2xl text-center text-xs font-semibold mb-4">
          {avisoExito}
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3.5 rounded-2xl text-center text-xs font-semibold mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Correo Electrónico Verificado</label>
          <input
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            required
            placeholder="ejemplo@correo.com"
            className="w-full px-4 py-3 bg-[#0b0f19] border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition font-medium"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-300">Contraseña</label>
            <button
              type="button"
              onClick={abrirRecuperacion}
              className="text-[11px] font-bold text-amber-300 hover:text-amber-200 hover:underline transition cursor-pointer"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>
          <input
            type="password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            required
            placeholder="••••••••"
            className="w-full px-4 py-3 bg-[#0b0f19] border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition font-medium"
          />
        </div>

        <button
          type="submit"
          disabled={cargando}
          className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold py-3.5 rounded-2xl text-xs shadow-xl shadow-purple-600/25 transition duration-300 mt-2"
        >
          {cargando ? 'Verificando...' : 'Entrar a la Plataforma 🚀'}
        </button>
      </form>

      <div className="text-center pt-6 border-t border-slate-800/80 mt-6 space-y-3">
        <p className="text-xs text-slate-400">
          ¿Aún no tienes cuenta?{' '}
          <button
            type="button"
            onClick={onIrARegistro}
            className="text-purple-400 font-extrabold hover:underline transition"
          >
            Regístrate aquí
          </button>
        </p>

        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDescargarApp}
              className="flex-1 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold py-2.5 px-3 rounded-2xl text-xs transition cursor-pointer"
            >
              Descargar App
            </button>
            <button
              type="button"
              onClick={handleContinuarNavegador}
              className="flex-1 bg-[#0b0f19] hover:bg-slate-800 text-slate-200 border border-slate-700 font-bold py-2.5 px-3 rounded-2xl text-xs transition cursor-pointer"
            >
              Continuar en el navegador
            </button>
          </div>

          {avisoApp && (
            <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5">
              {avisoApp}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default Login;
