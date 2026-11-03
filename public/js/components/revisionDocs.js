const RevisionDocsComponent = {
  alumnoActivo: null,
  _guardando: false,

  async abrirRevision(alumnoId, onCompletado) {
    const resp = await API.alumnos.getDetalle(alumnoId);
    if (!resp.ok) {
      NotificacionesComponent.error('Error obteniendo detalle de documentos.');
      return;
    }

    const alumno = resp.data;
    this.alumnoActivo = alumno;

    document.getElementById('rev-alumno-info').textContent =
      `${alumno.nombres} ${alumno.apellido_paterno} ${alumno.apellido_materno || ''} | ${alumno.carrera_nombre}`;
    document.getElementById('rev-observaciones').value = alumno.observaciones || '';

    const cont = document.getElementById('contenedor-interruptores-docs');
    cont.innerHTML = '';

    // Si es Pendiente, por diseño operativo preseleccionamos documentos estándar como Entregado
    const esPendiente = alumno.estado === 'Pendiente';

    alumno.documentos.forEach((doc, idx) => {
      const nombreDocEscapado = API.escapeHTML(doc.nombre);
      if (doc.id === 9) {
        // Documento 9: Tarjeta especial con decisión de aplicación previa
        const aplica = esPendiente ? false : Boolean(doc.aplica);
        const entregado = Boolean(doc.entregado);

        const div = document.createElement('div');
        div.id = 'tarjeta-doc-9';
        div.setAttribute('data-doc-id', '9');
        div.setAttribute('data-aplica', aplica ? '1' : '0');
        div.setAttribute('data-entregado', entregado ? '1' : '0');
        div.className = 'lg:col-span-2 flex flex-col md:flex-row md:items-center justify-between p-2 sm:p-2.5 rounded-xl bg-[#F3F0E8] border border-[#CFC9BE] hover:border-[#ABA59B] transition gap-2.5 shadow-sm';

        div.innerHTML = `
          <span class="font-bold text-[#1F2421] text-xs sm:text-sm leading-snug flex-1">${idx + 1}. ${nombreDocEscapado}</span>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <div class="flex items-center gap-1 p-0.5 bg-[#EFECE5] rounded-lg border border-[#CFC9BE]">
              <button type="button" id="btn-doc9-no-aplica"
                class="h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs ${!aplica ? 'bg-[#1E4E68] text-[#FAF8F4] shadow-sm' : 'bg-transparent text-[#4A4E4B] hover:bg-[#E8E3DA]'}"
                onclick="RevisionDocsComponent.cambiarAplicaDoc9(false)">
                NO APLICA
              </button>
              <button type="button" id="btn-doc9-si-aplica"
                class="h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs ${aplica ? 'bg-[#1E4E68] text-[#FAF8F4] shadow-sm' : 'bg-transparent text-[#4A4E4B] hover:bg-[#E8E3DA]'}"
                onclick="RevisionDocsComponent.cambiarAplicaDoc9(true)">
                SÍ APLICA
              </button>
            </div>

            <div id="panel-doc9-interruptores" class="${!aplica ? 'hidden' : 'flex'} items-center gap-1 font-extrabold text-xs">
              <button type="button" class="h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center ${entregado ? 'bg-[#1F633B] text-[#FAF8F4] shadow-sm' : 'bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421]'}"
                onclick="RevisionDocsComponent.cambiarInterruptor(this, true)">
                ENTREGADO
              </button>
              <button type="button" class="h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center ${!entregado ? 'bg-[#FCEFC7] text-[#6B3B07] border-2 border-[#C88A1E] shadow-sm' : 'bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421] border border-transparent'}"
                onclick="RevisionDocsComponent.cambiarInterruptor(this, false)">
                FALTANTE
              </button>
            </div>
          </div>
        `;
        cont.appendChild(div);
      } else {
        const entregado = esPendiente ? true : Boolean(doc.entregado);

        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-2 sm:p-2.5 rounded-xl bg-[#F3F0E8] border border-[#CFC9BE] hover:border-[#ABA59B] transition gap-2 shadow-sm';
        div.innerHTML = `
          <span class="font-bold text-[#1F2421] text-xs sm:text-sm leading-snug flex-1">${idx + 1}. ${nombreDocEscapado}</span>
          <div class="flex items-center gap-1 font-extrabold text-xs shrink-0">
            <button type="button" class="h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center ${entregado ? 'bg-[#1F633B] text-[#FAF8F4] shadow-sm' : 'bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421]'}"
              onclick="RevisionDocsComponent.cambiarInterruptor(this, true)">
              ENTREGADO
            </button>
            <button type="button" class="h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center ${!entregado ? 'bg-[#FCEFC7] text-[#6B3B07] border-2 border-[#C88A1E] shadow-sm' : 'bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421] border border-transparent'}"
              onclick="RevisionDocsComponent.cambiarInterruptor(this, false)">
              FALTANTE
            </button>
          </div>
        `;
        div.setAttribute('data-doc-id', doc.id);
        div.setAttribute('data-aplica', '1');
        div.setAttribute('data-entregado', entregado ? '1' : '0');
        cont.appendChild(div);
      }
    });

    ModalesComponent.cerrar('modal-detalle-incompleto');
    ModalesComponent.abrir('modal-revision');
    this.onCompletado = onCompletado;
  },

  cambiarAplicaDoc9(aplica) {
    const tarjeta = document.getElementById('tarjeta-doc-9');
    if (!tarjeta) return;
    tarjeta.setAttribute('data-aplica', aplica ? '1' : '0');

    const btnNoAplica = document.getElementById('btn-doc9-no-aplica');
    const btnSiAplica = document.getElementById('btn-doc9-si-aplica');
    const panelInterruptores = document.getElementById('panel-doc9-interruptores');
    const btnEntregado = panelInterruptores?.children[0];
    const btnFaltante = panelInterruptores?.children[1];

    if (aplica) {
      btnSiAplica.className = 'h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs bg-[#1E4E68] text-[#FAF8F4] shadow-sm';
      btnNoAplica.className = 'h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs bg-transparent text-[#4A4E4B] hover:bg-[#E8E3DA]';
      panelInterruptores.classList.remove('hidden');
      panelInterruptores.classList.add('flex');
      if (tarjeta.getAttribute('data-entregado') !== '0' && tarjeta.getAttribute('data-entregado') !== '1') {
        tarjeta.setAttribute('data-entregado', '1');
      }
      const esEntregado = tarjeta.getAttribute('data-entregado') === '1';
      if (btnEntregado && btnFaltante) {
        this.cambiarInterruptor(esEntregado ? btnEntregado : btnFaltante, esEntregado);
      }
    } else {
      btnNoAplica.className = 'h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs bg-[#1E4E68] text-[#FAF8F4] shadow-sm';
      btnSiAplica.className = 'h-8 px-2.5 rounded-md transition cursor-pointer select-none flex items-center justify-center font-extrabold text-xs bg-transparent text-[#4A4E4B] hover:bg-[#E8E3DA]';
      panelInterruptores.classList.add('hidden');
      panelInterruptores.classList.remove('flex');
      tarjeta.setAttribute('data-entregado', '0');
      if (btnFaltante) {
        this.cambiarInterruptor(btnFaltante, false);
      }
    }
  },

  cambiarInterruptor(btn, esEntregado) {
    const contenedorPadre = btn.closest('[data-doc-id]');
    contenedorPadre.setAttribute('data-entregado', esEntregado ? '1' : '0');

    const contenedorBotones = btn.parentElement;
    const btnEntregado = contenedorBotones.children[0];
    const btnFaltante = contenedorBotones.children[1];

    if (esEntregado) {
      btnEntregado.className = 'h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center bg-[#1F633B] text-[#FAF8F4] shadow-sm font-extrabold text-xs';
      btnFaltante.className = 'h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421] border border-transparent font-extrabold text-xs';
    } else {
      btnEntregado.className = 'h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center bg-[#E8E3DA] hover:bg-[#DCD5C9] text-[#1F2421] font-extrabold text-xs';
      btnFaltante.className = 'h-8 px-2.5 rounded-lg transition cursor-pointer select-none flex items-center justify-center bg-[#FCEFC7] text-[#6B3B07] border-2 border-[#C88A1E] shadow-sm font-extrabold text-xs';
    }
  },

  async guardarRevision() {
    if (!this.alumnoActivo || this._guardando) return;

    this._guardando = true;
    const btnGuardar = document.getElementById('btn-guardar-rev');
    if (btnGuardar) btnGuardar.disabled = true;

    try {
      const filas = document.querySelectorAll('#contenedor-interruptores-docs > div');
      const docs = [];
      filas.forEach(f => {
        docs.push({
          id: parseInt(f.getAttribute('data-doc-id'), 10),
          entregado: f.getAttribute('data-entregado') === '1',
          aplica: f.getAttribute('data-aplica') !== '0'
        });
      });

      const observaciones = document.getElementById('rev-observaciones').value;

      const resp = await API.alumnos.guardarRevision(this.alumnoActivo.id, {
        documentos: docs,
        observaciones
      });

      if (resp.ok) {
        ModalesComponent.cerrar('modal-revision');
        if (this.onCompletado) this.onCompletado();
      } else {
        NotificacionesComponent.error(resp.data?.error || 'Error al guardar la revisión.');
      }
    } finally {
      this._guardando = false;
      if (btnGuardar) btnGuardar.disabled = false;
    }
  },

  async abrirDetalleIncompleto(alumnoId, onTransicionRevisar = null) {
    const resp = await API.alumnos.getDetalle(alumnoId);
    if (!resp.ok) {
      NotificacionesComponent.error('Error al cargar detalle.');
      return;
    }

    const alumno = resp.data;
    document.getElementById('det-alumno-nombre').textContent =
      `${alumno.nombres} ${alumno.apellido_paterno} ${alumno.apellido_materno || ''}`.trim();
    document.getElementById('det-alumno-carrera').textContent = alumno.carrera_nombre;

    const lista = document.getElementById('det-lista-faltantes');
    lista.innerHTML = '';
    const faltantes = alumno.documentos.filter(d => Boolean(d.aplica) && !d.entregado);

    faltantes.forEach(f => {
      const li = document.createElement('li');
      li.textContent = f.nombre;
      lista.appendChild(li);
    });

    document.getElementById('det-observacion').textContent = alumno.observaciones || 'Sin observaciones registradas.';
    document.getElementById('btn-transicion-revisar').onclick = () => {
      if (typeof onTransicionRevisar === 'function') {
        onTransicionRevisar();
      } else {
        this.abrirRevision(alumno.id, this.onCompletado);
      }
    };

    ModalesComponent.abrir('modal-detalle-incompleto');
  }
};
