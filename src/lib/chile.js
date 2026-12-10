export const REGIONES = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso',
  'Metropolitana de Santiago', "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble',
  'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén del General Carlos Ibáñez del Campo',
  'Magallanes y de la Antártica Chilena',
];
export const RM = 'Metropolitana de Santiago';

// Tarifas iniciales de ejemplo (editables en el panel). Courier por región.
export const COURIER_INICIAL = {
  'Arica y Parinacota': 7990, 'Tarapacá': 7990, 'Antofagasta': 6990, 'Atacama': 6490, 'Coquimbo': 5490,
  'Valparaíso': 4490, 'Metropolitana de Santiago': 3990, "Libertador General Bernardo O'Higgins": 4490,
  'Maule': 4990, 'Ñuble': 5490, 'Biobío': 5490, 'La Araucanía': 5990, 'Los Ríos': 5990, 'Los Lagos': 6490,
  'Aysén del General Carlos Ibáñez del Campo': 8990, 'Magallanes y de la Antártica Chilena': 8990,
};

// Envío propio en Santiago por comuna (ejemplo, editable).
const CENTRO = ['Providencia', 'Ñuñoa', 'Santiago', 'Las Condes', 'Vitacura', 'La Reina', 'Macul', 'San Miguel', 'San Joaquín', 'Independencia', 'Recoleta', 'Estación Central'];
const RESTO = ['Cerrillos', 'Cerro Navia', 'Conchalí', 'El Bosque', 'Huechuraba', 'La Cisterna', 'La Florida', 'La Granja', 'La Pintana', 'Lo Barnechea', 'Lo Espejo', 'Lo Prado', 'Maipú', 'Pedro Aguirre Cerda', 'Peñalolén', 'Pudahuel', 'Quilicura', 'Quinta Normal', 'Renca', 'San Ramón', 'Puente Alto', 'San Bernardo'];
export const COMUNAS_RM_INICIAL = Object.fromEntries([
  ...CENTRO.map((c) => [c, 2990]),
  ...RESTO.map((c) => [c, 3990]),
].sort((a, b) => a[0].localeCompare(b[0], 'es')));
