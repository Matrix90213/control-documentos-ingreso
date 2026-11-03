let timerBusqueda = null;
let consultaAlumnosSeq = 0;
const FILTROS_VENTANILLA_KEY = 'ingreso_ventanilla_filtros';

const callbacksTabla = {
  onRevisar: (id) => RevisionDocsComponent.abrirRevision(id, recargarDatos),
  onEditar: (id) => ModalesComponent.abrirEdicion(id, recargarDatos),
  onEliminar: (id, nombre) => ModalesComponent.solicitarEliminacion(id, nombre, recargarDatos)
};

document.addEventListener('DOMContentLoaded', () => {
  AuthComponent.inicializar(cargarPanelVentanilla);
});

async function cargarPanelVentanilla() {
  await Promise.all([cargarCarreras(), TunelQRComponent.actualizarEstadoUI()]);
  restaurarFiltrosDeSesion();
  await recargarDatos();
  document.getElementById('app-panel').classList.remove('hidden');
}

async function cargarCarreras() {
  const resp = await API.catalogo.getCarreras();
  if (!resp.ok) return;

  const carreras = resp.data.carreras || [];

  const selFiltro = document.getElementById('filtro-carrera');
  const selManual = document.getElementById('manual-carrera');
  const selEdit = document.getElementById('edit-carrera');

  selFiltro.innerHTML = '<option value="">Todas</option>';
  selManual.innerHTML = '';
  selEdit.innerHTML = '';

  carreras.forEach(c => {
    selFiltro.appendChild(new Option(c.nombre, c.id));
    selManual.appendChild(new Option(c.nombre, c.id));
    selEdit.appendChild(new Option(c.nombre, c.id));
  });
}

async function recargarDatos(reiniciarPagina = false) {
  await Promise.all([cargarMetricas(), cargarAlumnos(reiniciarPagina)]);
}

async function cargarMetricas() {
  const resp = await API.alumnos.getMetricas();
  if (!resp.ok) return;

  const m = resp.data;
  document.getElementById('contador-total').textContent = `Total Alumnos: ${m.total}`;
  document.getElementById('badge-pendientes').textContent = `Pendientes: ${m.pendientes}`;
  document.getElementById('badge-incompletos').textContent = `Incompletos: ${m.incompletos}`;
  document.getElementById('badge-completos').textContent = `Completos: ${m.completos}`;
}

function guardarFiltrosEnSesion(params) {
  try {
    sessionStorage.setItem(FILTROS_VENTANILLA_KEY, JSON.stringify(params));
  } catch (e) {}
}

function restaurarFiltrosDeSesion() {
  try {
    const raw = sessionStorage.getItem(FILTROS_VENTANILLA_KEY);
    if (!raw) return;
    const f = JSON.parse(raw);
    if (typeof f.nombre === 'string') document.getElementById('filtro-nombre').value = f.nombre;
    if (typeof f.control === 'string') document.getElementById('filtro-control').value = f.control;
    if (typeof f.carrera === 'string') document.getElementById('filtro-carrera').value = f.carrera;
    if (typeof f.estado === 'string') document.getElementById('filtro-estado').value = f.estado;
    if (typeof f.tieneControl === 'string') document.getElementById('filtro-tiene-control').value = f.tieneControl;
  } catch (e) {}
}

async function cargarAlumnos(reiniciarPagina = false) {
  const seq = ++consultaAlumnosSeq;
  const params = {
    nombre: document.getElementById('filtro-nombre').value,
    control: document.getElementById('filtro-control').value,
    carrera: document.getElementById('filtro-carrera').value,
    estado: document.getElementById('filtro-estado').value,
    tieneControl: document.getElementById('filtro-tiene-control').value
  };
  guardarFiltrosEnSesion(params);

  const resp = await API.alumnos.listar(params);
  if (seq !== consultaAlumnosSeq) return;

  if (resp.ok) {
    TablaAlumnosComponent.renderizar(resp.data.alumnos, 'tabla-cuerpo', callbacksTabla, { reiniciarPagina });
  } else if (resp.status === 401) {
    AuthComponent.mostrarModalLogin();
  } else {
    NotificacionesComponent.error(resp.data?.error || 'Error al cargar alumnos.');
  }
}

function debounceBuscar() {
  clearTimeout(timerBusqueda);
  timerBusqueda = setTimeout(() => cargarAlumnos(true), 200);
}

function limpiarFiltros() {
  document.getElementById('filtro-nombre').value = '';
  document.getElementById('filtro-control').value = '';
  document.getElementById('filtro-carrera').value = '';
  document.getElementById('filtro-estado').value = '';
  document.getElementById('filtro-tiene-control').value = '';
  try {
    sessionStorage.removeItem(FILTROS_VENTANILLA_KEY);
    sessionStorage.removeItem(TablaAlumnosComponent.PAGINA_STORAGE_KEY);
  } catch (e) {}
  recargarDatos(true);
}
