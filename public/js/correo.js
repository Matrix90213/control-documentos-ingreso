let modoActual = 'todos';
const ESTADO_CORREO_KEY = 'ingreso_correo_estado';
let datosDestinatarios = { elegibles: [], omitidos: [], total_incompletos: 0 };
let colaEspecifica = [];
let destinatariosFallidos = [];
let enviandoEnCurso = false;
let huboCambiosOmitidos = false;
let guardadosOmitidosEnCurso = 0;

const PLANTILLA_OFICIAL = `Estimado(a) alumno(a):

Por medio del presente se le notifica que su expediente de nuevo ingreso se encuentra en estado INCOMPLETO.
A continuación se detallan los documentos oficiales que tiene pendientes de entregar:

{LISTA_DOCUMENTOS}

Le solicitamos acudir a la brevedad al Departamento de Servicios Escolares para regularizar su expediente.`;

document.addEventListener('DOMContentLoaded', async () => {
  const autenticado = await API.auth.verificar();
  if (!autenticado) {
    window.location.href = '/ventanilla.html';
    return;
  }

  API.auth.iniciarHeartbeat();
  restaurarEstadoCorreo();
  const resultado = await cargarDestinatarios();
  if (resultado === 'unauth') return;
  if (!resultado) {
    actualizarResumenEnvio();
  }
  document.getElementById('app-correo').classList.remove('hidden');
  ajustarAlturaCuerpoCorreo();
});

function guardarEstadoCorreo() {
  try {
    const busqueda = document.getElementById('input-busqueda-especifico')?.value || '';
    sessionStorage.setItem(ESTADO_CORREO_KEY, JSON.stringify({ modo: modoActual, busqueda }));
  } catch (e) {}
}

function restaurarEstadoCorreo() {
  try {
    const raw = sessionStorage.getItem(ESTADO_CORREO_KEY);
    if (!raw) return;
    const est = JSON.parse(raw);
    const input = document.getElementById('input-busqueda-especifico');
    if (input && typeof est.busqueda === 'string') {
      input.value = est.busqueda;
    }
    if (est.modo === 'especifico') {
      cambiarModo('especifico');
    }
  } catch (e) {}
}

async function cargarDestinatarios() {
  try {
    const resp = await API.correo.getDestinatarios();
    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return 'unauth';
    }
    if (!resp.ok) {
      NotificacionesComponent.error(resp.data?.error || 'Error al consultar destinatarios.');
      return false;
    }

    datosDestinatarios = resp.data;

    const mapaElegibles = new Map((datosDestinatarios.elegibles || []).map(e => [e.id, e]));
    colaEspecifica = colaEspecifica
      .map(c => mapaElegibles.get(c.id))
      .filter(Boolean);

    document.getElementById('metrica-total-incompletos').textContent = datosDestinatarios.total_incompletos || 0;
    document.getElementById('metrica-total-elegibles').textContent = datosDestinatarios.elegibles.length || 0;
    document.getElementById('metrica-total-omitidos').textContent = datosDestinatarios.omitidos.length || 0;

    renderizarOmitidos();
    renderizarCola();
    filtrarDestinatariosDisponibles();
    actualizarResumenEnvio();
    return true;
  } catch (err) {
    console.error('Error cargando destinatarios:', err);
    return false;
  }
}

