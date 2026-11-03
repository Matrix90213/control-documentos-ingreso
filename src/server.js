const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { spawn } = require('child_process');
const QRCode = require('qrcode');
const rateLimit = require('express-rate-limit');

const { cerrarBaseDatos } = require('./db/database');
const { CARRERAS, DOCUMENTOS_OFICIALES } = require('./constants/catalogos');
const alumnosService = require('./services/alumnosService');
const authService = require('./services/authService');
const correoService = require('./services/correoService');

const PUERTO_ADMIN = 3000;
const PUERTO_PUBLICO = 3001;

let procesoTunnel = null;
let urlTunnelActiva = null;
let qrTunnelDataUrl = null;
let servidorPublicoInstancia = null;
let iniciandoServidorPublico = false;
let servidorAdminInstancia = null;

// Apagado automático si no se recibe Heartbeat por más de 5 minutos
const TIEMPO_LIMITE_INACTIVIDAD_MS = 5 * 60 * 1000;
let ultimoLatido = Date.now();
let cerrandoServidor = false;

const intervaloHeartbeat = setInterval(() => {
  if (Date.now() - ultimoLatido > TIEMPO_LIMITE_INACTIVIDAD_MS) {
    console.log('[AUTO-APAGADO] Ventana de navegador inactiva o cerrada por más de 5 minutos. Apagando servidor...');
    cerrarServidorLimpio();
  }
}, 15000);

function manejarErrorJson(err, _req, res, _next) {
  if (res.headersSent) return _next(err);
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err))) {
    return res.status(400).json({ error: 'Solicitud JSON inválida.' });
  }
  console.error('[HTTP ERROR]', err && err.message ? err.message : err);
  return res.status(500).json({ error: 'Error interno del servidor.' });
}

const publicApp = express();

publicApp.use(express.json({ limit: '15kb' }));
publicApp.use(express.urlencoded({ extended: true, limit: '15kb' }));

// Aislamiento del puerto 3001: sin express.static global, solo expone recursos del formulario móvil
publicApp.get('/css/app.css', (_req, res) => res.sendFile(path.resolve(__dirname, '../public/css/app.css')));
publicApp.get('/js/api.js', (_req, res) => res.sendFile(path.resolve(__dirname, '../public/js/api.js')));
publicApp.get('/js/alumno.js', (_req, res) => res.sendFile(path.resolve(__dirname, '../public/js/alumno.js')));

// Rate limit de 15 req/min por cliente usando cf-connecting-ip detrás del túnel
const rateLimiterPublico = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  keyGenerator: (req) => {
    return req.headers['cf-connecting-ip'] || req.ip || '127.0.0.1';
  },
  message: { error: 'Demasiadas solicitudes. Por favor espere un momento.' }
});

publicApp.get('/api/public/carreras', (_req, res) => {
  res.json({ carreras: CARRERAS });
});

publicApp.post('/api/public/registro', rateLimiterPublico, (req, res) => {
  try {
    const { nombres, apellido_paterno, apellido_materno, carrera_id } = req.body || {};
    const resultado = alumnosService.registrarDesdeMovil({
      nombres,
      apellido_paterno,
      apellido_materno,
      carrera_id
    });
    return res.status(201).json({ success: true, alumno: resultado });
  } catch (err) {
    if (err.codigo === 'DUPLICATE_RECORD') {
      return res.status(409).json({ error: err.message, duplicado: true });
    }
    return res.status(400).json({ error: err.message });
  }
});

publicApp.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/css') && !req.path.startsWith('/js')) {
    return res.sendFile(path.resolve(__dirname, '../public/alumno.html'));
  }
  next();
});

publicApp.use(manejarErrorJson);

const adminApp = express();

adminApp.use(express.json({ limit: '50kb' }));
adminApp.use(express.urlencoded({ extended: true, limit: '50kb' }));
adminApp.use(express.static(path.resolve(__dirname, '../public')));

