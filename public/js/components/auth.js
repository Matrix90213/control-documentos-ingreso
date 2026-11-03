const AuthComponent = {
  esSetup: false,

  async inicializar(onLoginExitoso) {
    API.auth.iniciarHeartbeat();

    const token = API.getToken();
    if (token) {
      const resp = await API.alumnos.getMetricas();
      if (resp.ok) {
        document.getElementById('modal-login').classList.remove('activo');
        onLoginExitoso();
        return;
      }
    }
    this.mostrarModalLogin();
  },

  async mostrarModalLogin() {
    const resp = await API.auth.getEstado();
    this.esSetup = Boolean(resp.ok && !resp.data.configurado);
    if (this.esSetup) {
      document.getElementById('login-titulo').textContent = 'Definir Contraseña Maestra';
      document.getElementById('login-subtitulo').textContent = 'Primer arranque: defina la contraseña que usará el personal';
      document.getElementById('btn-login-submit').textContent = 'Guardar Contraseña';
    }
    document.getElementById('modal-login').classList.add('activo');
  },

  async procesarLogin(onLoginExitoso) {
    const btnSubmit = document.getElementById('btn-login-submit');
    if (btnSubmit && btnSubmit.disabled) return;
    if (btnSubmit) btnSubmit.disabled = true;

    try {
      const pass = document.getElementById('input-password').value.trim();
      const errBox = document.getElementById('login-error');
      errBox.classList.add('hidden');

      const resp = this.esSetup ? await API.auth.setup(pass) : await API.auth.login(pass);

      if (resp.ok) {
        if (this.esSetup) {
          NotificacionesComponent.exito('Contraseña maestra configurada. Ahora inicie sesión.');
          setTimeout(() => location.reload(), 1200);
        } else {
          API.setToken(resp.data.token);
          document.getElementById('modal-login').classList.remove('activo');
          onLoginExitoso();
        }
      } else {
        errBox.textContent = resp.data.error || 'Credenciales inválidas.';
        errBox.classList.remove('hidden');
      }
    } finally {
      if (btnSubmit) btnSubmit.disabled = false;
    }
  },

  async cambiarPassword() {
    const btnSubmit = document.querySelector('#modal-password button[type="submit"]');
    if (btnSubmit && btnSubmit.disabled) return;
    if (btnSubmit) btnSubmit.disabled = true;

    try {
      const actual = document.getElementById('pass-actual').value;
      const nueva = document.getElementById('pass-nueva').value;

      const resp = await API.auth.cambiarPassword(actual, nueva);
      if (resp.ok) {
        document.getElementById('pass-actual').value = '';
        document.getElementById('pass-nueva').value = '';
        NotificacionesComponent.exito('Contraseña actualizada con éxito.');
        ModalesComponent.cerrar('modal-password');
      } else {
        NotificacionesComponent.error(resp.data.error || 'Error al cambiar contraseña.');
      }
    } finally {
      if (btnSubmit) btnSubmit.disabled = false;
    }
  }
};