function renderizarOmitidos() {
  const tbody = document.getElementById('cuerpo-tabla-omitidos');
  const btnMetrica = document.getElementById('btn-metrica-omitidos');
  const indicador = document.getElementById('indicador-omitidos');
  const omitidos = datosDestinatarios.omitidos || [];

  if (btnMetrica) {
    if (omitidos.length > 0) {
      btnMetrica.disabled = false;
      btnMetrica.classList.add('cursor-pointer', 'hover:bg-[#F7E3A8]', 'focus:outline-none', 'focus:ring-2', 'focus:ring-[#C88A1E]/40');
      if (indicador) indicador.classList.remove('opacity-0', 'pointer-events-none');
    } else {
      btnMetrica.disabled = true;
      btnMetrica.classList.remove('cursor-pointer', 'hover:bg-[#F7E3A8]', 'focus:outline-none', 'focus:ring-2', 'focus:ring-[#C88A1E]/40');
      if (indicador) indicador.classList.add('opacity-0', 'pointer-events-none');
    }
  }

  if (!tbody) return;

  if (omitidos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="py-4 px-4 text-center text-[#6B6E6A] text-sm lg:text-base">Sin alumnos omitidos.</td></tr>';
    return;
  }

  tbody.innerHTML = omitidos.map((o, index) => `
    <tr>
      <td class="py-2 px-3 w-[140px] min-w-[130px]"><input type="text" data-alumno-id="${o.id}" data-omitido-index="${index}" data-original="" value="" maxlength="10" placeholder="Capturar..." title="Ingrese entre 8 y 10 caracteres alfanuméricos y presione Enter" oninput="limpiarErrorControlOmitido(this)" onkeydown="manejarTecladoControlOmitido(event, this)" onblur="guardarControlOmitido(this)" class="celda-control w-full px-2.5 rounded-xl text-[#1F2421] bg-[#F3F0E8] uppercase text-center font-mono font-bold text-sm shadow-sm"><div class="error-control-inline hidden text-[11px] font-bold text-[#9E2F2F] mt-1 leading-tight text-left"></div></td>
      <td class="py-2.5 px-3 font-bold text-[#1F2421] text-xs 2xl:text-sm">${API.escapeHTML(o.nombre_completo)}</td>
      <td class="py-2.5 px-3 text-[#4A4E4B] text-xs 2xl:text-sm">${API.escapeHTML(o.carrera_nombre)}</td>
      <td class="py-2.5 px-3 text-[#6B3B07] font-semibold text-xs 2xl:text-sm">${API.escapeHTML(o.faltantes.join(', ') || 'Sin faltantes')}</td>
    </tr>
  `).join('');
}

function limpiarErrorControlOmitido(input) {
  API.control.limpiarError(input);
}

function mostrarErrorControlOmitido(input, mensaje) {
  API.control.mostrarError(input, mensaje);
}

async function manejarTecladoControlOmitido(event, input) {
  return API.control.manejarTeclado(event, input, 'data-omitido-index', guardarControlOmitido);
}

async function guardarControlOmitido(input) {
  if (input.dataset.guardando === '1') return false;

  const valorActual = input.value.trim().toUpperCase();
  const valorOriginal = (input.getAttribute('data-original') || '').trim().toUpperCase();

  if (valorActual === valorOriginal) {
    limpiarErrorControlOmitido(input);
    return true;
  }

  if (valorActual !== '' && !API.control.esValido(valorActual)) {
    mostrarErrorControlOmitido(input, 'Debe tener 8 a 10 caracteres alfanuméricos.');
    return false;
  }

  input.dataset.guardando = '1';
  guardadosOmitidosEnCurso++;
  try {
    const alumnoId = input.getAttribute('data-alumno-id');
    const resp = await API.alumnos.actualizarControl(alumnoId, valorActual);
    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return false;
    }

    if (resp.ok) {
      input.setAttribute('data-original', valorActual);
      limpiarErrorControlOmitido(input);
      input.classList.add('celda-guardado');
      setTimeout(() => input.classList.remove('celda-guardado'), 800);
      huboCambiosOmitidos = true;
      return true;
    } else {
      mostrarErrorControlOmitido(input, resp.data?.error || 'Error guardando número de control');
      return false;
    }
  } finally {
    input.dataset.guardando = '0';
    guardadosOmitidosEnCurso--;
  }
}

function abrirModalOmitidos() {
  if (!datosDestinatarios.omitidos || datosDestinatarios.omitidos.length === 0) return;
  huboCambiosOmitidos = false;
  const modal = document.getElementById('modal-omitidos');
  if (modal) modal.classList.remove('hidden');
}

async function cerrarModalOmitidos() {
  const activeEl = document.activeElement;
  if (activeEl && activeEl.tagName === 'INPUT' && activeEl.closest('#cuerpo-tabla-omitidos')) {
    await guardarControlOmitido(activeEl);
  }
  while (guardadosOmitidosEnCurso > 0) {
    await new Promise(resolve => setTimeout(resolve, 30));
  }

  const modal = document.getElementById('modal-omitidos');
  if (modal) modal.classList.add('hidden');

  if (huboCambiosOmitidos) {
    huboCambiosOmitidos = false;
    await cargarDestinatarios();
  }
}

