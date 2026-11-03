let consultaReportesSeq = 0;
const FILTROS_REPORTES_KEY = 'ingreso_reportes_filtros';

function guardarFiltrosReportes(filtros) {
  try {
    sessionStorage.setItem(FILTROS_REPORTES_KEY, JSON.stringify(filtros));
  } catch (e) {}
}

function restaurarFiltrosReportes() {
  try {
    const raw = sessionStorage.getItem(FILTROS_REPORTES_KEY);
    if (!raw) return;
    const f = JSON.parse(raw);
    if (typeof f.carrera === 'string') document.getElementById('filtro-carrera').value = f.carrera;
    if (typeof f.faltante === 'string') document.getElementById('filtro-faltante').value = f.faltante;
    if (typeof f.estado === 'string') document.getElementById('filtro-estado').value = f.estado;
  } catch (e) {}
}

async function inicializarReportes() {
  const autenticado = await API.auth.verificar();
  if (!autenticado) {
    window.location.href = '/ventanilla.html';
    return;
  }

  API.auth.iniciarHeartbeat();
  await cargarCatalogos();
  restaurarFiltrosReportes();
  asignarEventos();
  await consultarReportes();
  document.getElementById('app-reportes').classList.remove('hidden');
}

async function cargarCatalogos() {
  try {
    const [respCarreras, respDocs] = await Promise.all([
      API.catalogo.getCarreras(),
      API.catalogo.getDocumentos()
    ]);

    if (respCarreras.ok && respCarreras.data && respCarreras.data.carreras) {
      const selectCarrera = document.getElementById('filtro-carrera');
      selectCarrera.innerHTML = '<option value="">Todas las carreras</option>';
      respCarreras.data.carreras.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.nombre;
        selectCarrera.appendChild(opt);
      });
    }

    if (respDocs.ok && respDocs.data && respDocs.data.documentos) {
      const selectFaltante = document.getElementById('filtro-faltante');
      selectFaltante.innerHTML = '<option value="">Todos</option>';
      respDocs.data.documentos.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.nombre;
        selectFaltante.appendChild(opt);
      });
    }
  } catch (err) {
    console.error('Error al cargar catálogos:', err);
  }
}

function asignarEventos() {
  document.getElementById('filtro-carrera').addEventListener('change', consultarReportes);
  document.getElementById('filtro-faltante').addEventListener('change', consultarReportes);
  document.getElementById('filtro-estado').addEventListener('change', consultarReportes);
}

async function consultarReportes() {
  const seq = ++consultaReportesSeq;
  const carrera = document.getElementById('filtro-carrera').value;
  const faltante = document.getElementById('filtro-faltante').value;
  const estado = document.getElementById('filtro-estado').value;
  guardarFiltrosReportes({ carrera, faltante, estado });

  const tbody = document.getElementById('tabla-reporte-cuerpo');
  tbody.innerHTML = `
    <tr>
      <td colspan="5" class="px-6 py-12 text-center text-[#6B6E6A] text-sm sm:text-base font-medium">
        Cargando expedientes...
      </td>
    </tr>
  `;

  try {
    const resp = await API.reportes.getReportes({ carrera, faltante, estado });
    if (seq !== consultaReportesSeq) return;

    if (resp.status === 401) {
      API.setToken(null);
      window.location.href = '/ventanilla.html';
      return;
    }

    if (!resp.ok) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="px-6 py-12 text-center text-[#9E2F2F] text-sm sm:text-base font-medium">
            ${API.escapeHTML(resp.data?.error || 'Error al consultar expedientes.')}
          </td>
        </tr>
      `;
      return;
    }

    const alumnos = resp.data.alumnos || [];
    renderizarTabla(alumnos);
  } catch (err) {
    if (seq !== consultaReportesSeq) return;
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6 py-12 text-center text-[#9E2F2F] text-sm sm:text-base font-medium">
          Error de conexión al obtener reportes.
        </td>
      </tr>
    `;
  }
}

