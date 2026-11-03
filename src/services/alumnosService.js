const { db, insertarAlumnoConDocumentos, registrarNuevoAlumno } = require('../db/database');
const { CARRERAS, DOCUMENTOS_OFICIALES, ESTADOS_ALUMNO, ID_DOC_ACLARACION_PERIODO, DOMINIO_CORREO_ALUMNOS } = require('../constants/catalogos');
const { normalizarNombre, formatearTextoMayusculas, validarNumeroControl } = require('../utils/normalizar');

function validarYNormalizarDatosAlumno({ nombres, apellido_paterno, apellido_materno, carrera_id } = {}) {
  if (
    typeof nombres !== 'string' || !nombres.trim() ||
    typeof apellido_paterno !== 'string' || !apellido_paterno.trim() ||
    typeof carrera_id !== 'string' || !carrera_id.trim()
  ) {
    throw new Error('Nombre(s), apellido paterno y carrera son campos obligatorios.');
  }
  if (apellido_materno !== undefined && apellido_materno !== null && typeof apellido_materno !== 'string') {
    throw new Error('El apellido materno debe ser una cadena de texto.');
  }

  const carreraValida = CARRERAS.find(c => c.id === carrera_id);
  if (!carreraValida) {
    throw new Error('La carrera seleccionada no es válida.');
  }

  const nomFormateado = formatearTextoMayusculas(nombres);
  const patFormateado = formatearTextoMayusculas(apellido_paterno);
  const matFormateado = formatearTextoMayusculas(apellido_materno);
  const baseNorm = normalizarNombre(nomFormateado, patFormateado, matFormateado);

  return { nomFormateado, patFormateado, matFormateado, baseNorm, carrera_id };
}

