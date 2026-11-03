const ModalesComponent = {
  abrir(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('hidden');
  },

  cerrar(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  },

  solicitarEliminacion(alumnoId, nombreCompleto, onEliminado) {
    document.getElementById('eliminar-mensaje').textContent =
      `¿Está seguro de eliminar el registro de ${nombreCompleto}? Esta acción borrará también su expediente de documentos y no se puede deshacer.`;

    const btnConfirmar = document.getElementById('btn-confirmar-eliminar-si');
    btnConfirmar.onclick = async () => {
      if (btnConfirmar.disabled) return;
      btnConfirmar.disabled = true;
      try {
        const resp = await API.alumnos.eliminar(alumnoId);
        if (resp.ok && resp.data?.success !== false) {
          this.cerrar('modal-eliminar');
          if (onEliminado) onEliminado();
        } else {
          NotificacionesComponent.error(resp.data?.error || 'No se pudo eliminar el registro.');
        }
      } finally {
        btnConfirmar.disabled = false;
      }
    };

    this.abrir('modal-eliminar');
  },

  async abrirEdicion(alumnoId, onEditado) {
    const resp = await API.alumnos.getDetalle(alumnoId);
    if (!resp.ok) {
      NotificacionesComponent.error('Error al obtener datos del alumno.');
      return;
    }

    const a = resp.data;
    document.getElementById('edit-id').value = a.id;
    document.getElementById('edit-nombres').value = a.nombres;
    document.getElementById('edit-paterno').value = a.apellido_paterno;
    document.getElementById('edit-materno').value = a.apellido_materno || '';
    document.getElementById('edit-carrera').value = a.carrera_id;

    this.onEditado = onEditado;
    this.abrir('modal-editar-datos');
  },

  async guardarEdicion() {
    const btnSubmit = document.querySelector('#form-editar button[type="submit"]');
    if (btnSubmit && btnSubmit.disabled) return;
    if (btnSubmit) btnSubmit.disabled = true;

    try {
      const id = document.getElementById('edit-id').value;
      const payload = {
        nombres: document.getElementById('edit-nombres').value.trim(),
        apellido_paterno: document.getElementById('edit-paterno').value.trim(),
        apellido_materno: document.getElementById('edit-materno').value.trim(),
        carrera_id: document.getElementById('edit-carrera').value
      };

      const resp = await API.alumnos.editarDatos(id, payload);
      if (resp.ok) {
        this.cerrar('modal-editar-datos');
        if (this.onEditado) this.onEditado();
      } else {
        NotificacionesComponent.error(resp.data.error || 'Error al guardar corrección.');
      }
    } finally {
      if (btnSubmit) btnSubmit.disabled = false;
    }
  },

  abrirRegistroManual(onRegistrado) {
    document.getElementById('form-manual').reset();
    this.onRegistrado = onRegistrado;
    this.abrir('modal-registro-manual');
  },

  async guardarRegistroManual() {
    const btnSubmit = document.querySelector('#form-manual button[type="submit"]');
    if (btnSubmit && btnSubmit.disabled) return;
    if (btnSubmit) btnSubmit.disabled = true;

    try {
      const payload = {
        nombres: document.getElementById('manual-nombres').value.trim(),
        apellido_paterno: document.getElementById('manual-paterno').value.trim(),
        apellido_materno: document.getElementById('manual-materno').value.trim(),
        carrera_id: document.getElementById('manual-carrera').value,
        numero_control: document.getElementById('manual-control').value.trim()
      };

      const resp = await API.alumnos.registrarManual(payload);
      if (resp.ok) {
        this.cerrar('modal-registro-manual');
        if (this.onRegistrado) this.onRegistrado();
      } else {
        NotificacionesComponent.error(resp.data.error || 'Error al registrar alumno.');
      }
    } finally {
      if (btnSubmit) btnSubmit.disabled = false;
    }
  }
};
