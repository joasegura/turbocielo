// Cada aeronave es un objeto con sus datos de vuelo, su modelo y sus cámaras.
// Para sumar otra: copiar este bloque, cambiar valores y agregarla a AIRCRAFT.
export const AIRCRAFT = {
  avioneta: {
    id: 'avioneta', name: 'Avioneta', desc: 'Usa las pistas. Clásica y noble.', stats: [.42, .45, .8], show: 13, model: 'assets/avioneta.json',
    mass: 1080, S: 16.2, b: 11, c: 1.49,
    I: { roll: 1285, pitch: 1825, yaw: 2667 },
    power: 128000, staticThrust: 3000, propEff: 0.8, rpmIdle: 700, rpmMax: 2650,
    aero: {
      CL0: 0.31, CLa: 5.14, CLq: 3.9, CLde: 0.43, stall: 0.275, CLflap: 0.72,
      CD0: 0.031, K: 0.054, CDflap: 0.055, CDbeta: 0.2,
      Cm0: 0.02, Cma: -0.89, Cmq: -12.4, Cmde: -1.28, Cmflap: -0.05,
      CYb: -0.31, CYdr: 0.187,
      Clb: -0.089, Clp: -0.47, Clr: 0.096, Clda: 0.178, Cldr: 0.0147,
      Cnb: 0.065, Cnp: -0.03, Cnr: -0.099, Cnda: -0.02, Cndr: 0.0657
    },
    maxElev: 0.42, maxAil: 0.33, maxRud: 0.3,
    flapSteps: [0, 0.34, 0.67, 1], flapDeg: 32, vFlap: 48, vNever: 84, vRotate: 28, vApproach: 34,
    // x derecha, y arriba, z atrás; origen = centro de gravedad
    gear: [
      { p: [0, -1.3, -1.3], k: 36000, d: 4200, steer: true },
      { p: [-1.25, -1.3, 0.45], k: 52000, d: 6500, brake: true },
      { p: [1.25, -1.3, 0.45], k: 52000, d: 6500, brake: true }
    ],
    // puntos de la estructura que no deben tocar nada
    hull: [[-5.4, 0.85, 0], [5.4, 0.85, 0], [0, -0.25, -2.3], [0, -0.25, 4.6], [0, 1.7, 4.9], [0, -0.65, 0.2], [0, 1.0, 0]],
    eye: [-0.25, 0.60, 0.06], chase: { back: 13, up: 3.2, roll: .22 }
  },
  // ---- los que flotan. vmax en m/s; agile y grip altos = responde rápido y derrapa menos
  cometa: {
    id: 'cometa', name: 'Cometa', desc: 'Auto volador retro. Rápido y derrapador.', stats: [.72, .8, .6], show: 8.5, model: 'assets/cometa.json', kind: 'hover', clear: .42,
    hover: { vmax: 92, boost: 1.55, acc: 24, climb: 11, turn: 1.15, agile: 3.4, grip: 1.25, shake: .5 },
    hull: [[0, .2, -2.4], [0, .2, 2.4], [1.05, .2, 0], [-1.05, .2, 0], [0, 1, .3]], eye: [0, .75, -2.7], chase: { back: 8.6, up: 2.1, roll: .5 }, vNever: 400,
    trails: [[.55, .38, 2.5, [2.6, .10, .08], .15], [-.55, .38, 2.5, [2.6, .10, .08], .15]], tone: 92, paint: ['#0b6a70', '#e2d3ae']
  },
  vencejo: {
    id: 'vencejo', name: 'Vencejo', desc: 'Nave de carrera. La más veloz y nerviosa.', stats: [1, .95, .4], show: 14, model: 'assets/vencejo.json', kind: 'hover', clear: 1.03,
    hover: { vmax: 122, boost: 1.6, acc: 34, climb: 14, turn: 1.3, agile: 4.6, grip: 1.7, shake: .6 },
    hull: [[0, 0, -4.2], [0, 0, 3.6], [3.4, -.1, -.9], [-3.4, -.1, -.9], [1.5, 1.4, 3.6], [-1.5, 1.4, 3.6]], eye: [0, .95, -3.2], chase: { back: 13.5, up: 3, roll: .6 }, vNever: 400,
    trails: [[.98, -.15, 3.1, [.9, .6, 3], .24], [-.98, -.15, 3.1, [.9, .6, 3], .24], [3.38, -.12, -.5, [2.2, .15, .3], .06], [-3.38, -.12, -.5, [2.2, .15, .3], .06]], tone: 128
  },
  abejorro: {
    id: 'abejorro', name: 'Abejorro', desc: 'Taxi aéreo. Lento, dócil y fácil de posar.', stats: [.4, .5, 1], show: 11, model: 'assets/abejorro.json', kind: 'hover', clear: 1.17,
    hover: { vmax: 64, boost: 1.4, acc: 13, climb: 9, turn: .95, agile: 2.6, grip: 2.4, shake: .7 },
    hull: [[0, 0, -2.1], [0, 0, 2.2], [2.7, .6, -1.3], [-2.7, .6, -1.3], [2.7, .6, 1.6], [-2.7, .6, 1.6]], eye: [0, .55, -2.4], chase: { back: 11, up: 2.9, roll: .35 }, vNever: 400,
    trails: [[.4, .18, 2.2, [2.4, .10, .06], .10], [-.4, .18, 2.2, [2.4, .10, .06], .10]], tone: 74
  }
};