function cambiarModo(modo) {
  if (enviandoEnCurso) return;
  modoActual = modo;
  guardarEstadoCorreo();

  const seccionProgreso = document.getElementById('seccion-progreso');
  if (seccionProgreso) seccionProgreso.classList.add('hidden');

  const barraProgreso = document.getElementById('barra-progreso');
  if (barraProgreso) barraProgreso.style.width = '0%';

  const porcentajeEnvio = document.getElementById('porcentaje-envio');
  if (porcentajeEnvio) porcentajeEnvio.textContent = '0%';

  const etiquetaEstado = document.getElementById('etiqueta-estado-envio');
  if (etiquetaEstado) etiquetaEstado.textContent = 'Enviando correos...';

  destinatariosFallidos = [];
  const avisoReintento = document.getElementById('aviso-reintento-envio');
  if (avisoReintento) avisoReintento.classList.add('hidden');

  ['contador-exitos', 'contador-errores', 'contador-total-proceso'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '0';
  });

  const consolaDespacho = document.getElementById('consola-despacho');
  if (consolaDespacho) consolaDespacho.innerHTML = '';

  const btnTodos = document.getElementById('tab-btn-todos');
  const btnEsp = document.getElementById('tab-btn-especifico');
  const panelEsp = document.getElementById('panel-modo-especifico');

  if (modo === 'todos') {
    btnTodos.className = 'h-11 2xl:h-12 px-5 rounded-xl text-sm 2xl:text-base font-black transition cursor-pointer bg-[#1E4E68] text-[#FAF8F4] shadow-sm whitespace-nowrap';
    btnEsp.className = 'h-11 2xl:h-12 px-5 rounded-xl text-sm 2xl:text-base font-black transition cursor-pointer bg-[#EFECE5] hover:bg-[#E8E3DA] text-[#1F2421] border border-[#CFC9BE] whitespace-nowrap';
    if (panelEsp) panelEsp.classList.add('hidden');
  } else {
    btnEsp.className = 'h-11 2xl:h-12 px-5 rounded-xl text-sm 2xl:text-base font-black transition cursor-pointer bg-[#1E4E68] text-[#FAF8F4] shadow-sm whitespace-nowrap';
    btnTodos.className = 'h-11 2xl:h-12 px-5 rounded-xl text-sm 2xl:text-base font-black transition cursor-pointer bg-[#EFECE5] hover:bg-[#E8E3DA] text-[#1F2421] border border-[#CFC9BE] whitespace-nowrap';
    if (panelEsp) panelEsp.classList.remove('hidden');
  }

  actualizarResumenEnvio();
}

