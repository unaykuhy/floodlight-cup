// team.js - turns a club from teams_data into a playing side: its eleven players,
// formation anchors, kit colours, attacking direction and match statistics.

(function (FC) {
  'use strict';

  const PITCH = FC.config.pitch;

  // Formation shapes in normalised pitch units: u runs from -1 at a side's own
  // goal line to +1 at the opponent's, v from -1 on one touchline to +1 on the other.
  FC.formations = {
    '4-4-2': [
      [-0.93, 0.00],
      [-0.56, -0.62], [-0.58, -0.20], [-0.58, 0.20], [-0.56, 0.62],
      [-0.10, -0.66], [-0.06, -0.22], [-0.06, 0.22], [-0.10, 0.66],
      [0.30, -0.26], [0.30, 0.26],
    ],
    '4-3-3': [
      [-0.93, 0.00],
      [-0.56, -0.62], [-0.58, -0.20], [-0.58, 0.20], [-0.56, 0.62],
      [-0.12, -0.44], [-0.16, 0.00], [-0.12, 0.44],
      [0.28, -0.56], [0.32, 0.00], [0.28, 0.56],
    ],
    '3-5-2': [
      [-0.93, 0.00],
      [-0.58, -0.48], [-0.62, 0.00], [-0.58, 0.48],
      [-0.14, -0.76], [-0.08, -0.36], [-0.10, 0.00], [-0.08, 0.36], [-0.14, 0.76],
      [0.30, -0.26], [0.30, 0.26],
    ],
  };

  FC.newStats = function () {
    return {
      possession: 0, shots: 0, onTarget: 0, passes: 0, passesComplete: 0,
      tackles: 0, fouls: 0, corners: 0, yellow: 0, red: 0, goals: 0,
    };
  };

  // A side: club identity, eleven players and its running statistics.
  FC.createTeam = function (club, side, dir, formationName) {
    const team = {
      club,
      side,                       // 0 = home, 1 = away
      dir,                        // +1 attacks +x, -1 attacks -x
      formation: formationName || club.formation || '4-4-2',
      score: 0,
      stats: FC.newStats(),
      players: [],
    };
    const shape = FC.formations[team.formation] || FC.formations['4-4-2'];
    club.squad.forEach((entry, i) => {
      const [number, role, name] = entry;
      const anchor = shape[i] || [0, 0];
      team.players.push({
        id: team.side * 11 + i,
        team,
        number,
        role,
        name,
        anchorU: anchor[0],
        anchorV: anchor[1],
        index: i,
      });
    });
    return team;
  };

  // World position of a formation anchor for a team, given the pitch dimensions.
  FC.anchorPosition = function (team, player) {
    return {
      x: team.dir * player.anchorU * (PITCH.length / 2),
      y: player.anchorV * (PITCH.width / 2),
    };
  };

  // Keeper is the first squad entry whose role is GK (always index 0 in the data).
  FC.keeperOf = function (team) {
    return team.players.find((p) => p.role === 'GK') || team.players[0];
  };

  FC.otherTeam = function (team) {
    return team.match ? (team.match.teams[0] === team ? team.match.teams[1] : team.match.teams[0]) : null;
  };
}(window.FC = window.FC || {}));
