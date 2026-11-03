const path = require('path');
const Database = require('better-sqlite3');
const { CARRERAS, DOCUMENTOS_OFICIALES, ESTADOS_ALUMNO, ID_DOC_ACLARACION_PERIODO } = require('../constants/catalogos');

const RUTA_DB = path.resolve(__dirname, '../../ingreso.db');
const db = new Database(RUTA_DB);

// Pragmas WAL obligatorios para concurrencia e integridad de SQLite
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');
db.pragma('wal_autocheckpoint = 1000');

db.exec(`
  CREATE TABLE IF NOT EXISTS configuracion_sistema (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS carreras_catalogo (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    orden INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS documentos_catalogo (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL,
    orden INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS alumnos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombres TEXT NOT NULL,
    apellido_paterno TEXT NOT NULL,
    apellido_materno TEXT DEFAULT '',
    nombre_normalizado TEXT NOT NULL UNIQUE,
    carrera_id TEXT NOT NULL,
    numero_control TEXT UNIQUE,
    estado TEXT NOT NULL DEFAULT '${ESTADOS_ALUMNO.PENDIENTE}',
    anio_ingreso INTEGER NOT NULL,
    observaciones TEXT DEFAULT '',
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (carrera_id) REFERENCES carreras_catalogo(id)
  );

  CREATE TABLE IF NOT EXISTS documentos_alumno (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alumno_id INTEGER NOT NULL,
    documento_id INTEGER NOT NULL,
    entregado INTEGER NOT NULL DEFAULT 0,
    aplica INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE,
    FOREIGN KEY (documento_id) REFERENCES documentos_catalogo(id),
    UNIQUE(alumno_id, documento_id)
  );

  CREATE INDEX IF NOT EXISTS idx_alumno_nombre ON alumnos(nombres, apellido_paterno, apellido_materno);
  CREATE INDEX IF NOT EXISTS idx_alumno_normalizado ON alumnos(nombre_normalizado);
  CREATE INDEX IF NOT EXISTS idx_alumno_control ON alumnos(numero_control);
  CREATE INDEX IF NOT EXISTS idx_alumno_filtros ON alumnos(carrera_id, estado, anio_ingreso);
`);

const stmtInsertarCarrera = db.prepare(`
  INSERT OR REPLACE INTO carreras_catalogo (id, nombre, orden)
  VALUES (@id, @nombre, @orden)
`);
const sembrarCarreras = db.transaction((carreras) => {
  for (const c of carreras) stmtInsertarCarrera.run(c);
});
sembrarCarreras.immediate(CARRERAS);

const stmtInsertarDocumento = db.prepare(`
  INSERT OR REPLACE INTO documentos_catalogo (id, nombre, orden)
  VALUES (@id, @nombre, @orden)
`);
const sembrarDocumentos = db.transaction((docs) => {
  for (const d of docs) stmtInsertarDocumento.run(d);
});
sembrarDocumentos.immediate(DOCUMENTOS_OFICIALES);

// Migración idempotente de columna aplica y alta del documento 9 para alumnos preexistentes
const columnasDocAlumno = db.pragma('table_info(documentos_alumno)');
const tieneColumnaAplica = columnasDocAlumno.some((col) => col.name === 'aplica');
if (!tieneColumnaAplica) {
  db.exec('ALTER TABLE documentos_alumno ADD COLUMN aplica INTEGER NOT NULL DEFAULT 1');
  db.exec(`UPDATE documentos_alumno SET aplica = 0, entregado = 0 WHERE documento_id = ${ID_DOC_ACLARACION_PERIODO}`);
}

db.exec(`
  INSERT OR IGNORE INTO documentos_alumno (alumno_id, documento_id, entregado, aplica)
  SELECT id, ${ID_DOC_ACLARACION_PERIODO}, 0, 0 FROM alumnos WHERE id NOT IN (
    SELECT alumno_id FROM documentos_alumno WHERE documento_id = ${ID_DOC_ACLARACION_PERIODO}
  );
`);

const stmtInsertarAlumno = db.prepare(`
  INSERT INTO alumnos (
    nombres, apellido_paterno, apellido_materno, nombre_normalizado,
    carrera_id, numero_control, anio_ingreso, estado
  ) VALUES (
    @nombres, @apellido_paterno, @apellido_materno, @nombre_normalizado,
    @carrera_id, @numero_control, @anio_ingreso, @estado
  )
`);

const stmtCrearDocumentosAlumno = db.prepare(`
  INSERT INTO documentos_alumno (alumno_id, documento_id, entregado, aplica)
  VALUES (?, ?, 0, ?)
`);

function insertarAlumnoConDocumentos(datos) {
  const info = stmtInsertarAlumno.run({ numero_control: null, ...datos });
  const alumnoId = info.lastInsertRowid;

  for (const doc of DOCUMENTOS_OFICIALES) {
    const aplica = doc.id === ID_DOC_ACLARACION_PERIODO ? 0 : 1;
    stmtCrearDocumentosAlumno.run(alumnoId, doc.id, aplica);
  }

  return { id: alumnoId, ...datos };
}

const registrarNuevoAlumno = db.transaction((datos) => insertarAlumnoConDocumentos(datos)).immediate;

// Checkpoint WAL al cierre para evitar corrupción al detener el proceso
function cerrarBaseDatos() {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
  } catch (err) {
  }
}

module.exports = {
  db,
  insertarAlumnoConDocumentos,
  registrarNuevoAlumno,
  cerrarBaseDatos
};
