window.NavAdminComponent = {
  renderizar() {
    const root = document.getElementById('nav-admin-root');
    if (!root) return;
    if (root.dataset.renderizado === '1') return;

    const paginaActiva = root.getAttribute('data-pagina') || '';
    const enlaces = [
      { id: 'ventanilla', etiqueta: 'Alumnos', href: '/ventanilla.html' },
      { id: 'reportes', etiqueta: 'Reportes', href: '/reportes.html' },
      { id: 'correo', etiqueta: 'Correos', href: '/correo.html' }
    ];

    const claseBase = 'h-10 px-4 rounded-xl text-sm font-black transition flex items-center whitespace-nowrap';
    const claseActiva = 'bg-[#1E4E68] text-[#FAF8F4] shadow-sm';
    const claseInactiva = 'bg-[#F3F0E8] hover:bg-[#E8E3DA] text-[#1F2421] border border-[#BEB7A9]';

    const htmlEnlaces = enlaces.map((enlace) => {
      const esActiva = paginaActiva === enlace.id;
      const clases = `${claseBase} ${esActiva ? claseActiva : claseInactiva}`;
      if (esActiva) {
        return `<span class="${clases} cursor-default select-none" aria-current="page">${enlace.etiqueta}</span>`;
      }
      return `<a href="${enlace.href}" class="${clases}">${enlace.etiqueta}</a>`;
    }).join('');

    root.innerHTML = `
      <div class="max-w-[98%] mx-auto px-2 sm:px-4 py-2 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 overflow-x-auto">
          ${htmlEnlaces}
        </div>
        <button type="button" onclick="NavAdminComponent.apagarYSalir()"
          class="h-10 px-4 bg-[#F3F0E8] hover:bg-[#9E2F2F] active:bg-[#7F2323] text-[#9E2F2F] hover:text-[#FAF8F4] border-2 border-[#9E2F2F] rounded-xl text-sm font-black transition shadow-sm whitespace-nowrap cursor-pointer shrink-0">
          Apagar y Salir
        </button>
      </div>
    `;
    root.dataset.renderizado = '1';
  },

  apagarYSalir() {
    if (window.API && API.auth && API.auth.detenerHeartbeat) API.auth.detenerHeartbeat();

    API.auth.apagar();

    try {
      window.open('', '_self');
      window.close();
    } catch (e) {}

    document.body.innerHTML = `
      <div class="min-h-screen flex items-center justify-center bg-[#DDD7CA] text-[#1F2421] p-4 sm:p-8 text-center font-sans">
        <div class="w-full max-w-2xl bg-[#F3F0E8] p-8 sm:p-14 rounded-3xl border-2 border-[#BEB7A9] shadow-xl">
          <div class="w-16 h-16 sm:w-20 sm:h-20 bg-[#DFF0E5] text-[#164A2B] border border-[#3E7D56] rounded-2xl flex items-center justify-center mx-auto mb-5 text-3xl sm:text-4xl font-black">
            ✓
          </div>
          <h2 class="text-2xl sm:text-4xl font-black text-[#1F2421] mb-3 tracking-tight">Sistema Apagado con Éxito</h2>
          <p class="text-base sm:text-xl text-[#4A4E4B] mb-6 leading-relaxed font-medium">Los datos han sido consolidados de forma segura en disco.</p>
          <div class="inline-block bg-[#EFECE5] px-6 py-3.5 rounded-xl border border-[#CFC9BE]">
            <p class="text-sm sm:text-base font-bold text-[#1F2421]">Cierre esta ventana en la X del navegador.</p>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      try {
        window.open('', '_self');
        window.close();
      } catch (e) {}
    }, 200);
  }
};

window.NavAdminComponent.renderizar();

document.addEventListener('DOMContentLoaded', () => {
  window.NavAdminComponent.renderizar();
});
