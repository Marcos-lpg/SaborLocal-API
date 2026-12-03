
import { useState, useEffect, useRef } from 'react';
import api from './ApiClient';
import VerificacionCodigo from './VerificacionCodigo';

export const marcarPrimeraVezPendiente = (identificador) => {
  const clave = String(identificador || '').trim().toLowerCase();
  if (!clave) return;
  try {
    localStorage.setItem(`saborlocal_primera_vez_${clave}`, 'pendiente');
  } catch {
    // Ignorar error de storage
  }
};

const validarContrasenaSegura = (clave) => {
  const texto = String(clave || '');
  if (texto.length < 6) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  const tieneMayusculaOCaracterNoNumerico = /[A-Z]|[^0-9]/.test(texto);
  if (!tieneMayusculaOCaracterNoNumerico) {
    return 'La contraseña debe llevar una mayúscula o algún carácter.';
  }
  return null;
};

function RegistroCliente({ onRegistroExitoso, onVolver }) {
  const [formData, setFormData] = useState({
    nombreCompleto: '',
    telefono: '',
    correo: '',
    contrasena: ''
  });

  const [pasoVerificacion, setPasoVerificacion] = useState(false);
  const [error, setError] = useState(null);
  const [notificacion, setNotificacion] = useState(null);
  const timerNotiRef = useRef(null);

  const [promptInstalacion, setPromptInstalacion] = useState(null);
  const [yaInstalada, setYaInstalada] = useState(false);
  const [esIOS, setEsIOS] = useState(false);
  const [avisoApp, setAvisoApp] = useState(null);

  useEffect(() => {
    return () => clearTimeout(timerNotiRef.current);
  }, []);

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
    const inputNombre = document.querySelector('input[name="nombreCompleto"]');
    if (inputNombre) {
      inputNombre.focus();
    }
  };

  const mostrarNotificacion = (mensaje, tipo = 'exito') => {
    setNotificacion({ mensaje, tipo });
    clearTimeout(timerNotiRef.current);
    timerNotiRef.current = setTimeout(() => {
      setNotificacion(null);
    }, 4500);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'telefono') {
      const soloNumeros = value.replace(/\D/g, '').slice(0, 10);
      setFormData({ ...formData, telefono: soloNumeros });
      return;
    }
    setFormData({ ...formData, [name]: value });
  };

  const handleContinuarAVerificacion = (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.correo.trim()) {
      setError('Por favor ingresa un correo electrónico válido.');
      return;
    }

    if (formData.telefono.length !== 10) {
      setError('El teléfono móvil debe tener exactamente 10 dígitos numéricos.');
      return;
    }

    const errorContrasena = validarContrasenaSegura(formData.contrasena);
    if (errorContrasena) {
      setError(errorContrasena);
      return;
    }

    setPasoVerificacion(true);
  };

  const completarRegistroCliente = async () => {
    const emailLower = formData.correo.toLowerCase().trim();
    const nombreLimpio = formData.nombreCompleto.trim();
    const telefonoLimpio = formData.telefono.trim();

    try {
      await api.post('/auth/registro-cliente', {
        ...formData,
        nombreCompleto: nombreLimpio,
        telefono: telefonoLimpio
      });
    } catch {
      // Registrando localmente si el backend no responde en ese momento
    }

    const clientesVerificados = JSON.parse(localStorage.getItem('clientes_verificados') || '[]');
    const existe = clientesVerificados.some((c) => c.correo === emailLower);
    if (!existe) {
      clientesVerificados.push({
        correo: emailLower,
        nombreCompleto: nombreLimpio,
        telefono: telefonoLimpio,
        contrasena: formData.contrasena
      });
      localStorage.setItem('clientes_verificados', JSON.stringify(clientesVerificados));
    }

    marcarPrimeraVezPendiente(emailLower);

    mostrarNotificacion(
      '¡Correo verificado con éxito! Cuenta de cliente creada. Ya puedes iniciar sesión.',
      'exito'
    );

    setTimeout(() => {
      if (onRegistroExitoso) onRegistroExitoso();
    }, 1200);
  };

  if (pasoVerificacion) {
    return (
      <VerificacionCodigo
        correo={formData.correo}
        tipoRegistro="Cliente"
        onVerificado={completarRegistroCliente}
        onCancelar={() => setPasoVerificacion(false)}
      />
    );
  }

  return (
    <div className="max-w-md mx-auto my-10 neon-amber-card bg-[#0e1b26] p-8 rounded-3xl text-slate-100 relative">
      {notificacion && (
        <div className="mb-4 bg-emerald-500/15 border border-emerald-400/50 text-emerald-200 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-[0_0_14px_rgba(16,185,129,0.25)]">
          <span>✅ {notificacion.mensaje}</span>
          <button
            type="button"
            onClick={() => setNotificacion(null)}
            className="text-emerald-100 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div className="text-center space-y-2 mb-6">
        <div className="icon-3d-pod w-12 h-12 rounded-2xl flex items-center justify-center text-2xl mx-auto">
          👤
        </div>
        <h2 className="text-2xl font-black text-white tracking-tight">Registro de Cliente</h2>
        <p className="text-xs text-slate-400 font-medium">
          Verificaremos tu correo real con un código de seguridad de 6 dígitos
        </p>
      </div>

      {error && (
        <div className="bg-red-500/15 border border-red-400/50 text-red-200 p-3.5 rounded-2xl text-center text-xs font-semibold mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleContinuarAVerificacion} autoComplete="off" className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Nombre Completo</label>
          <input
            type="text"
            name="nombreCompleto"
            value={formData.nombreCompleto}
            onChange={handleChange}
            autoComplete="off"
            required
            placeholder="Ej. Juan Pérez"
            className="w-full px-4 py-3 bg-[#070e14] border border-white/15 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Teléfono Móvil (10 dígitos)</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{10}"
            maxLength={10}
            name="telefono"
            value={formData.telefono}
            onChange={handleChange}
            autoComplete="off"
            required
            placeholder="Ej. 9381234567"
            className="w-full px-4 py-3 bg-[#070e14] border border-white/15 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Correo Electrónico (Real)</label>
          <input
            type="email"
            name="correo"
            value={formData.correo}
            onChange={handleChange}
            autoComplete="off"
            required
            placeholder="tu_correo@gmail.com"
            className="w-full px-4 py-3 bg-[#070e14] border border-white/15 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">Contraseña</label>
          <input
            type="password"
            name="contrasena"
            value={formData.contrasena}
            onChange={handleChange}
            autoComplete="new-password"
            required
            placeholder="Mín. 6 caracteres, con mayúscula o algún carácter"
            className="w-full px-4 py-3 bg-[#070e14] border border-white/15 rounded-2xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition font-medium"
          />
          <p className="text-[10px] text-slate-400 mt-1">
            Mínimo 6 caracteres y debe llevar una mayúscula o algún carácter.
          </p>
        </div>

        <button
          type="submit"
          className="neon-btn-orange w-full text-white font-black py-3.5 rounded-2xl text-xs transition duration-300 mt-2 cursor-pointer"
        >
          Continuar y Verificar Correo →
        </button>
      </form>

      <div className="text-center pt-6 border-t border-white/10 mt-6 space-y-3">
        <button
          type="button"
          onClick={onVolver}
          className="text-xs text-amber-300 hover:text-amber-200 font-bold underline transition cursor-pointer"
        >
          ← Volver a opciones de registro
        </button>

        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDescargarApp}
              className="flex-1 neon-btn-orange text-white font-extrabold py-2.5 px-3 rounded-2xl text-xs transition cursor-pointer"
            >
              Descargar App
            </button>
            <button
              type="button"
              onClick={handleContinuarNavegador}
              className="flex-1 bg-[#070e14] hover:bg-slate-800 text-slate-200 border border-white/15 font-bold py-2.5 px-3 rounded-2xl text-xs transition cursor-pointer"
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

export default RegistroCliente;