function registrarDesdeMovil(datos = {}) {
  const { nomFormateado, patFormateado, matFormateado, baseNorm, carrera_id } = validarYNormalizarDatosAlumno(datos);
  const anioActual = new Date().getFullYear();

  try {
    return registrarNuevoAlumno({
      nombres: nomFormateado,
      apellido_paterno: patFormateado,
      apellido_materno: matFormateado,
      nombre_normalizado: baseNorm,
      carrera_id,
      anio_ingreso: anioActual,
      estado: ESTADOS_ALUMNO.PENDIENTE
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE constraint failed: alumnos.nombre_normalizado')) {
      const errorDuplicado = new Error(`Ya existe un registro con el nombre: ${nomFormateado} ${patFormateado} ${matFormateado}. Si se trata de un homónimo, acércate directamente con el personal para tu registro.`);
      errorDuplicado.codigo = 'DUPLICATE_RECORD';
      throw errorDuplicado;
    }
    throw err;
  }
}

function registrarManualVentanilla({ nombres, apellido_paterno, apellido_materno, carrera_id, numero_control } = {}) {
  const { nomFormateado, patFormateado, matFormateado, baseNorm } = validarYNormalizarDatosAlumno({
    nombres,
    apellido_paterno,
    apellido_materno,
    carrera_id
  });
  if (numero_control !== undefined && numero_control !== null && typeof numero_control !== 'string') {
    throw new Error('El número de control debe ser una cadena de texto.');
  }

  const anioActual = new Date().getFullYear();
  const numCtrl = typeof numero_control === 'string' && numero_control.trim() !== ''
    ? numero_control.trim().toUpperCase()
    : null;

  if (numCtrl && !validarNumeroControl(numCtrl)) {
    throw new Error('El número de control debe tener entre 8 y 10 caracteres alfanuméricos.');
  }

  const insertarManual = db.transaction(() => {
    if (numCtrl) {
      const controlExistente = db.prepare('SELECT id FROM alumnos WHERE numero_control = ?').get(numCtrl);
      if (controlExistente) {
        throw new Error(`El número de control ${numCtrl} ya está asignado a otro alumno.`);
      }
    }

    // Desambiguación atómica de homónimos con sufijo secuencial (#2, #3...)
    let normFinal = baseNorm;
    let contador = 2;
    while (true) {
      const existe = db.prepare('SELECT id FROM alumnos WHERE nombre_normalizado = ?').get(normFinal);
      if (!existe) break;
      normFinal = `${baseNorm}#${contador}`;
      contador++;
    }

    const nuevo = insertarAlumnoConDocumentos({
      nombres: nomFormateado,
      apellido_paterno: patFormateado,
      apellido_materno: matFormateado,
      nombre_normalizado: normFinal,
      carrera_id,
      numero_control: numCtrl,
      anio_ingreso: anioActual,
      estado: ESTADOS_ALUMNO.PENDIENTE
    });

    return nuevo.id;
  }).immediate;

  return { id: insertarManual() };
}

function listarAlumnos({ nombre = '', control = '', carrera = '', estado = '', tieneControl = '' } = {}) {
  let query = `
    SELECT 
      a.id, a.nombres, a.apellido_paterno, a.apellido_materno,
      a.nombre_normalizado, a.numero_control, a.estado, a.anio_ingreso,
      a.observaciones, a.carrera_id,
      c.nombre AS carrera_nombre
    FROM alumnos a
    JOIN carreras_catalogo c ON a.carrera_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (typeof nombre === 'string' && nombre.trim() !== '') {
    const busquedaNorm = normalizarNombre(nombre, '', '').replace(/([\\%_])/g, '\\$1');
    query += ` AND a.nombre_normalizado LIKE ? ESCAPE '\\'`;
    params.push(`%${busquedaNorm}%`);
  }

  if (typeof control === 'string' && control.trim() !== '') {
    const controlEscapado = control.trim().toUpperCase().replace(/([\\%_])/g, '\\$1');
    query += ` AND a.numero_control LIKE ? ESCAPE '\\'`;
    params.push(`%${controlEscapado}%`);
  }

  if (typeof carrera === 'string' && carrera.trim() !== '') {
    query += ` AND a.carrera_id = ?`;
    params.push(carrera.trim());
  }

  if (typeof estado === 'string' && estado.trim() !== '') {
    query += ` AND a.estado = ?`;
    params.push(estado.trim());
  }

  const filtroControl = typeof tieneControl === 'string' ? tieneControl.trim() : '';
  if (filtroControl === 'con') {
    query += ` AND a.numero_control IS NOT NULL AND TRIM(a.numero_control) != ''`;
  } else if (filtroControl === 'sin') {
    query += ` AND (a.numero_control IS NULL OR TRIM(a.numero_control) = '')`;
  }

  query += `
    ORDER BY
      CASE a.estado
        WHEN '${ESTADOS_ALUMNO.PENDIENTE}' THEN 1
        WHEN '${ESTADOS_ALUMNO.INCOMPLETO}' THEN 2
        WHEN '${ESTADOS_ALUMNO.COMPLETO}' THEN 3
        ELSE 4
      END ASC,
      CASE WHEN a.numero_control IS NULL OR TRIM(a.numero_control) = '' THEN 1 ELSE 0 END ASC,
      a.numero_control ASC,
      a.nombres ASC,
      a.apellido_paterno ASC,
      a.apellido_materno ASC
  `;

  return db.prepare(query).all(...params);
}

function obtenerDetalleAlumno(alumnoId) {
  const alumno = db.prepare(`
    SELECT a.*, c.nombre AS carrera_nombre
    FROM alumnos a
    JOIN carreras_catalogo c ON a.carrera_id = c.id
    WHERE a.id = ?
  `).get(alumnoId);

  if (!alumno) return null;

  const documentos = db.prepare(`
    SELECT d.id, d.nombre, d.orden, IFNULL(da.entregado, 0) AS entregado,
           CASE WHEN d.id = ${ID_DOC_ACLARACION_PERIODO} THEN IFNULL(da.aplica, 0) ELSE IFNULL(da.aplica, 1) END AS aplica
    FROM documentos_catalogo d
    LEFT JOIN documentos_alumno da ON da.documento_id = d.id AND da.alumno_id = ?
    ORDER BY d.orden ASC
  `).all(alumnoId);

  return { ...alumno, documentos };
}

function actualizarNumeroControl(alumnoId, nuevoNumeroControl) {
  if (nuevoNumeroControl !== null && nuevoNumeroControl !== undefined && typeof nuevoNumeroControl !== 'string') {
    throw new Error('El número de control debe ser una cadena de texto.');
  }

  const textoRecortado = typeof nuevoNumeroControl === 'string' ? nuevoNumeroControl.trim().toUpperCase() : '';
  const numLimpio = textoRecortado !== '' ? textoRecortado : null;

  if (numLimpio !== null && !validarNumeroControl(numLimpio)) {
    throw new Error('El número de control debe tener entre 8 y 10 caracteres alfanuméricos.');
  }

  const txActualizarControl = db.transaction(() => {
    if (numLimpio !== null) {
      const duplicado = db.prepare('SELECT id FROM alumnos WHERE numero_control = ? AND id != ?').get(numLimpio, alumnoId);
      if (duplicado) {
        throw new Error(`El número de control ${numLimpio} ya está asignado a otro alumno.`);
      }
    }

    const res = db.prepare(`
      UPDATE alumnos
      SET numero_control = ?, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(numLimpio, alumnoId);

    if (res.changes === 0) {
      throw new Error('Alumno no encontrado.');
    }
  }).immediate;

  txActualizarControl();

  return { success: true, numero_control: numLimpio };
}