const sesionesActivas = new Set();

const rateLimiterAuth = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  message: { error: 'Demasiados intentos. Por favor espere un momento.' }
});

function requerirAutenticacion(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (!token || !sesionesActivas.has(token)) {
    return res.status(401).json({ error: 'No autorizado. Inicie sesión.' });
  }
  next();
}

adminApp.get('/api/auth/estado', (_req, res) => {
  res.json({ configurado: authService.existePasswordConfigurado() });
});

adminApp.post('/api/auth/setup', rateLimiterAuth, (req, res) => {
  if (authService.existePasswordConfigurado()) {
    return res.status(400).json({ error: 'La contraseña maestra ya fue configurada.' });
  }
  const { password } = req.body || {};
  try {
    authService.establecerPassword(password);
    return res.json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

adminApp.post('/api/auth/login', rateLimiterAuth, (req, res) => {
  const { password } = req.body || {};
  if (!authService.verificarPassword(password || '')) {
    return res.status(401).json({ error: 'Contraseña incorrecta.' });
  }
  if (sesionesActivas.size >= 50) {
    const tokenMasAntiguo = sesionesActivas.values().next().value;
    if (tokenMasAntiguo) sesionesActivas.delete(tokenMasAntiguo);
  }
  const tokenSesion = crypto.randomBytes(24).toString('hex');
  sesionesActivas.add(tokenSesion);
  res.json({ success: true, token: tokenSesion });
});

adminApp.post('/api/auth/cambiar-password', rateLimiterAuth, requerirAutenticacion, (req, res) => {
  const { actualPassword, nuevaPassword } = req.body || {};
  if (!authService.verificarPassword(actualPassword || '')) {
    return res.status(400).json({ error: 'La contraseña actual no es válida.' });
  }
  try {
    authService.establecerPassword(nuevaPassword);
    const tokenActual = req.headers['x-admin-token'];
    sesionesActivas.clear();
    if (tokenActual) sesionesActivas.add(tokenActual);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.get('/api/admin/metricas', requerirAutenticacion, (_req, res) => {
  try {
    res.json(alumnosService.obtenerMetricas());
  } catch (err) {
    res.status(500).json({ error: 'Error interno al procesar la consulta.' });
  }
});

adminApp.get('/api/admin/carreras', requerirAutenticacion, (_req, res) => {
  res.json({ carreras: CARRERAS });
});

adminApp.get('/api/admin/documentos', requerirAutenticacion, (_req, res) => {
  res.json({ documentos: DOCUMENTOS_OFICIALES });
});

adminApp.get('/api/admin/alumnos', requerirAutenticacion, (req, res) => {
  try {
    const alumnos = alumnosService.listarAlumnos(req.query);
    res.json({ alumnos });
  } catch (err) {
    res.status(500).json({ error: 'Error interno al procesar la consulta.' });
  }
});

adminApp.get('/api/admin/reportes', requerirAutenticacion, (req, res) => {
  try {
    const alumnos = alumnosService.obtenerReporteExpedientes(req.query);
    res.json({ alumnos });
  } catch (err) {
    res.status(500).json({ error: 'Error interno al procesar la consulta.' });
  }
});

adminApp.get('/api/admin/alumnos/:id', requerirAutenticacion, (req, res) => {
  try {
    const detalle = alumnosService.obtenerDetalleAlumno(req.params.id);
    if (!detalle) return res.status(404).json({ error: 'Alumno no encontrado.' });
    res.json(detalle);
  } catch (err) {
    res.status(500).json({ error: 'Error interno al procesar la consulta.' });
  }
});

adminApp.post('/api/admin/alumnos/manual', requerirAutenticacion, (req, res) => {
  try {
    const nuevo = alumnosService.registrarManualVentanilla(req.body || {});
    res.status(201).json({ success: true, alumnoId: nuevo.id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.patch('/api/admin/alumnos/:id/control', requerirAutenticacion, (req, res) => {
  try {
    const { numero_control } = req.body || {};
    const resultado = alumnosService.actualizarNumeroControl(req.params.id, numero_control);
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.put('/api/admin/alumnos/:id/revision', requerirAutenticacion, (req, res) => {
  try {
    const { documentos, observaciones } = req.body || {};
    const resultado = alumnosService.guardarRevisionDocumentos(req.params.id, { documentos, observaciones });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.put('/api/admin/alumnos/:id/datos', requerirAutenticacion, (req, res) => {
  try {
    const resultado = alumnosService.editarDatosGenerales(req.params.id, req.body || {});
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.delete('/api/admin/alumnos/:id', requerirAutenticacion, (req, res) => {
  try {
    const resultado = alumnosService.eliminarAlumno(req.params.id);
    if (!resultado.success) {
      return res.status(404).json({ error: 'Alumno no encontrado.' });
    }
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ error: 'Error interno al procesar la consulta.' });
  }
});

adminApp.get('/api/admin/tunnel-info', requerirAutenticacion, (_req, res) => {
  res.json({
    activo: Boolean(procesoTunnel && urlTunnelActiva && qrTunnelDataUrl),
    url: urlTunnelActiva,
    qrDataUrl: qrTunnelDataUrl
  });
});

adminApp.post('/api/admin/tunnel/activar', requerirAutenticacion, (_req, res) => {
  if (Boolean(procesoTunnel && urlTunnelActiva && qrTunnelDataUrl)) {
    return res.json({ success: true, url: urlTunnelActiva, qrDataUrl: qrTunnelDataUrl });
  }
  encenderTunelPublico();
  res.json({ success: true, mensaje: 'Activando túnel...' });
});

adminApp.post('/api/admin/tunnel/desactivar', requerirAutenticacion, (_req, res) => {
  apagarTunelPublico();
  res.json({ success: true, mensaje: 'Túnel apagado.' });
});

adminApp.post('/api/admin/sistema/heartbeat', (_req, res) => {
  ultimoLatido = Date.now();
  res.json({ ok: true });
});

adminApp.post('/api/admin/sistema/apagar', requerirAutenticacion, (_req, res) => {
  res.json({ success: true, mensaje: 'Apagando sistema de forma segura...' });
  setTimeout(() => {
    cerrarServidorLimpio();
  }, 300);
});

adminApp.get('/api/admin/correo/config', requerirAutenticacion, (_req, res) => {
  try {
    const config = correoService.obtenerConfiguracionPublica();
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

adminApp.post('/api/admin/correo/config', requerirAutenticacion, (req, res) => {
  try {
    const resultado = correoService.guardarConfiguracion(req.body || {});
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.post('/api/admin/correo/probar', requerirAutenticacion, async (req, res) => {
  try {
    const resultado = await correoService.probarConexion(req.body || {});
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminApp.get('/api/admin/correo/destinatarios', requerirAutenticacion, (_req, res) => {
  try {
    const data = alumnosService.obtenerDestinatariosNotificacion();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

adminApp.post('/api/admin/correo/enviar-uno', requerirAutenticacion, async (req, res) => {
  try {
    const { para, asunto, texto, html } = req.body || {};
    const resultado = await correoService.enviarCorreoIndividual({ para, asunto, texto, html });
    res.json(resultado);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

adminApp.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.resolve(__dirname, '../public/ventanilla.html'));
  }
  next();
});

adminApp.use(manejarErrorJson);

servidorAdminInstancia = adminApp.listen(PUERTO_ADMIN, '127.0.0.1', () => {
  console.log(`[VENTANILLA] Servidor local listo en http://127.0.0.1:${PUERTO_ADMIN}`);
});

function encenderTunelPublico() {
  if (iniciandoServidorPublico) return;
  if (!servidorPublicoInstancia) {
    iniciandoServidorPublico = true;
    const servidorActual = publicApp.listen(PUERTO_PUBLICO, '127.0.0.1', () => {
      iniciandoServidorPublico = false;
      if (servidorPublicoInstancia !== servidorActual) return;
      console.log(`[PUBLICO] Servidor para túnel escuchando en http://127.0.0.1:${PUERTO_PUBLICO}`);
      iniciarCloudflareTunnel();
    });
    servidorPublicoInstancia = servidorActual;
    servidorPublicoInstancia.on('error', (err) => {
      iniciandoServidorPublico = false;
      console.error('[PUBLICO] Error en servidor del puerto 3001:', err.message);
      if (servidorPublicoInstancia === servidorActual) {
        servidorPublicoInstancia = null;
      }
    });
  } else if (!procesoTunnel) {
    iniciarCloudflareTunnel();
  }
}

function apagarTunelPublico() {
  iniciandoServidorPublico = false;
  if (procesoTunnel) {
    try { 
      procesoTunnel.kill('SIGTERM'); 
    } catch (e) {}
    procesoTunnel = null;
  }
  urlTunnelActiva = null;
  qrTunnelDataUrl = null;

  if (servidorPublicoInstancia) {
    servidorPublicoInstancia.close(() => {
      console.log('[PUBLICO] Servidor del puerto 3001 cerrado.');
    });
    servidorPublicoInstancia = null;
  }
}

function iniciarCloudflareTunnel() {
  const rutaBinario = path.resolve(__dirname, '../bin/cloudflared.exe');

  if (procesoTunnel) {
    try { procesoTunnel.kill('SIGTERM'); } catch (e) {}
    procesoTunnel = null;
  }
  urlTunnelActiva = null;
  qrTunnelDataUrl = null;

  try {
    const procesoActual = spawn(rutaBinario, ['tunnel', '--url', `http://127.0.0.1:${PUERTO_PUBLICO}`]);
    procesoTunnel = procesoActual;

    procesoActual.stderr.on('data', async (data) => {
      if (procesoTunnel !== procesoActual) return;
      const salida = data.toString();
      const match = salida.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match && !urlTunnelActiva) {
        const urlDetectada = match[0];
        urlTunnelActiva = urlDetectada;
        console.log(`[TUNEL ACTIVO] URL para alumnos: ${urlTunnelActiva}`);
        try {
          const qrGenerado = await QRCode.toDataURL(urlDetectada, { width: 400, margin: 2 });
          if (procesoTunnel === procesoActual) {
            qrTunnelDataUrl = qrGenerado;
            console.log('[QR GENERADO] Listo para proyectar e imprimir.');
          }
        } catch (qrErr) {
          console.error('Error generando QR:', qrErr);
        }
      }
    });

    procesoActual.on('error', (err) => {
      console.error('[TUNEL] Error en proceso cloudflared:', err.message);
      if (procesoTunnel === procesoActual) {
        procesoTunnel = null;
        urlTunnelActiva = null;
        qrTunnelDataUrl = null;
      }
    });

    procesoActual.on('close', (codigo) => {
      console.log(`[TUNEL] Proceso cerrado con código ${codigo}`);
      if (procesoTunnel === procesoActual) {
        procesoTunnel = null;
        urlTunnelActiva = null;
        qrTunnelDataUrl = null;
      }
    });
  } catch (err) {
    console.error('No se pudo iniciar cloudflared:', err.message);
  }
}

function cerrarServidorLimpio() {
  if (cerrandoServidor) return;
  cerrandoServidor = true;
  clearInterval(intervaloHeartbeat);
  console.log('\nCerrando sistema de forma segura...');
  apagarTunelPublico();
  if (servidorAdminInstancia) {
    try {
      servidorAdminInstancia.close();
    } catch (e) {}
    servidorAdminInstancia = null;
  }
  cerrarBaseDatos();
  process.exit(0);
}

process.on('SIGINT', cerrarServidorLimpio);
process.on('SIGTERM', cerrarServidorLimpio);
process.on('SIGHUP', cerrarServidorLimpio);
