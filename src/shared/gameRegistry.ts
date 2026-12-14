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
    id: 'apex-karts',
    title: 'Apex Karts',
    genre: 'carreras',
    genreLabel: 'Carreras de Karts',
    description:
      'Compite hasta 8 jugadores en circuitos técnicos con derrapes, atajos de riesgo, cajas de objetos y clasificación en vivo.',
    minPlayers: 2,
    maxPlayers: 8,
    durationLabel: '3–5 min por carrera',
    coverImage: '/src/assets/images/game_cover_karts_1797200712959.jpg',
    accentHex: '#F59E0B',
    controlLayout: 'KART_HORIZONTAL',
    controlSummary: 'Volante táctil horizontal, acelerador, freno y botón de objeto especial.',
    availability: 'COMING_STAGE_4',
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
