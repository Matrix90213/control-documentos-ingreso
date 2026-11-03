let catalogoCarreras = [];

async function inicializarFormularioAlumno() {
  const resp = await API.publico.getCarreras();
  if (resp.ok) {
    catalogoCarreras = resp.data.carreras || [];
    const select = document.getElementById('select-carrera');
    select.innerHTML = '<option value="" disabled selected>Selecciona una carrera...</option>';
    catalogoCarreras.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.nombre;
      select.appendChild(opt);
    });
    select.disabled = false;
    const btnContinuar = document.getElementById('btn-continuar');
    if (btnContinuar) btnContinuar.disabled = false;
  } else {
    mostrarError('No se pudo cargar el catálogo de carreras. Intente recargar la página.');
  }
}

function mostrarError(msg) {
  const errBox = document.getElementById('error-formulario');
  errBox.textContent = msg;
  errBox.classList.remove('hidden');
}

function ocultarError() {
  document.getElementById('error-formulario').classList.add('hidden');
}

function irAConfirmacion() {
  ocultarError();
  const nombres = document.getElementById('input-nombres').value.trim();
  const paterno = document.getElementById('input-paterno').value.trim();
  const materno = document.getElementById('input-materno').value.trim();
  const carreraId = document.getElementById('select-carrera').value;

  if (!nombres || !paterno || !carreraId) {
    mostrarError('Por favor complete los campos obligatorios.');
    return;
  }

  const carreraObj = catalogoCarreras.find(c => c.id === carreraId);

  document.getElementById('conf-nombres').textContent = nombres;
  document.getElementById('conf-apellidos').textContent = `${paterno} ${materno}`.trim();
  document.getElementById('conf-carrera').textContent = carreraObj ? carreraObj.nombre : '';

  document.getElementById('vista-formulario').classList.add('hidden');
  document.getElementById('vista-confirmacion').classList.remove('hidden');
}

function regresarAFormulario() {
  document.getElementById('vista-confirmacion').classList.add('hidden');
  document.getElementById('vista-duplicado').classList.add('hidden');
  document.getElementById('vista-formulario').classList.remove('hidden');
}

async function confirmarYEnviar() {
  const btn = document.getElementById('btn-enviar');
  btn.disabled = true;
  btn.textContent = 'ENVIANDO...';

  const payload = {
    nombres: document.getElementById('input-nombres').value.trim(),
    apellido_paterno: document.getElementById('input-paterno').value.trim(),
    apellido_materno: document.getElementById('input-materno').value.trim(),
    carrera_id: document.getElementById('select-carrera').value
  };

  const resp = await API.publico.registrar(payload);

  if (resp.status === 201) {
    const carreraObj = catalogoCarreras.find(c => c.id === payload.carrera_id);
    document.getElementById('exito-nombre').textContent = `${resp.data.alumno.nombres} ${resp.data.alumno.apellido_paterno} ${resp.data.alumno.apellido_materno}`.trim();
    document.getElementById('exito-carrera').textContent = carreraObj ? carreraObj.nombre : '';
    document.getElementById('exito-anio').textContent = resp.data.alumno.anio_ingreso;

    document.getElementById('vista-confirmacion').classList.add('hidden');
    document.getElementById('vista-exito').classList.remove('hidden');
  } else if (resp.status === 409) {
    document.getElementById('duplicado-mensaje').textContent = resp.data.error;
    document.getElementById('vista-confirmacion').classList.add('hidden');
    document.getElementById('vista-duplicado').classList.remove('hidden');
  } else {
    document.getElementById('duplicado-mensaje').textContent = resp.data?.error || 'Ocurrió un error al procesar el registro.';
    document.getElementById('vista-confirmacion').classList.add('hidden');
    document.getElementById('vista-duplicado').classList.remove('hidden');
  }

  btn.disabled = false;
  btn.textContent = 'CONFIRMAR Y ENVIAR';
}

document.addEventListener('DOMContentLoaded', inicializarFormularioAlumno);
