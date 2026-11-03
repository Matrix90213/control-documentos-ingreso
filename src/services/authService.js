const bcrypt = require('bcryptjs');
const { db } = require('../db/database');

const CLAVE_PASSWORD = 'password_hash';

function existePasswordConfigurado() {
  const fila = db.prepare('SELECT valor FROM configuracion_sistema WHERE clave = ?').get(CLAVE_PASSWORD);
  return Boolean(fila && fila.valor);
}

function establecerPassword(nuevaPassword) {
  if (typeof nuevaPassword !== 'string' || nuevaPassword.trim().length < 4 || nuevaPassword.trim().length > 72) {
    throw new Error('La contraseña debe tener entre 4 y 72 caracteres.');
  }
  const hash = bcrypt.hashSync(nuevaPassword.trim(), 10);
  db.prepare(`
    INSERT INTO configuracion_sistema (clave, valor)
    VALUES (?, ?)
    ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor
  `).run(CLAVE_PASSWORD, hash);
  return true;
}

function verificarPassword(passwordIngresada) {
  if (typeof passwordIngresada !== 'string' || passwordIngresada.trim().length > 72) return false;
  const fila = db.prepare('SELECT valor FROM configuracion_sistema WHERE clave = ?').get(CLAVE_PASSWORD);
  if (!fila || !fila.valor) return false;
  return bcrypt.compareSync(passwordIngresada.trim(), fila.valor);
}

module.exports = {
  existePasswordConfigurado,
  establecerPassword,
  verificarPassword
};