function renderizarTabla(alumnos) {
  const tbody = document.getElementById('tabla-reporte-cuerpo');
  const totalEl = document.getElementById('total-registros');
  totalEl.textContent = alumnos.length;

  if (alumnos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6 py-12 text-center text-[#6B6E6A] text-sm sm:text-base font-medium">
          No se encontraron expedientes con los criterios seleccionados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = alumnos.map((alumno) => {
    const numControl = alumno.numero_control ? API.escapeHTML(alumno.numero_control) : '—';
    const nombreCompleto = API.escapeHTML([alumno.nombres, alumno.apellido_paterno, alumno.apellido_materno].filter(Boolean).join(' '));
    const carrera = API.escapeHTML(alumno.carrera_nombre || '—');
    const observaciones = alumno.observaciones ? API.escapeHTML(alumno.observaciones) : '—';

    let docsFaltantesHtml;
    if (alumno.estado === 'Completo' || !alumno.faltantes_texto || !alumno.faltantes_texto.trim()) {
      docsFaltantesHtml = `<span class="inline-block px-2.5 py-0.5 text-xs sm:text-sm font-black bg-[#DFF0E5] text-[#164A2B] border border-[#3E7D56]/60">Ninguno</span>`;
    } else {
      const items = (alumno.faltantes_texto.includes(';;') ? alumno.faltantes_texto.split(';;') : alumno.faltantes_texto.split(',')).map(s => s.trim()).filter(Boolean);
      docsFaltantesHtml = items.map(doc =>
        `<span class="inline-block bg-[#FCEFC7] text-[#6B3B07] border border-[#C88A1E]/70 text-xs px-2 py-0.5 mr-1 mb-1 font-bold whitespace-normal">${API.escapeHTML(doc)}</span>`
      ).join('');
    }

    return `
      <tr class="bg-[#F3F0E8] hover:bg-[#E8E3DA] transition border-b border-[#CFC9BE]">
        <td class="px-2.5 py-2.5 text-xs sm:text-sm font-mono font-bold text-[#1F2421] whitespace-nowrap border border-[#CFC9BE]">${numControl}</td>
        <td class="px-2.5 py-2.5 text-xs sm:text-sm font-bold text-[#1F2421] whitespace-normal break-words leading-snug border border-[#CFC9BE]">${nombreCompleto}</td>
        <td class="px-2.5 py-2.5 text-xs sm:text-sm font-medium text-[#4A4E4B] whitespace-normal break-words leading-snug border border-[#CFC9BE]">${carrera}</td>
        <td class="px-2.5 py-2.5 text-xs whitespace-normal break-words leading-snug border border-[#CFC9BE]">${docsFaltantesHtml}</td>
        <td class="px-2.5 py-2.5 text-xs sm:text-sm text-[#4A4E4B] whitespace-normal break-words leading-relaxed border border-[#CFC9BE]">${observaciones}</td>
      </tr>
    `;
  }).join('');
}

function limpiarFiltros() {
  document.getElementById('filtro-carrera').value = '';
  document.getElementById('filtro-faltante').value = '';
  document.getElementById('filtro-estado').value = 'Todos';
  try { sessionStorage.removeItem(FILTROS_REPORTES_KEY); } catch (e) {}
  consultarReportes();
}

function abrirModalNombrePDF() {
  const modal = document.getElementById('modal-nombre-pdf');
  const input = document.getElementById('input-nombre-pdf');
  const ahora = new Date();
  const fechaStr = ahora.toISOString().slice(0, 10);
  const nombreSugerido = `Reporte_Expedientes_${fechaStr}`;

  input.value = nombreSugerido;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => {
    input.focus();
    input.select();
  }, 100);
}

function cerrarModalNombrePDF() {
  const modal = document.getElementById('modal-nombre-pdf');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function confirmarExportarPDF() {
  const input = document.getElementById('input-nombre-pdf');
  const ahora = new Date();
  const fechaStr = ahora.toISOString().slice(0, 10);
  const nombreSugerido = `Reporte_Expedientes_${fechaStr}`;
  const nombreLimpio = input.value.trim() || nombreSugerido;

  cerrarModalNombrePDF();

  const tituloOriginal = document.title;
  document.title = nombreLimpio;

  const infoFiltros = document.getElementById('info-filtros-impresion');
  if (infoFiltros) {
    const total = document.getElementById('total-registros').textContent;
    const ahoraStr = ahora.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    infoFiltros.textContent = `Total: ${total} — Generado: ${ahoraStr}`;
  }

  let timerTitulo = null;
  const restaurarTitulo = () => {
    clearTimeout(timerTitulo);
    document.title = tituloOriginal;
    window.removeEventListener('afterprint', restaurarTitulo);
  };
  window.addEventListener('afterprint', restaurarTitulo);
  timerTitulo = setTimeout(restaurarTitulo, 15000);

  setTimeout(() => {
    window.print();
  }, 200);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('modal-nombre-pdf');
    if (modal && !modal.classList.contains('hidden')) {
      cerrarModalNombrePDF();
    }
  }
});

window.addEventListener('DOMContentLoaded', inicializarReportes);
