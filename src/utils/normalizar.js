// Normaliza sin acentos preservando la letra Ñ y colapsando espacios
function normalizarNombre(nombres, paterno, materno) {
  const parteMaterno = (materno || '').trim();
  const cadenaCompleta = `${nombres.trim()} ${paterno.trim()} ${parteMaterno}`.trim().toUpperCase();

  return cadenaCompleta
    .replace(/Ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'Ñ')
    .replace(/\s+/g, ' ');
}

function formatearTextoMayusculas(texto) {
  if (!texto) return '';
  return texto.trim().toUpperCase().replace(/\s+/g, ' ');
}

function validarNumeroControl(numeroControl) {
  if (!numeroControl || numeroControl.trim() === '') return true;
  return /^[A-Z0-9]{8,10}$/i.test(numeroControl.trim());
}

module.exports = {
  normalizarNombre,
  formatearTextoMayusculas,
  validarNumeroControl
};
