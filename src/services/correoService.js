const nodemailer = require('nodemailer');
const { db } = require('../db/database');

function obtenerConfiguracionPublica() {
  const creds = obtenerCredencialesCompletas();

  return {
    host: creds.host,
    port: creds.port,
    secure: creds.secure,
    user: creds.user,
    tiene_pass: Boolean(creds.pass && creds.pass.trim() !== ''),
    remitente_nombre: creds.remitente_nombre
  };
}

function obtenerCredencialesCompletas() {
  const filas = db.prepare("SELECT clave, valor FROM configuracion_sistema WHERE clave LIKE 'smtp_%'").all();
  const mapa = {};
  for (const f of filas) mapa[f.clave] = f.valor;

  return {
    host: mapa.smtp_host || 'smtp.gmail.com',
    port: parseInt(mapa.smtp_port || '465', 10),
    secure: mapa.smtp_secure !== undefined ? mapa.smtp_secure === '1' : true,
    user: mapa.smtp_user || '',
    pass: mapa.smtp_pass || '',
    remitente_nombre: mapa.smtp_remitente_nombre || 'Servicios Escolares'
  };
}

function parsearPuertoValido(valor) {
  if (valor === undefined || valor === null) return null;
  const texto = valor.toString().trim();
  if (!/^\d+$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isInteger(numero) || numero < 1 || numero > 65535) return null;
  return numero;
}

function guardarConfiguracion({ host, port, secure, user, pass, remitente_nombre } = {}) {
  let puertoValidado = null;
  if (port !== undefined && port !== null) {
    puertoValidado = parsearPuertoValido(port);
    if (puertoValidado === null) {
      throw new Error('El puerto SMTP debe ser un número entero válido entre 1 y 65535.');
    }
  }

  const stmt = db.prepare(`
    INSERT INTO configuracion_sistema (clave, valor)
    VALUES (?, ?)
    ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor
  `);

  const tx = db.transaction(() => {
    if (host !== undefined && host !== null) stmt.run('smtp_host', host.toString().trim());
    if (puertoValidado !== null) stmt.run('smtp_port', String(puertoValidado));
    if (secure !== undefined && secure !== null) stmt.run('smtp_secure', secure ? '1' : '0');
    if (user !== undefined && user !== null) stmt.run('smtp_user', user.toString().trim());
    // Conserva la contraseña SMTP almacenada cuando llega vacía
    if (pass !== undefined && pass !== null && pass.toString().trim() !== '') {
      stmt.run('smtp_pass', pass.toString().trim());
    }
    if (remitente_nombre !== undefined && remitente_nombre !== null) {
      stmt.run('smtp_remitente_nombre', remitente_nombre.toString().trim());
    }
  });

  tx.immediate();
  return { success: true };
}

function crearTransporte(customConfig = null) {
  const creds = customConfig || obtenerCredencialesCompletas();
  if (!creds.user || !creds.pass) {
    const err = new Error('Faltan credenciales de correo (usuario o contraseña de aplicación no configurados).');
    err.status = 400;
    throw err;
  }

  return nodemailer.createTransport({
    host: creds.host,
    port: creds.port,
    secure: creds.secure,
    auth: {
      user: creds.user,
      pass: creds.pass
    }
  });
}

async function probarConexion(customConfig = null) {
  const almacenadas = obtenerCredencialesCompletas();
  let config = almacenadas;

  if (customConfig && typeof customConfig === 'object') {
    const hostCustom = customConfig.host !== undefined && customConfig.host !== null
      ? customConfig.host.toString().trim()
      : '';
    const puertoCustom = parsearPuertoValido(customConfig.port);
    const passCustom = customConfig.pass !== undefined && customConfig.pass !== null
      ? customConfig.pass.toString().trim()
      : '';
    const userCustom = customConfig.user !== undefined && customConfig.user !== null
      ? customConfig.user.toString().trim()
      : undefined;

    config = {
      ...almacenadas,
      ...customConfig,
      host: hostCustom !== '' ? hostCustom : almacenadas.host,
      port: puertoCustom !== null ? puertoCustom : almacenadas.port,
      secure: customConfig.secure !== undefined && customConfig.secure !== null
        ? Boolean(customConfig.secure)
        : almacenadas.secure,
      user: userCustom !== undefined ? userCustom : almacenadas.user,
      pass: passCustom !== '' ? passCustom : almacenadas.pass
    };
  }

  const transport = crearTransporte(config);
  try {
    await transport.verify();
    return { success: true, mensaje: 'Conexión SMTP establecida correctamente.' };
  } finally {
    transport.close();
  }
}

async function enviarCorreoIndividual({ para, asunto, texto, html = null } = {}) {
  if (!para || !asunto || !texto) {
    const err = new Error('Destinatario, asunto y mensaje son campos obligatorios.');
    err.status = 400;
    throw err;
  }

  const creds = obtenerCredencialesCompletas();
  const transport = crearTransporte(creds);

  const de = creds.remitente_nombre ? { name: creds.remitente_nombre, address: creds.user } : creds.user;

  const mailOptions = {
    from: de,
    to: para,
    subject: asunto,
    text: texto
  };

  if (html) mailOptions.html = html;

  try {
    const info = await transport.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } finally {
    transport.close();
  }
}

module.exports = {
  obtenerConfiguracionPublica,
  guardarConfiguracion,
  probarConexion,
  enviarCorreoIndividual
};
