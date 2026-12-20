// Southern South America at its real place: longitude and latitude, in the projection online maps use (Mercator).
export const REGIONS = [
  { name: 'Andes', strain: 'Óxido' },
  { name: 'Cerrado', strain: 'Marea' },
  { name: 'Río de la Plata', strain: 'Moho' },
  { name: 'Cono Sur', strain: 'Ceniza' },
];

export const BOARD = { width: 1480, height: 720 };
const NORTH = -10.3, SOUTH = -47.4, MIDDLE = -57;
const mercator = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
const SCALE = BOARD.height / (mercator(NORTH) - mercator(SOUTH));
export const project = ([lon, lat]) => [BOARD.width / 2 + (lon - MIDDLE) * SCALE, (mercator(NORTH) - mercator(lat)) * SCALE];
const shape = text => text.trim().split(/\s+/).map(p => project(p.split(',').map(Number)));

// Towns are saved by their place in this list: add new ones at the end, never reorder. The letter is the side of the name.
const PLACES = [
  ['Salta -65.4 -24.8 r', 'Lima -76.9 -12.1 l', 'Nazca -74.9 -14.9 l', 'Cusco -72 -13.5 t', 'Arequipa -71.6 -16.5 l', 'Puerto Maldonado -69.2 -12.3 t',
    'La Paz -68.1 -16.5 b', 'Trinidad -64.9 -14.8 r', 'Santa Cruz -63.2 -17.8 r', 'Uyuni -66.8 -20.6 r', 'Iquique -70 -20.3 l', 'Antofagasta -70.2 -23.7 l'],
  ['Vilhena -60.1 -12.7 r', 'Cuiabá -56.1 -15.6 t', 'Corumbá -57.7 -19 b', 'Campo Grande -54.6 -20.4 b', 'Brasilia -47.9 -15.8 l', 'Barreiras -45 -12.2 l',
    'Salvador -38.7 -12.9 r', 'Porto Seguro -39.3 -16.4 r', 'Belo Horizonte -43.9 -19.8 r', 'Río de Janeiro -43.2 -22.7 r', 'San Pablo -46.6 -23.5 b', 'Uberlândia -48.3 -18.9 l'],
  ['Asunción -57.5 -25.2 t', 'Iguazú -54.4 -25.6 b', 'Florianópolis -48.9 -27.6 r', 'Porto Alegre -51.1 -30 r', 'Resistencia -59.3 -27.5 l', 'Concordia -58.1 -31.2 t',
    'Rosario -60.8 -32.8 l', 'Buenos Aires -58.9 -34.8 b', 'Montevideo -55.8 -34.5 r', 'Mar del Plata -57.9 -37.8 r', 'Londrina -51.2 -23.3 r', 'Santa María -54.2 -29.5 b'],
  ['Copiapó -70.2 -27.4 l', 'La Rioja -66.9 -29.4 r', 'Córdoba -64.2 -31.4 r', 'Santiago -70.9 -33.5 l', 'Mendoza -68.2 -32.9 b', 'Santa Rosa -64.3 -36.6 b',
    'Concepción -72.8 -36.8 l', 'Neuquén -68.1 -38.9 b', 'Bahía Blanca -62.3 -38.6 b', 'Bariloche -71.3 -41.1 l', 'Trelew -65.6 -43.3 r', 'Comodoro -67.7 -45.8 r'],
];

export const TOWNS = PLACES.flatMap((places, region) => places.map(p => {
  const [, name, lon, lat, side] = p.match(/^(.+) (-\S+) (-\S+) (\w)$/);
  const [x, y] = project([+lon, +lat]);
  return { name, region, x, y, side };
}));

