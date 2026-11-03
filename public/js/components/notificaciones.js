const NotificacionesComponent = {
  contenedorId: 'toast-container',

  obtenerContenedor() {
    let cont = document.getElementById(this.contenedorId);
    if (!cont) {
      cont = document.createElement('div');
      cont.id = this.contenedorId;
      cont.className = 'fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full px-4 pointer-events-none select-none';
      document.body.appendChild(cont);
    }
    return cont;
  },

  escape(texto) {
    return API.escapeHTML(texto);
  },

  mostrar(mensaje, tipo = 'info', duracion = 4000) {
    const contenedor = this.obtenerContenedor();
    const toast = document.createElement('div');

    let estilosTipo = 'bg-[#1F2421] text-[#FAF8F4] border-[#4A4E4B]';
    let tituloTipo = 'Notificación';

    if (tipo === 'exito') {
      estilosTipo = 'bg-[#DFF0E5] text-[#164A2B] border-[#3E7D56] shadow-sm';
      tituloTipo = 'Éxito';
    } else if (tipo === 'error') {
      estilosTipo = 'bg-[#FBE8E8] text-[#7A1F1F] border-[#C96B6B] shadow-sm';
      tituloTipo = 'Error';
    } else if (tipo === 'advertencia') {
      estilosTipo = 'bg-[#FCEFC7] text-[#6B3B07] border-[#C88A1E] shadow-sm';
      tituloTipo = 'Aviso';
    } else if (tipo === 'info') {
      estilosTipo = 'bg-[#EFECE5] text-[#102C3B] border-[#1E4E68] shadow-sm';
      tituloTipo = 'Información';
    }

    toast.className = `pointer-events-auto flex items-start justify-between gap-3 p-3.5 rounded-xl border-2 shadow-lg transition-all duration-300 transform translate-y-0 opacity-100 ${estilosTipo}`;
    toast.innerHTML = `
      <div class="flex-1 min-w-0">
        <span class="block text-xs font-black uppercase tracking-wider mb-0.5 opacity-80">${tituloTipo}</span>
        <p class="text-xs sm:text-sm font-bold leading-snug break-words">${this.escape(mensaje)}</p>
      </div>
      <button type="button" aria-label="Cerrar" class="w-6 h-6 flex items-center justify-center rounded-lg opacity-60 hover:opacity-100 transition cursor-pointer shrink-0 font-black text-sm">
        ✕
      </button>
    `;

    const btnCerrar = toast.querySelector('button');
    let temporizador = null;

    const removerToast = () => {
      if (temporizador) clearTimeout(temporizador);
      toast.classList.remove('opacity-100', 'translate-y-0');
      toast.classList.add('opacity-0', '-translate-y-2');
      setTimeout(() => {
        if (toast.parentElement) {
          toast.parentElement.removeChild(toast);
        }
      }, 300);
    };

    btnCerrar.addEventListener('click', removerToast);

    if (duracion > 0) {
      temporizador = setTimeout(removerToast, duracion);
    }

    contenedor.appendChild(toast);
  },

  exito(mensaje, duracion = 3500) {
    this.mostrar(mensaje, 'exito', duracion);
  },

  error(mensaje, duracion = 4500) {
    this.mostrar(mensaje, 'error', duracion);
  },

  advertencia(mensaje, duracion = 4000) {
    this.mostrar(mensaje, 'advertencia', duracion);
  },

  info(mensaje, duracion = 3500) {
    this.mostrar(mensaje, 'info', duracion);
  }
};
