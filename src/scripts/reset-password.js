const readline = require('readline');
const { establecerPassword } = require('../services/authService');
const { cerrarBaseDatos } = require('../db/database');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('=== RESTABLECIMIENTO DE CONTRASEÑA MAESTRA LOCAL ===');

rl.question('Ingrese la nueva contraseña maestra: ', (nuevaClave) => {
  try {
    establecerPassword(nuevaClave);
    console.log('Contraseña actualizada exitosamente.');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    cerrarBaseDatos();
    rl.close();
  }
});