function filtrarDestinatariosDisponibles() {
  guardarEstadoCorreo();
  const query = (document.getElementById('input-busqueda-especifico')?.value || '').trim().toUpperCase();
  const tbody = document.getElementById('cuerpo-disponibles');
  const elegibles = datosDestinatarios.elegibles || [];

  const filtrados = elegibles.filter(e => {
    if (!query) return true;
    return e.nombre_completo.toUpperCase().includes(query) ||
           e.carrera_nombre.toUpperCase().includes(query) ||
           (e.numero_control && e.numero_control.toUpperCase().includes(query));
  });

  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="2" class="py-3 text-center text-[#6B6E6A] text-xs 2xl:text-sm">No se encontraron alumnos disponibles.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(e => {
    const yaEnCola = colaEspecifica.some(c => c.id === e.id);
    return `
      <tr>
        <td class="py-2.5 px-3 min-w-0">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span class="font-mono font-bold text-[#1E4E68] text-xs 2xl:text-sm shrink-0">${API.escapeHTML(e.numero_control)}</span>
            <span class="font-bold text-[#1F2421] text-xs 2xl:text-sm leading-snug">${API.escapeHTML(e.nombre_completo)}</span>
          </div>
          <div class="text-xs font-semibold text-[#4A4E4B] mt-0.5 leading-snug">${API.escapeHTML(e.carrera_nombre)}</div>
        </td>
        <td class="py-2.5 px-3 text-right align-middle w-24">
          <button type="button" onclick="agregarACola(${e.id})" ${yaEnCola ? 'disabled' : ''}
            class="h-8 px-2.5 rounded-lg text-xs font-extrabold transition ${yaEnCola ? 'bg-[#EFECE5] text-[#6B6E6A] cursor-not-allowed border border-[#CFC9BE]' : 'bg-[#1E4E68] hover:bg-[#163B4F] text-[#FAF8F4] cursor-pointer'}">
            ${yaEnCola ? 'Agregado' : 'Agregar'}
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function agregarACola(id) {
  if (colaEspecifica.some(c => c.id === id)) return;
  const alumno = datosDestinatarios.elegibles.find(e => e.id === id);
  if (!alumno) return;
  colaEspecifica.push(alumno);
  renderizarCola();
  filtrarDestinatariosDisponibles();
  actualizarResumenEnvio();
}

function quitarDeCola(id) {
  colaEspecifica = colaEspecifica.filter(c => c.id !== id);
  renderizarCola();
  filtrarDestinatariosDisponibles();
  actualizarResumenEnvio();
}

function limpiarColaEspecifica() {
  colaEspecifica = [];
  renderizarCola();
  filtrarDestinatariosDisponibles();
  actualizarResumenEnvio();
}

function renderizarCola() {
  const tbody = document.getElementById('cuerpo-cola');
  document.getElementById('contador-cola-especifica').textContent = colaEspecifica.length;

  if (colaEspecifica.length === 0) {
    tbody.innerHTML = '<tr><td colspan="2" class="py-3 text-center text-[#6B6E6A] text-xs 2xl:text-sm">Ningún alumno seleccionado.</td></tr>';
    return;
  }

  tbody.innerHTML = colaEspecifica.map(e => `
    <tr>
      <td class="py-2.5 px-3 min-w-0">
        <div class="flex items-baseline gap-2 flex-wrap">
          <span class="font-mono font-bold text-[#1F2421] text-xs 2xl:text-sm shrink-0">${API.escapeHTML(e.numero_control)}</span>
          <span class="font-bold text-[#1F2421] text-xs 2xl:text-sm leading-snug">${API.escapeHTML(e.nombre_completo)}</span>
        </div>
        <div class="text-xs font-mono font-semibold text-[#1E4E68] mt-0.5 break-all">${API.escapeHTML(e.email)}</div>
      </td>
      <td class="py-2.5 px-3 text-right align-middle w-24">
        <button type="button" onclick="quitarDeCola(${e.id})"
          class="h-8 px-2.5 bg-[#FBE8E8] hover:bg-[#F5D0D0] text-[#7A1F1F] rounded-lg text-xs font-bold border border-[#C96B6B] transition cursor-pointer">
          Quitar
        </button>
      </td>
    </tr>
  `).join('');
}

function actualizarResumenEnvio() {
  validarPlantillaEnTiempoReal();
}

function ajustarAlturaCuerpoCorreo() {
  const textarea = document.getElementById('correo-cuerpo');
  if (!textarea) return;
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight}px`;
}

function restaurarPlantillaPredeterminada() {
  const textarea = document.getElementById('correo-cuerpo');
  if (textarea) {
    textarea.value = PLANTILLA_OFICIAL;
    ajustarAlturaCuerpoCorreo();
  }
  const inputAsunto = document.getElementById('correo-asunto');
  if (inputAsunto && !inputAsunto.value.trim()) {
    inputAsunto.value = 'Aviso de Documentación Pendiente - Nuevo Ingreso';
  }
  const aviso = document.getElementById('aviso-validacion-envio');
  if (aviso) aviso.classList.add('hidden');
  validarPlantillaEnTiempoReal();
}

function validarPlantillaEnTiempoReal() {
  const texto = document.getElementById('correo-cuerpo')?.value || '';
  const indicador = document.getElementById('indicador-etiqueta-doc');
  const contieneEtiqueta = texto.includes('{LISTA_DOCUMENTOS}');

  if (indicador) {
    if (contieneEtiqueta) {
      indicador.textContent = 'Etiqueta presente';
      indicador.className = 'text-xs font-bold text-[#164A2B]';
    } else {
      indicador.textContent = 'Falta etiqueta {LISTA_DOCUMENTOS}';
      indicador.className = 'text-xs font-bold text-[#6B3B07]';
    }
  }

  const aviso = document.getElementById('aviso-validacion-envio');
  if (aviso && contieneEtiqueta && !aviso.classList.contains('hidden')) {
    aviso.classList.add('hidden');
  }

  actualizarEstadoBotonEnvio();
}

function actualizarEstadoBotonEnvio() {
  const btnEnvio = document.getElementById('btn-iniciar-envio');
  if (!btnEnvio || enviandoEnCurso) return;

  const destinatarios = modoActual === 'todos' ? (datosDestinatarios.elegibles || []) : colaEspecifica;
  const texto = document.getElementById('correo-cuerpo')?.value || '';
  const tieneDestinatarios = destinatarios.length > 0;
  const tieneEtiqueta = texto.includes('{LISTA_DOCUMENTOS}');

  if (!tieneDestinatarios || !tieneEtiqueta) {
    btnEnvio.disabled = true;
    btnEnvio.classList.remove('bg-[#1E4E68]', 'hover:bg-[#163B4F]', 'active:bg-[#102C3B]', 'text-[#FAF8F4]', 'cursor-pointer');
    btnEnvio.classList.add('bg-[#E8E3DA]', 'text-[#6B6E6A]', 'border', 'border-[#CFC9BE]', 'cursor-not-allowed');
  } else {
    btnEnvio.disabled = false;
    btnEnvio.classList.remove('bg-[#E8E3DA]', 'text-[#6B6E6A]', 'border', 'border-[#CFC9BE]', 'cursor-not-allowed');
    btnEnvio.classList.add('bg-[#1E4E68]', 'hover:bg-[#163B4F]', 'active:bg-[#102C3B]', 'text-[#FAF8F4]', 'cursor-pointer');
  }
}

async function abrirModalSMTP() {
  const modal = document.getElementById('modal-smtp');
  const feedback = document.getElementById('smtp-feedback');
  feedback.className = 'hidden';

  try {
    const resp = await API.correo.getConfig();
    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return;
    }
    if (resp.ok && resp.data) {
      const elHost = document.getElementById('smtp-host');
      if (elHost) elHost.value = resp.data.host || 'smtp.gmail.com';
      const elPort = document.getElementById('smtp-port');
      if (elPort) elPort.value = resp.data.port || 465;
      document.getElementById('smtp-user').value = resp.data.user || '';
      document.getElementById('smtp-pass').value = '';
      document.getElementById('smtp-nombre').value = resp.data.remitente_nombre || 'Servicios Escolares';
    }
  } catch (err) {
    console.error('Error cargando configuración SMTP:', err);
  }

  modal.classList.remove('hidden');
}

function cerrarModalSMTP() {
  document.getElementById('modal-smtp').classList.add('hidden');
}

async function guardarConfiguracionSMTP() {
  const host = document.getElementById('smtp-host')?.value?.trim() || 'smtp.gmail.com';
  const port = parseInt(document.getElementById('smtp-port')?.value || '465', 10);
  const secure = true;
  const user = document.getElementById('smtp-user').value.trim();
  const pass = document.getElementById('smtp-pass').value;
  const remitente_nombre = document.getElementById('smtp-nombre').value.trim();

  const btnGuardar = document.getElementById('btn-guardar-smtp');
  const feedback = document.getElementById('smtp-feedback');
  if (btnGuardar) btnGuardar.disabled = true;
  feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#EFECE5] text-[#1E4E68] border border-[#CFC9BE] block';
  feedback.textContent = 'Guardando configuración...';

  try {
    const resp = await API.correo.guardarConfig({ host, port, secure, user, pass, remitente_nombre });
    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return;
    }
    if (resp.ok) {
      feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#DFF0E5] text-[#164A2B] border border-[#3E7D56] block';
      feedback.textContent = 'Configuración SMTP guardada correctamente.';
      setTimeout(() => cerrarModalSMTP(), 1000);
    } else {
      feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#FBE8E8] text-[#7A1F1F] border border-[#C96B6B] block';
      feedback.textContent = resp.data?.error || 'Error al guardar la configuración.';
    }
  } catch (err) {
    feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#FBE8E8] text-[#7A1F1F] border border-[#C96B6B] block';
    feedback.textContent = 'Error de conexión al guardar.';
  } finally {
    if (btnGuardar) btnGuardar.disabled = false;
  }
}

