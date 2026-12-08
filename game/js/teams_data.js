// teams_data.js - the eight fictional clubs of the Floodlight Cup: invented names,
// kits, badges and squads. Pure data; team.js turns a club into a playing side.

(function (FC) {
  'use strict';

  // Every club: three kit colours, a shirt pattern, a badge shape, a home city and
  // eleven invented players (number, position, name).
  FC.clubs = [
    {
      id: 'vane', name: 'Vane Valley', code: 'VVY', city: 'Vane Valley',
      primary: '#c8303e', secondary: '#f4f1e8', accent: '#f2c14e', shorts: '#1c1f2b',
      keeper: '#f2c14e', pattern: 'stripes', badge: 'shield', motto: 'Rise with the ridge',
      formation: '4-4-2',
      squad: [
        [1, 'GK', 'Milo Hartigan'], [2, 'DEF', 'Bram Okerlund'], [5, 'DEF', 'Tobias Renn'],
        [4, 'DEF', 'Kai Halloran'], [3, 'DEF', 'Nils Bergqvist'], [7, 'MID', 'Pavel Sutcliffe'],
        [8, 'MID', 'Emre Dale'], [6, 'MID', 'Oscar Vance'], [11, 'MID', 'Rudy Aokie'],
        [9, 'FWD', 'Seb Calder'], [10, 'FWD', 'Timo Marchetti'],
      ],
    },
    {
      id: 'harbour', name: 'Harbour Kings', code: 'HBK', city: 'Port Anselm',
      primary: '#1f4e9e', secondary: '#f2c14e', accent: '#f4f1e8', shorts: '#122a54',
      keeper: '#3bcf8e', pattern: 'hoops', badge: 'round', motto: 'Tide and crown',
      formation: '4-3-3',
      squad: [
        [1, 'GK', 'Anselm Voss'], [2, 'DEF', 'Dario Quill'], [6, 'DEF', 'Henrik Salo'],
        [5, 'DEF', 'Marcus Bell'], [3, 'DEF', 'Yusuf Kade'], [8, 'MID', 'Jonas Pell'],
        [4, 'MID', 'Leon Marseille'], [10, 'MID', 'Iker Solano'], [7, 'FWD', 'Rafa Dunne'],
        [9, 'FWD', 'Casper Lind'], [11, 'FWD', 'Omar Hicks'],
      ],
    },
    {
      id: 'ironwood', name: 'Ironwood Athletic', code: 'IRW', city: 'Ironwood',
      primary: '#1d5c45', secondary: '#efe9d8', accent: '#b8863b', shorts: '#123a2c',
      keeper: '#e0773b', pattern: 'sash', badge: 'diamond', motto: 'Built to last',
      formation: '3-5-2',
      squad: [
        [1, 'GK', 'Gustav Ney'], [4, 'DEF', 'Aron Steel'], [5, 'DEF', 'Tomas Vlk'],
        [3, 'DEF', 'Ravi Menon'], [2, 'MID', 'Ellis Pine'], [6, 'MID', 'Mateo Brandt'],
        [8, 'MID', 'Callum Osei'], [7, 'MID', 'Sami Ferro'], [11, 'MID', 'Nico Varga'],
        [9, 'FWD', 'Bo Lindqvist'], [10, 'FWD', 'Adil Caplan'],
      ],
    },
    {
      id: 'solmar', name: 'Solmar Rovers', code: 'SOL', city: 'Solmar',
      primary: '#3fa8d8', secondary: '#f4f1e8', accent: '#f2c14e', shorts: '#1d4a66',
      keeper: '#d4574e', pattern: 'halves', badge: 'banner', motto: 'Under one sun',
      formation: '4-4-2',
      squad: [
        [1, 'GK', 'Felix Arden'], [2, 'DEF', 'Jon Solberg'], [5, 'DEF', 'Milo Tan'],
        [4, 'DEF', 'Piero Lanza'], [3, 'DEF', 'Hugo Marsh'], [7, 'MID', 'Tariq Bello'],
        [8, 'MID', 'Kian Rowe'], [6, 'MID', 'Viktor Hale'], [11, 'MID', 'Dane Okafor'],
        [9, 'FWD', 'Rui Castel'], [10, 'FWD', 'Maxim Okon'],
      ],
    },
    {
      id: 'pinecrest', name: 'Pinecrest FC', code: 'PIN', city: 'Pinecrest',
      primary: '#23262e', secondary: '#f2a33c', accent: '#f4f1e8', shorts: '#16181e',
      keeper: '#9b6cf0', pattern: 'stripes', badge: 'hex', motto: 'Tall and dark',
      formation: '4-3-3',
      squad: [
        [1, 'GK', 'Lars Munk'], [2, 'DEF', 'Ivo Petrak'], [6, 'DEF', 'Ronan Wilde'],
        [5, 'DEF', 'Dmitri Soren'], [3, 'DEF', 'Abe Tanaka'], [8, 'MID', 'Milo Fenn'],
        [4, 'MID', 'Jules Carver'], [10, 'MID', 'Samir Holt'], [7, 'FWD', 'Nate Brody'],
        [9, 'FWD', 'Ewan Cole'], [11, 'FWD', 'Luca Devine'],
      ],
    },
    {
      id: 'copper', name: 'Copper Bay', code: 'CPB', city: 'Copper Bay',
      primary: '#0f8a86', secondary: '#e8793a', accent: '#f4f1e8', shorts: '#0b4f4c',
      keeper: '#f2c14e', pattern: 'checks', badge: 'round', motto: 'Salt and spark',
      formation: '4-4-2',
      squad: [
        [1, 'GK', 'Owen Kestrel'], [2, 'DEF', 'Marek Vane'], [5, 'DEF', 'Sven Aalto'],
        [4, 'DEF', 'Cyrus Lamb'], [3, 'DEF', 'Ben Otero'], [7, 'MID', 'Isaac Quill'],
        [8, 'MID', 'Hugo Rask'], [6, 'MID', 'Emil Sayer'], [11, 'MID', 'Theo Mbeki'],
        [9, 'FWD', 'Finn Doyle'], [10, 'FWD', 'Arlo Pike'],
      ],
    },
    {
      id: 'ravensmoor', name: 'Ravensmoor', code: 'RAV', city: 'Ravensmoor',
      primary: '#5b3a8e', secondary: '#b9e34f', accent: '#f4f1e8', shorts: '#31204d',
      keeper: '#e8793a', pattern: 'hoops', badge: 'shield', motto: 'Never out of sight',
      formation: '3-5-2',
      squad: [
        [1, 'GK', 'Edgar Rook'], [4, 'DEF', 'Miles Corvin'], [5, 'DEF', 'Otto Brand'],
        [3, 'DEF', 'Jasper Kroll'], [2, 'MID', 'Silas Wren'], [6, 'MID', 'Nero Finch'],
        [8, 'MID', 'Amos Teller'], [7, 'MID', 'Ezra Hallow'], [11, 'MID', 'Remy Drake'],
        [9, 'FWD', 'Crow Merrick'], [10, 'FWD', 'Ilya Voss'],
      ],
    },
    {
      id: 'emberfield', name: 'Emberfield', code: 'EMB', city: 'Emberfield',
      primary: '#e05a2b', secondary: '#2a2d35', accent: '#f4f1e8', shorts: '#22242b',
      keeper: '#3fa8d8', pattern: 'sash', badge: 'diamond', motto: 'Warm the night',
      formation: '4-3-3',
      squad: [
        [1, 'GK', 'Baxter Nunn'], [2, 'DEF', 'Dev Anand'], [6, 'DEF', 'Cole Mercer'],
        [5, 'DEF', 'Ruben Falk'], [3, 'DEF', 'Toby Grant'], [8, 'MID', 'Levi Stoke'],
        [4, 'MID', 'Niall Bryce'], [10, 'MID', 'SashaVint'], [7, 'FWD', 'Gabe Rios'],
        [9, 'FWD', 'Kit Furness'], [11, 'FWD', 'Marco Dune'],
      ],
    },
  ];

  FC.clubById = function (id) {
    for (const c of FC.clubs) if (c.id === id) return c;
    return FC.clubs[0];
  };
}(window.FC = window.FC || {}));
