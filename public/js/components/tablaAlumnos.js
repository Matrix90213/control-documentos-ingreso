const TablaAlumnosComponent = {
  callbacks: {},
  registros: [],
  paginaActual: 1,
  filasPorPagina: 35,
  contenedorIdActual: 'tabla-cuerpo',
  PAGINA_STORAGE_KEY: 'ingreso_ventanilla_pagina',

  renderizar(alumnos, contenedorId, callbacks = {}, opciones = {}) {
    this.callbacks = callbacks;
    this.registros = Array.isArray(alumnos) ? alumnos : [];
    this.contenedorIdActual = contenedorId;

    if (opciones.reiniciarPagina) {
      this.paginaActual = 1;
      this.guardarPaginaEnSesion();
    } else {
      this.restaurarPaginaDeSesion();
    }

    this.renderizarPaginaActual();
  },

  guardarPaginaEnSesion() {
    try {
      sessionStorage.setItem(this.PAGINA_STORAGE_KEY, String(this.paginaActual));
    } catch (e) {}
  },

  restaurarPaginaDeSesion() {
    try {
      const guardada = parseInt(sessionStorage.getItem(this.PAGINA_STORAGE_KEY), 10);
      if (Number.isInteger(guardada) && guardada >= 1) {
        this.paginaActual = guardada;
      }
    } catch (e) {}
  },

  cambiarPagina(delta) {
    const totalPaginas = Math.max(1, Math.ceil(this.registros.length / this.filasPorPagina));
    const siguiente = this.paginaActual + delta;
    if (siguiente < 1 || siguiente > totalPaginas) return;
    this.paginaActual = siguiente;
    this.guardarPaginaEnSesion();
    this.renderizarPaginaActual();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  irAInicio() {
    if (this.paginaActual === 1) return;
    this.paginaActual = 1;
    this.guardarPaginaEnSesion();
    this.renderizarPaginaActual();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  actualizarControlesPaginacion(totalRegistros, totalPaginas) {
    const barra = document.getElementById('paginacion-ventanilla');
    if (!barra) return;

    if (totalRegistros === 0) {
      barra.classList.add('hidden');
      return;
    }

    barra.classList.remove('hidden');
    document.getElementById('btn-pag-anterior').disabled = this.paginaActual <= 1;
    document.getElementById('btn-pag-inicio').disabled = this.paginaActual <= 1;
    document.getElementById('btn-pag-siguiente').disabled = this.paginaActual >= totalPaginas;
  },

  renderizarPaginaActual() {
    const tbody = document.getElementById(this.contenedorIdActual);
    tbody.innerHTML = '';

    const totalRegistros = this.registros.length;
    if (totalRegistros === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="py-12 text-center text-[#6B6E6A] text-base font-medium">No se encontraron alumnos con los filtros seleccionados.</td></tr>';
      this.actualizarControlesPaginacion(0, 1);
      return;
    }

    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / this.filasPorPagina));
    if (this.paginaActual > totalPaginas) {
      this.paginaActual = totalPaginas;
      this.guardarPaginaEnSesion();
    }

    const inicio = (this.paginaActual - 1) * this.filasPorPagina;
    const fin = Math.min(inicio + this.filasPorPagina, totalRegistros);
    const paginaRegistros = this.registros.slice(inicio, fin);

    this.actualizarControlesPaginacion(totalRegistros, totalPaginas);

    paginaRegistros.forEach((alumno, index) => {
      const tr = document.createElement('tr');
      tr.className = 'transition-colors border-b border-[#DED9CE]';

      let badgeEstado = '';
      if (alumno.estado === 'Completo') {
        badgeEstado = `<span class="badge-estado-tabla inline-flex items-center justify-center px-3 py-1 rounded-xl text-xs sm:text-sm font-black bg-[#DFF0E5] text-[#164A2B] border border-[#3E7D56]/60 shadow-sm">Completo</span>`;
      } else if (alumno.estado === 'Incompleto') {
        badgeEstado = `<button onclick="RevisionDocsComponent.abrirDetalleIncompleto(${alumno.id}, () => TablaAlumnosComponent.callbacks.onRevisar(${alumno.id}))" class="badge-estado-tabla inline-flex items-center justify-center px-3 py-1 rounded-xl text-xs sm:text-sm font-black bg-[#FCEFC7] text-[#6B3B07] border border-[#C88A1E]/70 hover:bg-[#F7E3A8] transition cursor-pointer shadow-sm" title="Ver documentos faltantes">Incompleto</button>`;
      } else {
        badgeEstado = `<span class="badge-estado-tabla inline-flex items-center justify-center px-3 py-1 rounded-xl text-xs sm:text-sm font-bold bg-[#E6E3DD] text-[#2E2D2A] border border-[#ABA59B] shadow-sm">Pendiente</span>`;
      }

      const nombreCompleto = `${alumno.nombres} ${alumno.apellido_paterno} ${alumno.apellido_materno || ''}`.replace(/\s+/g, ' ').trim();
      const nombreEscapado = API.escapeHTML(nombreCompleto);
      const carreraEscapada = API.escapeHTML(alumno.carrera_nombre || '');
      const controlEscapado = API.escapeHTML(alumno.numero_control || '');

      tr.innerHTML = `
        <td class="py-2.5 px-2.5 w-[140px] min-w-[130px]">
          <input type="text"
            data-alumno-id="${alumno.id}"
            data-index="${index}"
            data-original="${controlEscapado}"
            value="${controlEscapado}"
            maxlength="10"
            placeholder="Capturar..."
            title="Ingrese entre 8 y 10 caracteres alfanuméricos y presione Enter"
            oninput="TablaAlumnosComponent.limpiarErrorControl(this)"
            onkeydown="TablaAlumnosComponent.manejarTeclado(event, this)"
            onblur="TablaAlumnosComponent.guardarCeldaControl(this)"
            class="celda-control w-full px-2.5 rounded-xl bg-[#F3F0E8] text-[#1F2421] uppercase text-center font-mono font-bold text-sm shadow-sm">
          <div class="error-control-inline hidden text-[11px] font-bold text-[#9E2F2F] mt-1 leading-tight text-left"></div>
        </td>
        <td class="py-2.5 px-2.5 w-[30%] min-w-[240px]">
          <span class="alumno-nombre-texto font-extrabold text-[#1F2421] text-base sm:text-lg block tracking-tight leading-snug">${nombreEscapado}</span>
        </td>
        <td class="py-2.5 px-2.5 w-[28%] min-w-[230px]">
          <span class="alumno-carrera-texto text-[#4A4E4B] text-xs sm:text-sm font-semibold leading-relaxed block">${carreraEscapada}</span>
        </td>
        <td class="py-2.5 px-2.5 w-[140px] min-w-[130px] text-center">
          ${badgeEstado}
        </td>
        <td class="py-2.5 px-2.5 w-[230px] min-w-[220px] text-center">
          <div class="inline-flex items-center gap-1.5">
            <button onclick="TablaAlumnosComponent.callbacks.onRevisar(${alumno.id})"
              class="btn-accion-tabla h-9 px-2.5 bg-[#F3F0E8] hover:bg-[#E8E3DA] active:bg-[#DED9CE] text-[#1F2421] font-bold border border-[#BEB7A9] shadow-sm rounded-xl text-xs transition flex items-center justify-center">
              Revisar
            </button>
            <button onclick="TablaAlumnosComponent.callbacks.onEditar(${alumno.id})"
              class="btn-accion-tabla h-9 px-2.5 bg-[#F3F0E8] hover:bg-[#E8E3DA] active:bg-[#DED9CE] text-[#1F2421] font-bold rounded-xl text-xs border border-[#BEB7A9] transition shadow-sm flex items-center justify-center">
              Editar
            </button>
            <button data-alumno-id="${alumno.id}" data-alumno-nombre="${nombreEscapado}" onclick="TablaAlumnosComponent.solicitarEliminarDesdeBoton(this)"
              class="btn-accion-tabla h-9 px-2 bg-[#FBE8E8] hover:bg-[#F5D0D0] active:bg-[#ECC0C0] text-[#7A1F1F] font-bold rounded-xl text-xs border border-[#C96B6B] transition shadow-sm flex items-center justify-center" title="Eliminar registro de alumno">
              Eliminar
            </button>
          </div>
        </td>
      `;

      tbody.appendChild(tr);
    });
  },

  solicitarEliminarDesdeBoton(btn) {
    const id = Number(btn.getAttribute('data-alumno-id'));
    const nombre = btn.getAttribute('data-alumno-nombre') || '';
    if (this.callbacks.onEliminar) {
      this.callbacks.onEliminar(id, nombre);
    }
  },

  limpiarErrorControl(input) {
    API.control.limpiarError(input);
  },

  mostrarErrorControl(input, mensaje) {
    API.control.mostrarError(input, mensaje);
  },

  async manejarTeclado(event, input) {
    return API.control.manejarTeclado(event, input, 'data-index', (el) => this.guardarCeldaControl(el));
  },

  async guardarCeldaControl(input) {
    // Si ya se está ejecutando una petición en este input, evitar concurrencia
    if (input.dataset.guardando === '1') return false;

    const valorActual = input.value.trim().toUpperCase();
    const valorOriginal = (input.getAttribute('data-original') || '').trim().toUpperCase();

    // Dirty check: si no cambió el valor, no disparar petición
    if (valorActual === valorOriginal) {
      this.limpiarErrorControl(input);
      return true;
    }

    if (valorActual !== '' && !API.control.esValido(valorActual)) {
      this.mostrarErrorControl(input, 'Debe tener 8 a 10 caracteres alfanuméricos.');
      return false;
    }

    input.dataset.guardando = '1';
    try {
      const alumnoId = input.getAttribute('data-alumno-id');
      const resp = await API.alumnos.actualizarControl(alumnoId, valorActual);

      if (resp.ok) {
        input.setAttribute('data-original', valorActual);
        const reg = this.registros.find(r => String(r.id) === String(alumnoId));
        if (reg) {
          reg.numero_control = resp.data?.numero_control ?? (valorActual || null);
        }
        this.limpiarErrorControl(input);
        input.classList.add('celda-guardado');
        setTimeout(() => input.classList.remove('celda-guardado'), 800);
        return true;
      } else {
        this.mostrarErrorControl(input, resp.data?.error || 'Error guardando número de control');
        return false;
      }
    } finally {
      input.dataset.guardando = '0';
    }
  }
};
