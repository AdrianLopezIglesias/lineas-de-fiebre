// The world: four regions, each with its own strain, and the rail lines between their towns.
export const REGIONS = [
  { name: 'Costa de Hierro', strain: 'Óxido' },
  { name: 'Altomar', strain: 'Marea' },
  { name: 'Pantanal', strain: 'Moho' },
  { name: 'Llanosol', strain: 'Ceniza' },
];

const PLACES = [
  ['Crosswell 450 290', 'Hollin 350 230', 'Tarn 250 290', 'Marsk 140 240', 'Gullhead 70 140', 'Oxley 180 130', 'Vane 290 110', 'Brant 400 80', 'Ferrow 430 180'],
  ['Sallow 560 110', 'Quill 570 220', 'Larkmoor 670 60', 'Nessa 690 170', 'Pell 790 90', 'Dunmere 900 60', 'Istra 930 180', 'Cobb 820 210', 'Wick 700 280'],
  ['Thistle 360 370', 'Amble 240 400', 'Rook 120 360', 'Sedge 60 470', 'Morrow 160 500', 'Faro 130 590', 'Lindle 270 570', 'Cassia 310 470', 'Yew 410 530'],
  ['Osier 530 400', 'Kettle 640 380', 'Bram 760 370', 'Harrow 890 300', 'Solway 920 430', 'Tansy 810 480', 'Juno 680 490', 'Merle 560 540', 'Pike 880 580'],
];

export const TOWNS = PLACES.flatMap((places, region) => places.map(p => {
  const [name, x, y] = p.split(' ');
  return { name, region, x: +x, y: +y };
}));

const LINES = `Crosswell-Hollin Crosswell-Ferrow Crosswell-Thistle Crosswell-Quill Crosswell-Osier Hollin-Tarn Hollin-Vane
Hollin-Ferrow Tarn-Marsk Tarn-Amble Marsk-Gullhead Marsk-Rook Gullhead-Oxley Oxley-Vane Vane-Brant Brant-Ferrow Brant-Sallow
Sallow-Quill Sallow-Larkmoor Quill-Nessa Quill-Wick Larkmoor-Pell Larkmoor-Nessa Nessa-Cobb Pell-Dunmere Dunmere-Istra
Istra-Cobb Istra-Harrow Cobb-Wick Wick-Kettle Thistle-Amble Thistle-Cassia Thistle-Osier Amble-Rook Amble-Cassia Rook-Sedge
Sedge-Morrow Morrow-Faro Morrow-Cassia Faro-Lindle Lindle-Cassia Lindle-Yew Yew-Cassia Yew-Merle Osier-Kettle Osier-Merle
Kettle-Bram Kettle-Juno Bram-Harrow Bram-Tansy Harrow-Solway Solway-Tansy Solway-Pike Tansy-Juno Juno-Merle Pike-Juno`;

export const LINKS = LINES.split(/\s+/).map(l => l.split('-').map(n => TOWNS.findIndex(t => t.name === n)));
export const NEAR = TOWNS.map((_, i) => LINKS.filter(l => l.includes(i)).map(([a, b]) => (a === i ? b : a)));