const LINES = `Lima-Nazca, Lima-Cusco, Nazca-Cusco, Nazca-Arequipa, Cusco-Arequipa, Cusco-Puerto Maldonado, Puerto Maldonado-La Paz,
Puerto Maldonado-Trinidad, Arequipa-La Paz, Arequipa-Iquique, La Paz-Trinidad, La Paz-Uyuni, La Paz-Santa Cruz, Trinidad-Santa Cruz,
Trinidad-Vilhena, Santa Cruz-Corumbá, Santa Cruz-Salta, Santa Cruz-Uyuni, Santa Cruz-Asunción, Uyuni-Iquique, Uyuni-Antofagasta, Uyuni-Salta,
Iquique-Antofagasta, Antofagasta-Salta, Antofagasta-Copiapó, Salta-La Rioja, Salta-Resistencia, Salta-Asunción,
Vilhena-Cuiabá, Cuiabá-Brasilia, Cuiabá-Corumbá, Cuiabá-Campo Grande, Corumbá-Campo Grande, Corumbá-Asunción, Campo Grande-Uberlândia,
Campo Grande-Londrina, Campo Grande-Asunción, Brasilia-Barreiras, Brasilia-Uberlândia, Brasilia-Belo Horizonte, Barreiras-Salvador,
Barreiras-Belo Horizonte, Salvador-Porto Seguro, Porto Seguro-Belo Horizonte, Porto Seguro-Río de Janeiro, Belo Horizonte-Río de Janeiro,
Belo Horizonte-Uberlândia, Río de Janeiro-San Pablo, San Pablo-Uberlândia, San Pablo-Londrina, San Pablo-Florianópolis,
Asunción-Resistencia, Asunción-Iguazú, Iguazú-Londrina, Iguazú-Santa María, Iguazú-Florianópolis, Iguazú-Resistencia, Londrina-Florianópolis,
Florianópolis-Porto Alegre, Porto Alegre-Santa María, Porto Alegre-Montevideo, Santa María-Concordia, Concordia-Resistencia, Concordia-Rosario,
Concordia-Montevideo, Rosario-Buenos Aires, Rosario-Córdoba, Resistencia-Córdoba, Buenos Aires-Montevideo, Buenos Aires-Mar del Plata,
Buenos Aires-Santa Rosa, Mar del Plata-Bahía Blanca, Copiapó-La Rioja, Copiapó-Santiago, La Rioja-Córdoba, La Rioja-Mendoza, Córdoba-Mendoza,
Córdoba-Santa Rosa, Santiago-Mendoza, Santiago-Concepción, Mendoza-Neuquén, Mendoza-Santa Rosa, Santa Rosa-Bahía Blanca, Santa Rosa-Neuquén,
Concepción-Neuquén, Concepción-Bariloche, Neuquén-Bahía Blanca, Neuquén-Bariloche, Bariloche-Trelew, Bariloche-Comodoro, Trelew-Comodoro, Trelew-Bahía Blanca`;

export const LINKS = LINES.split(/,\s+/).map(l => l.split('-').map(n => TOWNS.findIndex(t => t.name === n)));
export const NEAR = TOWNS.map((_, i) => LINKS.filter(l => l.includes(i)).map(([a, b]) => (a === i ? b : a)));

// Drawn by hand from known coordinates. The coast runs down the Pacific, around the south and up the Atlantic.
const COAST = shape(`-81.3,-4.5 -81.2,-6.1 -79.9,-7 -79,-8.2 -78.4,-9.6 -77.6,-11 -77.15,-12 -76.4,-13.4 -76.3,-14 -75.3,-15.3 -74,-16.1 -72.7,-16.7
-71.4,-17.6 -70.35,-18.4 -70.15,-19.8 -70.2,-21.3 -70.4,-22.9 -70.6,-23.5 -70.5,-25.2 -70.9,-27.1 -71.5,-28.9 -71.35,-30 -71.7,-31 -71.5,-32.5
-71.65,-33.6 -72.2,-34.8 -72.7,-35.9 -73.2,-36.9 -73.6,-37.3 -73.4,-38.6 -73.5,-39.9 -73.9,-41.1 -73.5,-41.75 -72.8,-41.6 -72.7,-43 -73.1,-44.2
-73.3,-45.4 -74.5,-45.8 -75.5,-46.8 -74.6,-47.8 -75.3,-49.5 -68.7,-50.2 -67.7,-49.8 -65.8,-47.9 -65.9,-47.1 -67.5,-46 -66.6,-45.2 -65.5,-44.9
-65.3,-43.8 -65,-43.2 -64.3,-42.95 -63.7,-42.8 -63.6,-42.1 -64.6,-42.4 -65,-41.9 -65.1,-41 -64,-41 -62.9,-41.1 -62.2,-40.6 -62.3,-39.3 -62.1,-38.95
-61,-38.98 -59,-38.7 -57.6,-38.1 -56.7,-36.9 -56.7,-36.35 -57.3,-36.1 -57.2,-35.4 -58.2,-34.8 -58.45,-34.3 -58.2,-33.95 -57.8,-34.45 -57.2,-34.45
-56.3,-34.9 -55,-34.95 -53.8,-34.2 -52.6,-33 -52.1,-32.2 -50.8,-31.1 -50.2,-30.1 -49.7,-29.3 -48.7,-28.4 -48.6,-27.2 -48.6,-26 -47.9,-25.2 -46.4,-24.1
-45.3,-23.8 -44.6,-23.1 -43.2,-23 -42,-22.95 -41,-22 -40.8,-21 -40.2,-20.3 -39.7,-19.4 -39.7,-18.3 -39.15,-17.6 -39,-16.3 -39,-14.5 -38.9,-13.3
-38.4,-13 -37.4,-11.6 -36.4,-10.5 -35.2,-9 -34.8,-7.5 -35.2,-5.3`);
const CHILOE = shape('-74.1,-41.9 -73.5,-42 -73.5,-43.2 -74.3,-43.3');