async function probarConexionSMTP() {
  const host = document.getElementById('smtp-host')?.value?.trim() || 'smtp.gmail.com';
  const port = parseInt(document.getElementById('smtp-port')?.value || '465', 10);
  const secure = true;
  const user = document.getElementById('smtp-user').value.trim();
  const pass = document.getElementById('smtp-pass').value;
  const remitente_nombre = document.getElementById('smtp-nombre').value.trim();

  const btnProbar = document.getElementById('btn-probar-smtp');
  const feedback = document.getElementById('smtp-feedback');

  btnProbar.disabled = true;
  feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#EFECE5] text-[#1E4E68] border border-[#CFC9BE] block';
  feedback.textContent = 'Verificando credenciales con el servidor SMTP...';

  try {
    const resp = await API.correo.probarConexion({ host, port, secure, user, pass, remitente_nombre });
    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return;
    }
    if (resp.ok) {
      feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#DFF0E5] text-[#164A2B] border border-[#3E7D56] block';
      feedback.textContent = 'Conexión SMTP exitosa.';
    } else {
      feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#FBE8E8] text-[#7A1F1F] border border-[#C96B6B] block';
      feedback.textContent = resp.data?.error || 'Fallo de autenticación SMTP.';
    }
  } catch (err) {
    feedback.className = 'p-3 rounded-xl text-xs font-bold bg-[#FBE8E8] text-[#7A1F1F] border border-[#C96B6B] block';
    feedback.textContent = 'Error de red al probar conexión.';
  } finally {
    btnProbar.disabled = false;
  }
}