function guardarRevisionDocumentos(alumnoId, { documentos, observaciones = '' } = {}) {
  const totalRequeridos = DOCUMENTOS_OFICIALES.length;
  if (!Array.isArray(documentos) || documentos.length !== totalRequeridos) {
    throw new Error(`Se requiere el estado explícito de los ${totalRequeridos} documentos requeridos.`);
  }

  const idsOficiales = new Set(DOCUMENTOS_OFICIALES.map(d => d.id));
  const idsRecibidos = new Set();
  for (const doc of documentos) {
    if (!doc || typeof doc !== 'object' || !Number.isInteger(doc.id) || !idsOficiales.has(doc.id) || idsRecibidos.has(doc.id)) {
      throw new Error(`Los documentos enviados deben corresponder exactamente a los ${totalRequeridos} documentos oficiales sin repetidos.`);
    }
    idsRecibidos.add(doc.id);
  }
  if (idsRecibidos.size !== idsOficiales.size) {
    throw new Error(`Se requiere el estado explícito de los ${totalRequeridos} documentos requeridos.`);
  }

  const txGuardar = db.transaction(() => {
    const alumnoExiste = db.prepare('SELECT id FROM alumnos WHERE id = ?').get(alumnoId);
    if (!alumnoExiste) {
      throw new Error('Alumno no encontrado.');
    }

    const stmtUpdateDoc = db.prepare(`
      INSERT INTO documentos_alumno (alumno_id, documento_id, entregado, aplica)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(alumno_id, documento_id) DO UPDATE SET 
        entregado = excluded.entregado,
        aplica = excluded.aplica
    `);

    let totalAplicables = 0;
    let totalEntregadosAplicables = 0;

    for (const doc of documentos) {
      const valorAplica = doc.aplica !== undefined ? (doc.aplica ? 1 : 0) : (doc.id === ID_DOC_ACLARACION_PERIODO ? 0 : 1);
      const valorEntregado = valorAplica === 0 ? 0 : (doc.entregado ? 1 : 0);

      stmtUpdateDoc.run(alumnoId, doc.id, valorEntregado, valorAplica);

      if (valorAplica === 1) {
        totalAplicables++;
        if (valorEntregado === 1) {
          totalEntregadosAplicables++;
        }
      }
    }

    // Evalúa solo documentos aplicables; documento 9 con aplica = 0 no cuenta como faltante
    const nuevoEstado = (totalEntregadosAplicables === totalAplicables && totalAplicables > 0)
      ? ESTADOS_ALUMNO.COMPLETO
      : ESTADOS_ALUMNO.INCOMPLETO;

    db.prepare(`
      UPDATE alumnos
      SET estado = ?, observaciones = ?, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nuevoEstado, typeof observaciones === 'string' ? observaciones.trim() : '', alumnoId);

    return nuevoEstado;
  }).immediate;

  const estadoCalculado = txGuardar();
  return { success: true, estado: estadoCalculado };
}

function editarDatosGenerales(alumnoId, datos = {}) {
  const { nomFormateado, patFormateado, matFormateado, baseNorm, carrera_id } = validarYNormalizarDatosAlumno(datos);

  const txEditar = db.transaction(() => {
    const alumnoActual = db.prepare('SELECT id, nombre_normalizado FROM alumnos WHERE id = ?').get(alumnoId);
    if (!alumnoActual) throw new Error('Alumno no encontrado.');

    // Preserva el sufijo desambiguador (#2) cuando no cambian nombres ni apellidos
    let normCalculado = alumnoActual.nombre_normalizado;
    const nombreActualBase = alumnoActual.nombre_normalizado.split('#')[0];

    if (baseNorm !== nombreActualBase) {
      normCalculado = baseNorm;
      let contador = 2;
      while (true) {
        const existe = db.prepare('SELECT id FROM alumnos WHERE nombre_normalizado = ? AND id != ?').get(normCalculado, alumnoId);
        if (!existe) break;
        normCalculado = `${baseNorm}#${contador}`;
        contador++;
      }
    }

    db.prepare(`
      UPDATE alumnos
      SET nombres = ?, apellido_paterno = ?, apellido_materno = ?,
          nombre_normalizado = ?, carrera_id = ?, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nomFormateado, patFormateado, matFormateado, normCalculado, carrera_id, alumnoId);
  }).immediate;

  txEditar();

  return { success: true };
}

function eliminarAlumno(alumnoId) {
  const res = db.prepare('DELETE FROM alumnos WHERE id = ?').run(alumnoId);
  return { success: res.changes > 0 };
}

function obtenerMetricas() {
  const total = db.prepare('SELECT COUNT(*) AS total FROM alumnos').get().total;
  const pendientes = db.prepare('SELECT COUNT(*) AS total FROM alumnos WHERE estado = ?').get(ESTADOS_ALUMNO.PENDIENTE).total;
  const incompletos = db.prepare('SELECT COUNT(*) AS total FROM alumnos WHERE estado = ?').get(ESTADOS_ALUMNO.INCOMPLETO).total;
  const completos = db.prepare('SELECT COUNT(*) AS total FROM alumnos WHERE estado = ?').get(ESTADOS_ALUMNO.COMPLETO).total;

  return { total, pendientes, incompletos, completos };
}

// Excluye estrictamente alumnos en estado Pendiente del reporte
function obtenerReporteExpedientes({ carrera = '', faltante = '', estado = '' } = {}) {
  let query = `
    SELECT 
      a.id,
      a.numero_control,
      a.nombres,
      a.apellido_paterno,
      a.apellido_materno,
      a.nombre_normalizado,
      c.nombre AS carrera_nombre,
      a.carrera_id,
      a.estado,
      a.observaciones,
      (SELECT GROUP_CONCAT(dc.nombre, ';;' ORDER BY dc.orden ASC) FROM documentos_alumno da JOIN documentos_catalogo dc ON dc.id = da.documento_id WHERE da.alumno_id = a.id AND da.entregado = 0 AND da.aplica = 1) AS faltantes_texto
    FROM alumnos a
    JOIN carreras_catalogo c ON a.carrera_id = c.id
    WHERE a.estado != '${ESTADOS_ALUMNO.PENDIENTE}'
  `;
  const params = [];

  if (carrera && carrera.toString().trim() !== '') {
    query += ` AND a.carrera_id = ?`;
    params.push(carrera.toString().trim());
  }

  if (estado && estado.toString().trim() !== '' && estado !== 'Todos') {
    if (estado === ESTADOS_ALUMNO.COMPLETO || estado === ESTADOS_ALUMNO.INCOMPLETO) {
      query += ` AND a.estado = ?`;
      params.push(estado.toString().trim());
    }
  }

  if (faltante !== undefined && faltante !== null && faltante.toString().trim() !== '') {
    const docId = parseInt(faltante, 10);
    if (!Number.isNaN(docId)) {
      query += ` AND EXISTS (SELECT 1 FROM documentos_alumno da_f WHERE da_f.alumno_id = a.id AND da_f.documento_id = ? AND da_f.entregado = 0 AND da_f.aplica = 1)`;
      params.push(docId);
    }
  }

  const hayFiltro = Boolean(
    (carrera && carrera.toString().trim() !== '') ||
    (faltante !== undefined && faltante !== null && faltante.toString().trim() !== '') ||
    (estado && estado.toString().trim() !== '' && estado !== 'Todos')
  );

  if (hayFiltro) {
    query += ` ORDER BY a.nombres ASC, a.apellido_paterno ASC, a.apellido_materno ASC`;
  } else {
    query += `
      ORDER BY
        CASE a.estado
          WHEN '${ESTADOS_ALUMNO.INCOMPLETO}' THEN 1
          WHEN '${ESTADOS_ALUMNO.COMPLETO}' THEN 2
          ELSE 3
        END ASC,
        CASE WHEN a.numero_control IS NULL OR TRIM(a.numero_control) = '' THEN 1 ELSE 0 END ASC,
        a.numero_control ASC,
        a.nombres ASC,
        a.apellido_paterno ASC,
        a.apellido_materno ASC
    `;
  }

  return db.prepare(query).all(...params);
}

function obtenerDestinatariosNotificacion() {
  const query = `
    SELECT 
      a.id,
      a.nombres,
      a.apellido_paterno,
      a.apellido_materno,
      a.numero_control,
      a.carrera_id,
      c.nombre AS carrera_nombre,
      (
        SELECT GROUP_CONCAT(dc.nombre, ';;' ORDER BY dc.orden ASC)
        FROM documentos_alumno da
        JOIN documentos_catalogo dc ON dc.id = da.documento_id
        WHERE da.alumno_id = a.id AND da.entregado = 0 AND da.aplica = 1
      ) AS faltantes_raw
    FROM alumnos a
    JOIN carreras_catalogo c ON a.carrera_id = c.id
    WHERE a.estado = '${ESTADOS_ALUMNO.INCOMPLETO}'
    ORDER BY a.nombres ASC, a.apellido_paterno ASC, a.apellido_materno ASC
  `;

  const registros = db.prepare(query).all();
  const elegibles = [];
  const omitidos = [];

  for (const reg of registros) {
    const nombreCompleto = [reg.nombres, reg.apellido_paterno, reg.apellido_materno]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const faltantes = reg.faltantes_raw
      ? reg.faltantes_raw.split(';;').map(s => s.trim()).filter(Boolean)
      : [];

    const numCtrl = reg.numero_control ? reg.numero_control.trim().toUpperCase() : null;

    if (numCtrl) {
      elegibles.push({
        id: reg.id,
        nombres: reg.nombres,
        apellido_paterno: reg.apellido_paterno,
        apellido_materno: reg.apellido_materno || '',
        nombre_completo: nombreCompleto,
        carrera_id: reg.carrera_id,
        carrera_nombre: reg.carrera_nombre,
        numero_control: numCtrl,
        email: `${numCtrl}@${DOMINIO_CORREO_ALUMNOS}`,
        faltantes
      });
    } else {
      omitidos.push({
        id: reg.id,
        nombres: reg.nombres,
        apellido_paterno: reg.apellido_paterno,
        apellido_materno: reg.apellido_materno || '',
        nombre_completo: nombreCompleto,
        carrera_id: reg.carrera_id,
        carrera_nombre: reg.carrera_nombre,
        numero_control: null,
        motivo: 'Sin número de control registrado',
        faltantes
      });
    }
  }

  return {
    elegibles,
    omitidos,
    total_incompletos: elegibles.length + omitidos.length
  };
}

module.exports = {
  registrarDesdeMovil,
  registrarManualVentanilla,
  listarAlumnos,
  obtenerDetalleAlumno,
  actualizarNumeroControl,
  guardarRevisionDocumentos,
  editarDatosGenerales,
  eliminarAlumno,
  obtenerMetricas,
  obtenerReporteExpedientes,
  obtenerDestinatariosNotificacion
};
