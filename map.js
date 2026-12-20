// South America as an abstract board: four regions, each with its own strain, and the rail lines between their towns.
export const REGIONS = [
  { name: 'Andes', strain: 'Óxido' },
  { name: 'Trópico', strain: 'Marea' },
  { name: 'Sur andino', strain: 'Moho' },
  { name: 'Río de la Plata', strain: 'Ceniza' },
];

export const BOARD = { width: 1200, height: 720 };

// Towns are saved by their place in this list: add new ones at the end, never reorder.
const PLACES = [
  ['Salta 555 345', 'La Paz 440 285', 'Arequipa 320 330', 'Lima 190 290', 'Quito 75 190', 'Bogotá 195 150', 'Iquitos 330 130', 'Leticia 465 75', 'Santa Cruz 510 195'],
  ['Manaos 620 105', 'Corumbá 665 225', 'Caracas 760 60', 'Cuiabá 785 185', 'Georgetown 900 85', 'Cayena 1020 60', 'Salvador 1125 255', 'Río de Janeiro 945 275', 'San Pablo 800 310'],
  ['San Juan 425 410', 'Antofagasta 295 435', 'Iquique 160 405', 'Valparaíso 65 480', 'Santiago 180 540', 'Concepción 75 600', 'Bariloche 290 650', 'Neuquén 385 530', 'Bahía Blanca 505 565'],
  ['Córdoba 610 455', 'Asunción 745 420', 'Iguazú 880 405', 'Florianópolis 1050 375', 'Porto Alegre 1130 485', 'Posadas 985 500', 'Rosario 855 540', 'Santa Rosa 640 585', 'Montevideo 1110 610'],
  ['Cartagena 85 70', 'Cusco 320 225', 'Guayaquil 70 310'],
  ['Belém 1130 130', 'Fortaleza 1030 180', 'Brasilia 905 180'],
  ['Puerto Montt 175 655', 'Mendoza 280 540', 'Ushuaia 410 655'],
  ['Santa Fe 740 520', 'Buenos Aires 975 630', 'Mar del Plata 790 650'],
];

export const TOWNS = PLACES.flatMap((places, group) => places.map(p => {
  const [, name, x, y] = p.match(/^(.+) (\d+) (\d+)$/);
  return { name, region: group % 4, x: +x, y: +y };
}));

const LINES = `Salta-La Paz, Salta-Santa Cruz, Salta-San Juan, Salta-Corumbá, Salta-Córdoba, La Paz-Arequipa,
La Paz-Santa Cruz, Arequipa-Lima, Arequipa-Antofagasta, Lima-Quito, Lima-Iquique, Quito-Bogotá,
Bogotá-Iquitos, Iquitos-Leticia, Leticia-Santa Cruz, Leticia-Manaos, Cartagena-Quito, Cartagena-Bogotá,
Cusco-Iquitos, Cusco-La Paz, Cusco-Arequipa, Guayaquil-Quito, Guayaquil-Lima, Guayaquil-Iquique,
Manaos-Corumbá, Manaos-Caracas, Corumbá-Cuiabá, Corumbá-San Pablo, Caracas-Georgetown, Caracas-Cuiabá,
Georgetown-Cayena, Salvador-Río de Janeiro, Salvador-Florianópolis, Río de Janeiro-San Pablo, Río de Janeiro-Iguazú, San Pablo-Asunción,
Belém-Cayena, Belém-Salvador, Fortaleza-Cayena, Fortaleza-Salvador, Fortaleza-Brasilia, Brasilia-Georgetown,
Brasilia-Río de Janeiro, Brasilia-Cuiabá, San Juan-Antofagasta, San Juan-Neuquén, San Juan-Córdoba, Antofagasta-Iquique,
Iquique-Valparaíso, Valparaíso-Santiago, Valparaíso-Concepción, Bariloche-Neuquén, Bahía Blanca-Neuquén, Bahía Blanca-Santa Rosa,
Puerto Montt-Santiago, Puerto Montt-Concepción, Puerto Montt-Bariloche, Mendoza-Santiago, Mendoza-Neuquén, Mendoza-Antofagasta,
Ushuaia-Bariloche, Ushuaia-Bahía Blanca, Córdoba-Asunción, Córdoba-Santa Rosa, Asunción-Iguazú, Iguazú-Florianópolis,
Iguazú-Posadas, Florianópolis-Porto Alegre, Porto Alegre-Posadas, Porto Alegre-Montevideo, Posadas-Rosario, Rosario-Iguazú,
Santa Fe-Asunción, Santa Fe-Rosario, Santa Fe-Santa Rosa, Buenos Aires-Rosario, Buenos Aires-Posadas, Buenos Aires-Montevideo,
Buenos Aires-Mar del Plata, Mar del Plata-Santa Rosa, Mar del Plata-Rosario`;

export const LINKS = LINES.split(/,\s+/).map(l => l.split('-').map(n => TOWNS.findIndex(t => t.name === n)));
export const NEAR = TOWNS.map((_, i) => LINKS.filter(l => l.includes(i)).map(([a, b]) => (a === i ? b : a)));