function solicitarConfirmacionEnvio() {
  if (enviandoEnCurso) return;

  const aviso = document.getElementById('aviso-validacion-envio');
  const destinatarios = modoActual === 'todos' ? (datosDestinatarios.elegibles || []) : colaEspecifica;

  if (destinatarios.length === 0) {
    if (aviso) {
      aviso.textContent = 'No hay destinatarios seleccionados para enviar notificaciones.';
      aviso.classList.remove('hidden');
    }
    actualizarEstadoBotonEnvio();
    return;
  }

  const texto = document.getElementById('correo-cuerpo')?.value || '';
  if (!texto.includes('{LISTA_DOCUMENTOS}')) {
    if (aviso) {
      aviso.textContent = 'El mensaje debe incluir la etiqueta {LISTA_DOCUMENTOS} para detallar los documentos pendientes de cada aspirante.';
      aviso.classList.remove('hidden');
    }
    actualizarEstadoBotonEnvio();
    return;
  }

  const asunto = document.getElementById('correo-asunto')?.value?.trim();
  if (!asunto) {
    if (aviso) {
      aviso.textContent = 'Ingrese el asunto del correo antes de proceder.';
      aviso.classList.remove('hidden');
    }
    return;
  }

  if (aviso) aviso.classList.add('hidden');

  const mensaje = document.getElementById('confirmar-mensaje');
  mensaje.textContent = `Se enviará la notificación por correo institucional a ${destinatarios.length} aspirante(s) con estatus incompleto. ¿Desea proceder?`;

  document.getElementById('modal-confirmar').classList.remove('hidden');
}

function cerrarModalConfirmar() {
  document.getElementById('modal-confirmar').classList.add('hidden');
}

