// Sin una clave propia cualquiera podría falsificar sesiones, por eso no hay valor por defecto
export const obtenerClaveJWT = (): string => {
  const clave = process.env.JWT_SECRET;
  if (!clave) throw new Error('La variable de entorno JWT_SECRET no está configurada.');
  return clave;
};
