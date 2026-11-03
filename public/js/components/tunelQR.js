const TunelQRComponent = {
  activo: false,
  intervaloPolling: null,
  consultandoPolling: false,
  _apagando: false,

  detenerPolling() {
    if (this.intervaloPolling) {
      clearInterval(this.intervaloPolling);
      this.intervaloPolling = null;
    }
    this.consultandoPolling = false;
  },

  async actualizarEstadoUI() {
    const resp = await API.tunel.getInfo();
    if (!resp.ok) return;

    this.activo = Boolean(resp.data.activo);
    const btn = document.getElementById('btn-tunel-toggle');
    const indicador = document.getElementById('indicador-tunel');
    const texto = document.getElementById('texto-tunel');

    if (this.activo) {
      btn.className = 'h-11 px-3.5 bg-[#DFF0E5] hover:bg-[#CDE6D6] text-[#164A2B] rounded-xl text-sm font-bold transition flex items-center gap-2 border border-[#3E7D56] shadow-sm whitespace-nowrap';
      indicador.className = 'w-2.5 h-2.5 rounded-full bg-[#1F633B] animate-pulse';
      texto.textContent = 'Túnel QR (Ver)';
    } else {
      btn.className = 'h-11 px-3.5 bg-[#F3F0E8] hover:bg-[#E8E3DA] text-[#1F2421] rounded-xl text-sm font-bold transition flex items-center gap-2 border border-[#CFC9BE] shadow-sm whitespace-nowrap';
      indicador.className = 'w-2.5 h-2.5 rounded-full bg-[#8A857C]';
      texto.textContent = 'Túnel QR';
    }
  },

  async toggle() {
    if (this.activo) {
      this.abrirModalQR();
    } else {
      const btn = document.getElementById('btn-tunel-toggle');
      btn.disabled = true;
      const textoBtn = document.getElementById('texto-tunel');
      textoBtn.textContent = 'Conectando...';

      const respActivar = await API.tunel.activar();
      if (!respActivar.ok) {
        btn.disabled = false;
        await this.actualizarEstadoUI();
        NotificacionesComponent.error(respActivar.data?.error || 'No se pudo activar el túnel.');
        return;
      }

      // Polling inteligente cada 500 ms con tolerancia de hasta 35 segundos
      this.detenerPolling();
      let reintentos = 0;
      const maxReintentos = 70;
      this.intervaloPolling = setInterval(async () => {
        if (this.consultandoPolling) return;
        this.consultandoPolling = true;
        try {
          reintentos++;
          const resp = await API.tunel.getInfo();

          if (resp.ok && resp.data.activo && resp.data.qrDataUrl) {
            this.detenerPolling();
            btn.disabled = false;
            await this.actualizarEstadoUI();
            this.abrirModalQR();
          } else if (reintentos >= maxReintentos) {
            this.detenerPolling();
            btn.disabled = false;
            await this.actualizarEstadoUI();
            NotificacionesComponent.advertencia('El túnel tardó más de lo habitual en negociar con Cloudflare. Verifique su conexión e intente nuevamente.');
          } else if (reintentos % 4 === 0) {
            const segs = Math.floor(reintentos / 2);
            textoBtn.textContent = `Conectando (${segs}s)...`;
          }
        } finally {
          this.consultandoPolling = false;
        }
      }, 500);
    }
  },

  async abrirModalQR() {
    const resp = await API.tunel.getInfo();
    if (!resp.ok) {
      NotificacionesComponent.error('Error al consultar estado del túnel.');
      return;
    }

    const info = resp.data;
    const contImg = document.getElementById('contenedor-qr-img');
    const cartelImg = document.getElementById('cartel-qr-img');
    const txtUrl = document.getElementById('texto-url-tunnel');

    if (info.activo && info.qrDataUrl) {
      contImg.innerHTML = `<img src="${info.qrDataUrl}" alt="QR Túnel" class="w-64 h-64 sm:w-72 sm:h-72 mx-auto border-2 border-[#CFC9BE] rounded-2xl p-3 shadow-sm bg-white">`;
      cartelImg.innerHTML = `<img src="${info.qrDataUrl}" alt="QR Cartel" style="width: 18cm; height: 18cm; display: block; margin: auto;">`;
      txtUrl.textContent = info.url;
    } else {
      contImg.innerHTML = '<p class="text-sm sm:text-base text-[#6B3B07] bg-[#FCEFC7] p-4 rounded-xl border border-[#C88A1E] font-semibold">Generando enlace seguro... Espere un momento e intente de nuevo.</p>';
      txtUrl.textContent = '';
    }

    ModalesComponent.abrir('modal-qr');
  },

  imprimirCartel() {
    window.print();
  },

  async apagarDesdeModal() {
    if (this._apagando) return;
    this._apagando = true;
    try {
      this.detenerPolling();
      await API.tunel.desactivar();
      ModalesComponent.cerrar('modal-qr');
      await this.actualizarEstadoUI();
    } finally {
      this._apagando = false;
    }
  }
};
