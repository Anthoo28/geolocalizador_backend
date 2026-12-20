export const LONGITUD_MINIMA_PASSWORD = 8;
export const MENSAJE_PASSWORD = `La contraseña debe tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres`;

export const passwordValida = (password: unknown): password is string =>
  typeof password === 'string' && password.length >= LONGITUD_MINIMA_PASSWORD;

// El token guarda su hora de emisión en segundos, por eso se redondea igual
export const ahoraEnSegundos = (): Date => new Date(Math.floor(Date.now() / 1000) * 1000);
