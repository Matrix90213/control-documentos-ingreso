const CARRERAS = Object.freeze([
  { id: 'IGE', orden: 1, nombre: 'INGENIERÍA EN GESTIÓN EMPRESARIAL' },
  { id: 'INF', orden: 2, nombre: 'INGENIERÍA INFORMÁTICA' },
  { id: 'MEC', orden: 3, nombre: 'INGENIERÍA MECATRÓNICA' },
  { id: 'CP',  orden: 4, nombre: 'CONTADOR PÚBLICO' },
  { id: 'IND', orden: 5, nombre: 'INGENIERÍA INDUSTRIAL' },
  { id: 'ISC', orden: 6, nombre: 'INGENIERÍA EN SISTEMAS COMPUTACIONALES' },
  { id: 'IGEV', orden: 7, nombre: 'INGENIERÍA EN GESTIÓN EMPRESARIAL VIRTUAL' },
  { id: 'INDV', orden: 8, nombre: 'INGENIERÍA INDUSTRIAL VIRTUAL' },
  { id: 'ISCV', orden: 9, nombre: 'INGENIERÍA EN SISTEMAS COMPUTACIONALES VIRTUAL' }
]);

const ID_DOC_ACLARACION_PERIODO = 9;
const DOMINIO_CORREO_ALUMNOS = 'iguala.tecnm.mx';

const DOCUMENTOS_OFICIALES = Object.freeze([
  { id: 1, orden: 1, nombre: 'Certificado de Bachillerato' },
  { id: 2, orden: 2, nombre: 'CURP' },
  { id: 3, orden: 3, nombre: 'Acta de nacimiento' },
  { id: 4, orden: 4, nombre: 'Certificado médico' },
  { id: 5, orden: 5, nombre: 'Vigencia de derechos IMSS' },
  { id: 6, orden: 6, nombre: 'Ficha médica' },
  { id: 7, orden: 7, nombre: 'Solicitud de inscripción' },
  { id: 8, orden: 8, nombre: 'Carta compromiso' },
  { id: ID_DOC_ACLARACION_PERIODO, orden: 9, nombre: 'Aclaración de periodo' }
]);

const ESTADOS_ALUMNO = Object.freeze({
  PENDIENTE: 'Pendiente',
  INCOMPLETO: 'Incompleto',
  COMPLETO: 'Completo'
});

module.exports = {
  CARRERAS,
  DOCUMENTOS_OFICIALES,
  ESTADOS_ALUMNO,
  ID_DOC_ACLARACION_PERIODO,
  DOMINIO_CORREO_ALUMNOS
};
