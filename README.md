# Sistema de Control de Documentos de Nuevo Ingreso

Sistema web local y portable para Windows diseñado para gestionar el registro de aspirantes, la revisión física de expedientes, la generación de reportes en PDF y el envío de notificaciones por correo institucional.

## Stack Técnico

- **Backend**: Node.js, Express 5, CommonJS.
- **Base de datos**: SQLite3 síncrono mediante `better-sqlite3` en modo WAL.
- **Frontend**: HTML5, Vanilla JS modular y Tailwind CSS 3.4 compilado localmente en `public/css/app.css` sin dependencias CDN.
- **Seguridad y red**: `bcryptjs`, `express-rate-limit`, `nodemailer`, `qrcode` y soporte para Cloudflare Tunnel portable bajo demanda.

## Arquitectura

- **Aislamiento de red**: Doble instancia Express en `src/server.js`. El panel administrativo opera únicamente en `127.0.0.1:3000` y la superficie pública móvil en `127.0.0.1:3001` sin archivos estáticos globales, exponiendo solo el formulario de registro de aspirantes.
- **Persistencia**: Esquema relacional en `src/db/database.js` con `journal_mode = WAL`, `foreign_keys = ON`, transacciones inmediatas en operaciones multitable y consolidación con `wal_checkpoint(TRUNCATE)` al cerrar.
- **Lógica modular**: Servicios en `src/services/` (`alumnosService.js`, `authService.js`, `correoService.js`), catálogos inmutables en `src/constants/catalogos.js` y normalización de texto en `src/utils/normalizar.js`.
- **Interfaz**: Vistas `ventanilla.html`, `alumno.html`, `reportes.html` y `correo.html` con componentes desacoplados en `public/js/components/`.
- **Arranque local**: Lanzador silencioso `iniciar_sistema.vbs` con limpieza preventiva de puertos, sondeo HTTP activo y apagado automático por ausencia de latido tras 5 minutos.

## Funcionalidades Principales

1. Registro de aspirantes desde dispositivo móvil por código QR con túnel temporal o captura manual en ventanilla con control de homónimos.
2. Revisión física de expedientes sobre 9 documentos oficiales con evaluación condicional de Aclaración de periodo, observaciones y captura en línea del número de control.
3. Panel de ventanilla con filtros combinados, ordenamiento por estado, métricas en tiempo real y paginación de 35 registros.
4. Reportes filtrados con exclusión automática de expedientes pendientes y exportación a PDF en formato carta horizontal.
5. Envío individual o masivo secuencial de notificaciones por correo SMTP con plantilla dinámica, panel de omitidos sin número de control y reintento de fallidos.

## Instalación y Uso Local

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Iniciar el servidor:
   ```bash
   npm start
   ```
   O en Windows, ejecutar `iniciar_sistema.vbs` (requiere `node` en el PATH o binario portable en `bin/node.exe`, y `bin/cloudflared.exe` para el túnel QR bajo demanda).
3. Abrir `http://127.0.0.1:3000` en el navegador. En el primer arranque se solicita definir la contraseña maestra.
4. Para restablecer la contraseña maestra desde consola:
   ```bash
   npm run reset-password
   ```
