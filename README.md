# Control de Documentos de Nuevo Ingreso

Aplicación web local y portable para Windows orientada a gestionar el registro de aspirantes, la revisión física de expedientes, la exportación de reportes en PDF y el envío de notificaciones por correo en un departamento de Servicios Escolares.

## Problema que resuelve

En los procesos presenciales de nuevo ingreso, la captura manual de datos en hojas de cálculo genera duplicados, filas lentas en ventanilla y seguimiento manual de documentos faltantes. Este sistema permite que los aspirantes se registren desde su celular mediante un código QR temporal, mientras el personal revisa los 9 documentos oficiales en ventanilla, captura números de control en línea, genera reportes imprimibles y notifica por correo a quienes tienen expediente incompleto.

## Tecnologías

- **Backend**: Node.js, Express 5, CommonJS.
- **Base de datos**: SQLite3 mediante `better-sqlite3` en modo WAL.
- **Frontend**: HTML5, Vanilla JS modular y Tailwind CSS 3.4 compilado localmente en `public/css/app.css` sin dependencias CDN.
- **Seguridad y utilidades**: `bcryptjs`, `express-rate-limit`, `nodemailer`, `qrcode`.
- **Automatización en Windows**: VBScript en `iniciar_sistema.vbs` y soporte opcional para Cloudflare Tunnel con `bin/cloudflared.exe`.

## Funcionalidades principales

- **Registro móvil y manual**: Formulario público accesible por QR a través de un túnel temporal bajo demanda, o registro manual en ventanilla con control de homónimos.
- **Revisión física de expedientes**: Evaluación de 9 documentos oficiales con regla condicional para *Aclaración de periodo* (`aplica` / `no aplica`), observaciones y cálculo automático del estatus (`Pendiente`, `Incompleto`, `Completo`).
- **Panel de ventanilla**: Captura en línea del número de control con navegación por teclado, filtros combinados, ordenamiento por estatus, métricas en tiempo real y paginación de 35 registros con estado persistido en `sessionStorage`.
- **Reportes en PDF**: Vista filtrada que excluye expedientes pendientes y exporta en formato carta horizontal mediante `@media print`.
- **Notificaciones SMTP**: Envío individual o masivo secuencial con sustitución de `{LISTA_DOCUMENTOS}`, panel de alumnos omitidos sin número de control con captura rápida en línea y reintento de envíos fallidos.

## Decisiones técnicas relevantes

- **Doble instancia Express aislada**: `src/server.js` levanta `adminApp` en `127.0.0.1:3000` y `publicApp` en `127.0.0.1:3001`. La instancia pública no monta `express.static` global; solo expone el formulario del aspirante, sus 3 activos necesarios y 2 endpoints públicos, evitando exponer el panel administrativo a través del túnel.
- **Integridad y concurrencia en SQLite**: Se configuró `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`, transacciones `.immediate` en operaciones multitable y `wal_checkpoint(TRUNCATE)` al apagar el servidor.
- **Seguridad local**: Contraseña maestra almacenada con `bcryptjs`, límite de intentos con `express-rate-limit`, tokens de sesión con `crypto.randomBytes`, escape HTML centralizado en `public/js/api.js` y verificación TLS en el transporte SMTP.
- **Ciclo de vida sin consola**: `iniciar_sistema.vbs` limpia procesos previos en los puertos 3000 y 3001, arranca Node.js oculto y realiza sondeo HTTP hasta recibir respuesta antes de abrir el navegador. El servidor se apaga de forma segura al pulsar *Apagar y Salir* o tras 5 minutos sin latido del navegador.
- **Operación 100 % offline**: Tailwind CSS está compilado localmente en `public/css/app.css` para no depender de conexión a internet ni de CDNs en ventanilla.

## Instalación y ejecución local

Este proyecto no requiere archivo `.env` ni variables de entorno. La base de datos `ingreso.db`, la contraseña maestra y la configuración SMTP se crean y gestionan localmente desde la interfaz.

1. Clonar el repositorio e instalar dependencias:
   ```bash
   git clone https://github.com/Matrix90213/control-documentos-ingreso.git
   cd control-documentos-ingreso
   npm install
   ```
2. Iniciar el servidor:
   ```bash
   npm start
   ```
   En Windows también se puede ejecutar `iniciar_sistema.vbs` para arrancar sin ventana de consola. Para usar el túnel QR público, colocar `cloudflared.exe` dentro de `bin/`.
3. Abrir `http://127.0.0.1:3000` en el navegador y definir la contraseña maestra en el primer arranque.
4. Para restablecer la contraseña maestra desde consola:
   ```bash
   npm run reset-password
   ```

## Capturas de pantalla

> Pendiente agregar capturas en `assets/` o mediante enlaces de GitHub.

- Panel de ventanilla y captura en línea: `![Ventanilla](assets/ventanilla.png)`
- Modal de revisión física de documentos: `![Revisión](assets/revision.png)`
- Módulo de reportes y exportación PDF: `![Reportes](assets/reportes.png)`
- Envío de notificaciones por correo: `![Correos](assets/correo.png)`
- Formulario móvil para aspirantes: `![Registro móvil](assets/alumno.png)`
