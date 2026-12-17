import type { GameCatalogItem } from './types.ts';

/**
 * Registro central y modular de videojuegos de Vértice Arcade.
 * Cada juego se inscribe aquí de forma declarativa sin acoplar la lógica
 * de salas, códigos QR ni controles generales.
 *
 * En la Etapa 4 se activarán los motores de Carreras de Karts y Trivia.
 */
export const GAME_REGISTRY: readonly GameCatalogItem[] = [
  {
    id: 'vertice-racing',
    title: 'Vértice Racing 3D',
    genre: 'carreras',
    genreLabel: 'Carreras 3D Arcade',
    description:
      'El juego estrella de Vértice Arcade: 8 autos reales estilizados en 3D, 5 circuitos con desniveles y túneles, derrape, turbo y pantalla dividida real para 1 a 8 jugadores.',
    minPlayers: 1,
    maxPlayers: 8,
    durationLabel: '3–6 min por carrera',
    coverImage: '/src/assets/images/vertice_racing_3d_cover_1797361781605.jpg',
    accentHex: '#06B6D4',
    controlLayout: 'KART_HORIZONTAL',
    controlSummary: 'Volante táctil de precisión, acelerador, freno/reversa, derrape con mini-turbo, nitro recargable y recuperación.',
    availability: 'PLAYABLE',
  },
  {
    id: 'apex-karts',
    title: 'Vértice Karts',
    genre: 'carreras',
    genreLabel: 'Carreras de Karts',
    description:
      'Carreras arcade para hasta 8 jugadores con 4 karts distintos, 8 pilotos animales, 3 circuitos con atajos, derrapes y objetos.',
    minPlayers: 1,
    maxPlayers: 8,
    durationLabel: '3–5 min por carrera',
    coverImage: '/src/assets/images/game_cover_karts_1797200712959.jpg',
    accentHex: '#F59E0B',
    controlLayout: 'KART_HORIZONTAL',
    controlSummary: 'Volante táctil horizontal, acelerador, freno/reversa, derrape y objeto especial.',
    availability: 'PLAYABLE',
  },
  {
    id: 'mente-maestra',
    title: 'Mente Maestra',
    genre: 'trivia',
    genreLabel: 'Trivia Multijugador',
    description:
      'Duelo estilo Kahoot por puntos de acierto, velocidad en milisegundos y rachas en 8 categorías de cultura general.',
    minPlayers: 1,
    maxPlayers: 8,
    durationLabel: '5–8 min por partida',
    coverImage: '/src/assets/images/game_cover_trivia_1797200712321.jpg',
    accentHex: '#38BDF8',
    controlLayout: 'TRIVIA_OPTIONS',
    controlSummary: 'Cuatro tarjetas de respuesta táctiles con bloqueo inmediato y puntaje por rapidez.',
    availability: 'PLAYABLE',
  },
  {
    id: 'vertice-geo',
    title: 'Vértice Geo',
    genre: 'geografia',
    genreLabel: 'Geografía Interactiva',
    description:
      'Localizá ciudades y países reales sobre un mapa político interactivo con zoom táctil, fronteras precisas y podio competitivo.',
    minPlayers: 1,
    maxPlayers: 8,
    durationLabel: '4–10 min por partida',
    coverImage: '/src/assets/images/game_cover_geo_1797342622610.jpg',
    accentHex: '#10B981',
    controlLayout: 'TRIVIA_OPTIONS',
    controlSummary: 'Mapa político interactivo táctil con desplazamiento, zoom con pellizco, marcador móvil y confirmación.',
    availability: 'PLAYABLE',
  },
  {
    id: 'vertice-draw',
    title: 'Vértice Draw',
    genre: 'dibujo',
    genreLabel: 'Dibujo y Adivinanza',
    description:
      'Elegí entre dos palabras secretas, dibujá en tiempo real desde tu celular y adiviná antes que nadie para sumar más puntos.',
    minPlayers: 2,
    maxPlayers: 8,
    durationLabel: '4–12 min por partida',
    coverImage: '/src/assets/images/game_cover_draw_1797343974145.jpg',
    accentHex: '#A78BFA',
    controlLayout: 'TRIVIA_OPTIONS',
    controlSummary: 'Lienzo táctil con colores, grosores, borrador, deshacer/rehacer y cuadro rápido para adivinar.',
    availability: 'PLAYABLE',
  },
  {
    id: 'vertice-golf',
    title: 'Vértice Golf 3D',
    genre: 'deportes',
    genreLabel: 'Minigolf 3D Arcade',
    description:
      'Minigolf 3D por turnos para 1 a 8 jugadores con 8 mundos temáticos, molinos, cañones, viento, martillos, hielo y rampas con física real.',
    minPlayers: 1,
    maxPlayers: 8,
    durationLabel: '5–12 min por circuito',
    coverImage: '/src/assets/images/vertice_golf_3d_cover_1797516996325.jpg',
    accentHex: '#10B981',
    controlLayout: 'ACTION_COMBAT',
    controlSummary: 'Puntería táctil continua, barra de potencia de precisión, ayuda de trayectoria y golpe en un toque.',
    availability: 'PLAYABLE',
  },
  {
    id: 'vertice-coop',
    title: 'Vértice Co-Op',
    genre: 'plataformas',
    genreLabel: 'Plataformas Cooperativas 2D',
    description:
      'Aventura cooperativa para 2 a 8 jugadores con 42 niveles únicos en 6 mundos: escaleras humanas, bloques pesados, botones, llaves y puertas compartidas.',
    minPlayers: 2,
    maxPlayers: 8,
    durationLabel: '5–15 min por mundo',
    coverImage: '/src/assets/images/vertice_coop_2d_cover_1797516996116.jpg',
    accentHex: '#34D399',
    controlLayout: 'ACTION_COMBAT',
    controlSummary: 'Controles táctiles directos de pulgares: izquierda, derecha, salto preciso y ascenso en escaleras.',
    availability: 'PLAYABLE',
  },
];

export function getGameCatalog(): readonly GameCatalogItem[] {
  return GAME_REGISTRY;
}

export function getGameById(gameId: string | null | undefined): GameCatalogItem | undefined {
  if (!gameId) {
    return undefined;
  }
  return GAME_REGISTRY.find((game) => game.id === gameId);
}