// Keeps the part of an outline that lies on the board.
const cut = (points, inside, edge) => points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length], t = (edge - p[1]) / (q[1] - p[1]);
  return [...(inside(p) ? [p] : []), ...(inside(p) !== inside(q) ? [[p[0] + (q[0] - p[0]) * t, edge]] : [])];
});
export const LANDS = [cut(cut(COAST, p => p[1] > 0, 0), p => p[1] < BOARD.height, BOARD.height), CHILOE];

export const BORDERS = [
  '-70.35,-18.4 -69.5,-17.5 -69,-16.4 -68.9,-15 -68.9,-12.7 -69.6,-10.95 -70.6,-11 -70.6,-9.6',
  '-69.5,-17.5 -68.9,-18.9 -68.5,-20 -68.2,-21.5 -67.2,-22.8 -68.2,-24.3 -68.4,-26.3 -69.5,-28.2 -70,-30.2 -70.3,-31.9 -69.8,-33.3 -70.4,-35.2 -71.1,-36.6 -71.2,-38.6 -71.7,-39.7 -71.9,-41 -71.8,-43.2 -71.6,-45 -71.9,-47.2 -72.4,-48.5',
  '-69.6,-10.95 -68,-10.7 -66.6,-9.9 -65.3,-10 -65.3,-11.8 -63,-12.7 -61.5,-13.5 -60.3,-13.9 -60.2,-16.2 -58.4,-16.3 -58.3,-17.3 -57.5,-18.2 -58.1,-19.8',
  '-58.1,-19.8 -59.1,-19.35 -61.8,-19.7 -62.3,-20.6 -62.6,-22.2 -64.3,-22.8 -64.6,-22.2 -66.2,-21.8 -67.2,-22.8',
  '-62.6,-22.2 -61,-23.8 -59,-24.7 -57.7,-25.3 -58.6,-27.3 -56.4,-27.5 -55,-26.8 -54.6,-25.6 -54.3,-24.1 -55.4,-23.9 -55.8,-22.3 -57.9,-22.1 -57.9,-20.1 -58.1,-19.8',
  '-54.6,-25.6 -53.7,-26.2 -53.8,-27.1 -55.8,-28.3 -57.6,-30.2 -58,-32 -58.2,-33.9',
  '-57.6,-30.2 -56,-31.1 -55,-31.3 -53.2,-32.7 -53.4,-33.7',
].map(shape);
export const RIVERS = [
  '-51,-20 -53,-22.5 -54.3,-24.1 -54.6,-25.6 -55.8,-27.3 -58.6,-27.3 -59.6,-29.5 -60.6,-31.7 -60.4,-33 -58.5,-34.2',
  '-57.5,-16 -57.7,-18 -57.9,-20.1 -57.9,-22.1 -57.7,-25.3 -58.6,-27.3',
  '-46.5,-20 -45,-17 -43.5,-14 -42.8,-11 -41,-9.5',
].map(shape);
export const PEAKS = shape(`-76.2,-10.9 -75.2,-12.4  -67.9,-22.2 -67.3,-24.6 -68.3,-25.7 -68.7,-27.7
-69.6,-29.8 -69.9,-31.2 -70.3,-36 -71.2,-37.9 -71.6,-39.6 -72,-43 -72.2,-44.7 -72.9,-46.5 -66.1,-22.9 -67.2,-26.6`);
