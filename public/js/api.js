const API = {
  getToken() {
    return localStorage.getItem('token_ventanilla') || null;
  },

  setToken(token) {
    if (token) {
      localStorage.setItem('token_ventanilla', token);
    } else {
      localStorage.removeItem('token_ventanilla');
    }
  },

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };

    const token = this.getToken();
    if (token) {
      headers['x-admin-token'] = token;
    }

    let url = endpoint;
    if (options.params) {
      const qs = new URLSearchParams(options.params).toString();
      if (qs) {
        url += (url.includes('?') ? '&' : '?') + qs;
      }
    }

    const config = {
      ...options,
      headers
    };

    if (config.body && typeof config.body === 'object') {
      config.body = JSON.stringify(config.body);
    }

    try {
      const resp = await fetch(url, config);
      const data = await resp.json().catch(() => ({}));
      return { ok: resp.ok, status: resp.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: { error: 'Error de conexión con el servidor local.' } };
    }
  },

  escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  auth: {
    _intervaloHeartbeat: null,
    _eventosHeartbeatRegistrados: false,
    getEstado: () => API.request('/api/auth/estado'),
    verificar: async () => {
      const token = API.getToken();
      if (!token) return false;
      const resp = await API.alumnos.getMetricas();
      return resp.ok;
    },
    setup: (password) => API.request('/api/auth/setup', { method: 'POST', body: { password } }),
    login: (password) => API.request('/api/auth/login', { method: 'POST', body: { password } }),
    cambiarPassword: (actualPassword, nuevaPassword) =>
      API.request('/api/auth/cambiar-password', { method: 'POST', body: { actualPassword, nuevaPassword } }),
    heartbeat: () => fetch('/api/admin/sistema/heartbeat', { method: 'POST' }).catch(() => {}),
    iniciarHeartbeat() {
      if (this._intervaloHeartbeat) clearInterval(this._intervaloHeartbeat);
      const emitirLatido = () => {
        API.auth.heartbeat();
      };

      emitirLatido();
      this._intervaloHeartbeat = setInterval(emitirLatido, 10000);

      if (!this._eventosHeartbeatRegistrados) {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') emitirLatido();
        });
        window.addEventListener('focus', emitirLatido);
        this._eventosHeartbeatRegistrados = true;
      }
    },
    detenerHeartbeat() {
      if (this._intervaloHeartbeat) {
        clearInterval(this._intervaloHeartbeat);
        this._intervaloHeartbeat = null;
      }
    },
    apagar: () => {
      const headers = {};
      const token = API.getToken();
      if (token) headers['x-admin-token'] = token;
      return fetch('/api/admin/sistema/apagar', { method: 'POST', headers, keepalive: true }).catch(() => {});
    }
  },

  catalogo: {
    getDocumentos: () => API.request('/api/admin/documentos'),
    getCarreras: () => API.request('/api/admin/carreras')
  },

  reportes: {
    getReportes: (params) => API.request('/api/admin/reportes', { params })
  },

  alumnos: {
    getMetricas: () => API.request('/api/admin/metricas'),
    listar: (params = {}) => API.request('/api/admin/alumnos', { params }),
    getDetalle: (id) => API.request(`/api/admin/alumnos/${id}`),
    registrarManual: (payload) => API.request('/api/admin/alumnos/manual', { method: 'POST', body: payload }),
    actualizarControl: (id, numero_control) =>
      API.request(`/api/admin/alumnos/${id}/control`, { method: 'PATCH', body: { numero_control } }),
    guardarRevision: (id, { documentos, observaciones }) =>
      API.request(`/api/admin/alumnos/${id}/revision`, { method: 'PUT', body: { documentos, observaciones } }),
    editarDatos: (id, payload) => API.request(`/api/admin/alumnos/${id}/datos`, { method: 'PUT', body: payload }),
    eliminar: (id) => API.request(`/api/admin/alumnos/${id}`, { method: 'DELETE' })
  },

  tunel: {
    getInfo: () => API.request('/api/admin/tunnel-info'),
    activar: () => API.request('/api/admin/tunnel/activar', { method: 'POST' }),
    desactivar: () => API.request('/api/admin/tunnel/desactivar', { method: 'POST' })
  },

  publico: {
    getCarreras: () => API.request('/api/public/carreras'),
    registrar: (payload) => API.request('/api/public/registro', { method: 'POST', body: payload })
  },

  correo: {
    getConfig: () => API.request('/api/admin/correo/config'),
    guardarConfig: (datos) => API.request('/api/admin/correo/config', { method: 'POST', body: datos }),
    probarConexion: (datos) => API.request('/api/admin/correo/probar', { method: 'POST', body: datos }),
    getDestinatarios: () => API.request('/api/admin/correo/destinatarios'),
    enviarUno: (datos) => API.request('/api/admin/correo/enviar-uno', { method: 'POST', body: datos })
  },

  control: {
    esValido(valor) {
      return /^[A-Z0-9]{8,10}$/.test(valor);
    },
    limpiarError(input) {
      input.classList.remove('celda-error');
      const errEl = input.closest('td')?.querySelector('.error-control-inline');
      if (errEl) {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    },
    mostrarError(input, mensaje) {
      input.classList.add('celda-error');
      const errEl = input.closest('td')?.querySelector('.error-control-inline');
      if (errEl) {
        errEl.textContent = mensaje;
        errEl.classList.remove('hidden');
      }
    },
    async manejarTeclado(event, input, attrIndice, guardarFn) {
      const index = parseInt(input.getAttribute(attrIndice), 10);

      if (event.key === 'Enter') {
        event.preventDefault();
        const ok = await guardarFn(input);
        if (!ok) {
          input.focus();
          input.select();
          return;
        }
        const siguiente = document.querySelector(`input[${attrIndice}="${index + 1}"]`);
        if (siguiente) {
          siguiente.focus();
          siguiente.select();
        } else {
          input.blur();
        }
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        const siguiente = document.querySelector(`input[${attrIndice}="${index + 1}"]`);
        if (siguiente) {
          siguiente.focus();
          siguiente.select();
        } else {
          input.blur();
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const anterior = document.querySelector(`input[${attrIndice}="${index - 1}"]`);
        if (anterior) {
          anterior.focus();
          anterior.select();
        }
      }
    }
  }
};