async function ejecutarDespacho(listaPersonalizada = null) {
  cerrarModalConfirmar();
  if (enviandoEnCurso) return;

  const esReintento = Array.isArray(listaPersonalizada) && listaPersonalizada.length > 0;
  const destinatarios = esReintento
    ? listaPersonalizada
    : (modoActual === 'todos' ? datosDestinatarios.elegibles : colaEspecifica);

  if (!destinatarios || destinatarios.length === 0) return;

  enviandoEnCurso = true;
  destinatariosFallidos = [];

  const avisoReintento = document.getElementById('aviso-reintento-envio');
  if (avisoReintento) avisoReintento.classList.add('hidden');

  const btnEnvio = document.getElementById('btn-iniciar-envio');
  btnEnvio.disabled = true;
  btnEnvio.classList.remove('cursor-pointer');
  btnEnvio.classList.add('opacity-50', 'cursor-not-allowed');

  const seccionProgreso = document.getElementById('seccion-progreso');
  seccionProgreso.classList.remove('hidden');

  const barraProgreso = document.getElementById('barra-progreso');
  const porcentajeTxt = document.getElementById('porcentaje-envio');
  const etiquetaEstado = document.getElementById('etiqueta-estado-envio');
  const contadorExitos = document.getElementById('contador-exitos');
  const contadorErrores = document.getElementById('contador-errores');
  const contadorTotal = document.getElementById('contador-total-proceso');
  const consola = document.getElementById('consola-despacho');

  consola.innerHTML = '';
  contadorExitos.textContent = '0';
  contadorErrores.textContent = '0';
  contadorTotal.textContent = destinatarios.length;
  barraProgreso.style.width = '0%';
  porcentajeTxt.textContent = '0%';
  etiquetaEstado.textContent = 'Enviando correos...';

  const asuntoBase = document.getElementById('correo-asunto').value.trim() || 'Aviso de Documentación Pendiente';
  const plantillaBase = document.getElementById('correo-cuerpo').value;

  let exitos = 0;
  let errores = 0;
  const total = destinatarios.length;

  for (let i = 0; i < total; i++) {
    const alumno = destinatarios[i];

    const listaFaltantesTexto = alumno.faltantes && alumno.faltantes.length > 0
      ? alumno.faltantes.map((f, idx) => `${idx + 1}. ${f}`).join('\n')
      : 'Ninguno registrado';

    const cuerpoPersonalizado = plantillaBase.split('{LISTA_DOCUMENTOS}').join(listaFaltantesTexto);

    try {
      const resp = await API.correo.enviarUno({
        para: alumno.email,
        asunto: asuntoBase,
        texto: cuerpoPersonalizado
      });

      if (resp.status === 401) {
        enviandoEnCurso = false;
        API.setToken(null);
        window.location.href = '/ventanilla.html';
        return;
      }

      if (resp.ok) {
        exitos++;
        contadorExitos.textContent = exitos;
        const fila = document.createElement('div');
        fila.className = 'bg-[#DFF0E5] border border-[#3E7D56]/60 text-[#164A2B] rounded-lg px-3 py-1.5 flex items-center justify-between gap-2';
        fila.innerHTML = `<span class="truncate font-semibold">${API.escapeHTML(alumno.numero_control)} - ${API.escapeHTML(alumno.nombre_completo)}</span><span class="font-extrabold text-[#164A2B] shrink-0">Enviado</span>`;
        consola.appendChild(fila);
      } else {
        destinatariosFallidos.push(alumno);
        errores++;
        contadorErrores.textContent = errores;
        const motivo = resp.data?.error || 'Fallo de entrega';
        const fila = document.createElement('div');
        fila.className = 'bg-[#FBE8E8] border border-[#C96B6B] text-[#7A1F1F] rounded-lg px-3 py-1.5 flex items-center justify-between gap-2';
        fila.innerHTML = `<span class="min-w-0 font-semibold">${API.escapeHTML(alumno.numero_control)} - ${API.escapeHTML(alumno.nombre_completo)} <span class="font-normal text-[#7A1F1F]">- ${API.escapeHTML(motivo)}</span></span><span class="font-extrabold text-[#7A1F1F] shrink-0">No enviado</span>`;
        consola.appendChild(fila);
      }
    } catch (err) {
      destinatariosFallidos.push(alumno);
      errores++;
      contadorErrores.textContent = errores;
      const fila = document.createElement('div');
      fila.className = 'bg-[#FBE8E8] border border-[#C96B6B] text-[#7A1F1F] rounded-lg px-3 py-1.5 flex items-center justify-between gap-2';
      fila.innerHTML = `<span class="min-w-0 font-semibold">${API.escapeHTML(alumno.numero_control)} - ${API.escapeHTML(alumno.nombre_completo)} <span class="font-normal text-[#7A1F1F]">- Error de red</span></span><span class="font-extrabold text-[#7A1F1F] shrink-0">No enviado</span>`;
      consola.appendChild(fila);
    }

    consola.scrollTop = consola.scrollHeight;

    const porcentaje = Math.round(((i + 1) / total) * 100);
    barraProgreso.style.width = `${porcentaje}%`;
    porcentajeTxt.textContent = `${porcentaje}%`;

    // Pausa técnica de 250ms entre envíos para cumplir con políticas SMTP
    if (i < total - 1) {
      await new Promise(res => setTimeout(res, 250));
    }
  }

  etiquetaEstado.textContent = 'Envío completado.';
  if (destinatariosFallidos.length > 0 && avisoReintento) {
    avisoReintento.classList.remove('hidden');
    const btnReintentar = document.getElementById('btn-reintentar-fallidos');
    if (btnReintentar) {
      btnReintentar.textContent = `Reintentar ${destinatariosFallidos.length} no enviado(s)`;
    }
  }

  btnEnvio.disabled = false;
  btnEnvio.classList.remove('opacity-50', 'cursor-not-allowed');
  enviandoEnCurso = false;
  actualizarEstadoBotonEnvio();
}

function reintentarEnviosFallidos() {
  if (!enviandoEnCurso && destinatariosFallidos.length > 0) {
    ejecutarDespacho([...destinatariosFallidos]);
  }
}
