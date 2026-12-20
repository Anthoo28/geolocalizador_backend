// Debe coincidir con el área que dibuja el frontend
const CENTRO = { lat: -14.0677, lng: -75.7286 };
const RADIO_KM = 1.3;
const RADIO_TIERRA_KM = 6371;

export const dentroDelCercado = (lat: number, lng: number): boolean => {
  const rad = (g: number) => (g * Math.PI) / 180;
  const a =
    Math.sin(rad(lat - CENTRO.lat) / 2) ** 2 +
    Math.cos(rad(CENTRO.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lng - CENTRO.lng) / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(a)) <= RADIO_KM;
};
