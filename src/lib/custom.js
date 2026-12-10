// Validación de jockeys personalizados (mismas opciones que client/src/config/custom.js)
import { z } from 'zod';

const L = {
  shape: { curva: 'Curva clásica', plana: 'Visera plana', trucker: 'Trucker' },
  animal: { conejo: 'Conejo', lobo: 'Lobo', pantera: 'Pantera', ciervo: 'Ciervo', gorila: 'Gorila', leon: 'León', aguila: 'Águila', zorro: 'Zorro', serpiente: 'Serpiente' },
  color: { negro: 'Negro', beige: 'Beige arena', cafe: 'Café', oliva: 'Verde oliva', burdeo: 'Burdeo', hueso: 'Blanco hueso', marino: 'Azul marino', gris: 'Gris piedra' },
  visor: { igual: 'Mismo color', negro: 'Negra', beige: 'Beige', cafe: 'Café' },
  motif: { rosa: 'con rosa', bandana: 'con bandana', corona: 'con corona', lentes: 'con lentes', lazo: 'con lazo', gorro: 'con gorro', trebol: 'con trébol', solo: 'solo' },
  thread: { original: 'colores originales', gris: 'gris plata', negro: 'negro', blanco: 'blanco', dorado: 'dorado' },
};
const keys = (o) => Object.keys(o);

export const designSchema = z.object({
  shape: z.enum(keys(L.shape)).optional().default('curva'),
  animal: z.enum(keys(L.animal)).optional().default('conejo'),
  color: z.enum(keys(L.color)),
  visor: z.enum(keys(L.visor)),
  motif: z.enum(keys(L.motif)),
  thread: z.enum(keys(L.thread)),
  initials: z.string().trim().toUpperCase().regex(/^[A-ZÑ0-9]{0,3}$/, { error: 'Iniciales: hasta 3 letras o números.' }).optional().default(''),
});

export const designKey = (d) => `custom-${d.animal}-${d.color}-${d.visor}-${d.motif}-${d.thread}-${d.initials || '_'}`;
export const designLabel = (d) => `${L.color[d.color]}${d.visor !== 'igual' ? `, visera ${L.visor[d.visor].toLowerCase()}` : ''} · ${d.animal === 'conejo' ? `Conejo ${L.motif[d.motif]}` : L.animal[d.animal]}, hilo ${L.thread[d.thread]}${d.initials ? ` · "${d.initials}"` : ''}`;
