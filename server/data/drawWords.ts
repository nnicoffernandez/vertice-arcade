import { normalizeDrawGuess } from '../../src/shared/draw/catalog.ts';
import type { DrawCategoryId, DrawConfig, DrawWordEntry } from '../../src/shared/draw/types.ts';

function w(
  id: string,
  word: string,
  category: DrawCategoryId,
  difficulty: DrawWordEntry['difficulty'],
  synonyms: string[] = [],
): DrawWordEntry {
  return { id, word, category, difficulty, synonyms };
}

export const DRAW_WORDS_DATABASE: readonly DrawWordEntry[] = [
  // 1. Animales (20)
  w('an-01', 'Perro', 'animals', 'easy', ['can']),
  w('an-02', 'Gato', 'animals', 'easy', ['minino']),
  w('an-03', 'Pez', 'animals', 'easy', ['pescado']),
  w('an-04', 'Elefante', 'animals', 'easy'),
  w('an-05', 'Jirafa', 'animals', 'easy'),
  w('an-06', 'Mariposa', 'animals', 'easy'),
  w('an-07', 'Tortuga', 'animals', 'easy'),
  w('an-08', 'Pingüino', 'animals', 'medium', ['pinguino']),
  w('an-09', 'Pulpo', 'animals', 'medium'),
  w('an-10', 'Canguro', 'animals', 'medium'),
  w('an-11', 'Cocodrilo', 'animals', 'medium', ['caiman', 'yacaré', 'yacare']),
  w('an-12', 'Tiburón', 'animals', 'medium', ['tiburon']),
  w('an-13', 'Flamenco', 'animals', 'medium'),
  w('an-14', 'Erizo', 'animals', 'medium', ['puercoespin']),
  w('an-15', 'Murciélago', 'animals', 'medium', ['murcielago']),
  w('an-16', 'Camaleón', 'animals', 'hard', ['camaleon']),
  w('an-17', 'Ornitorrinco', 'animals', 'hard'),
  w('an-18', 'Caballito de mar', 'animals', 'hard', ['hipocampo']),
  w('an-19', 'Avestruz', 'animals', 'hard'),
  w('an-20', 'Medusa', 'animals', 'medium', ['aguaviva']),

  // 2. Objetos cotidianos (20)
  w('ob-01', 'Silla', 'everyday-objects', 'easy'),
  w('ob-02', 'Mesa', 'everyday-objects', 'easy'),
  w('ob-03', 'Llave', 'everyday-objects', 'easy', ['llaves']),
  w('ob-04', 'Reloj', 'everyday-objects', 'easy'),
  w('ob-05', 'Paraguas', 'everyday-objects', 'easy'),
  w('ob-06', 'Lámpara', 'everyday-objects', 'easy', ['lampara', 'velador']),
  w('ob-07', 'Anteojos', 'everyday-objects', 'easy', ['lentes', 'gafas']),
  w('ob-08', 'Tijera', 'everyday-objects', 'medium', ['tijeras']),
  w('ob-09', 'Cepillo de dientes', 'everyday-objects', 'medium', ['cepillo dental']),
  w('ob-10', 'Mochila', 'everyday-objects', 'easy', ['bolso']),
  w('ob-11', 'Martillo', 'everyday-objects', 'medium'),
  w('ob-12', 'Almohada', 'everyday-objects', 'medium'),
  w('ob-13', 'Escoba', 'everyday-objects', 'easy'),
  w('ob-14', 'Botella', 'everyday-objects', 'easy'),
  w('ob-15', 'Candado', 'everyday-objects', 'medium'),
  w('ob-16', 'Plancha', 'everyday-objects', 'medium'),
  w('ob-17', 'Ventilador', 'everyday-objects', 'medium'),
  w('ob-18', 'Percha', 'everyday-objects', 'hard', ['gancho de ropa']),
  w('ob-19', 'Sacacorchos', 'everyday-objects', 'hard', ['destapador']),
  w('ob-20', 'Linterna', 'everyday-objects', 'medium'),

  // 3. Comida y bebidas (20)
  w('fo-01', 'Pizza', 'food-drinks', 'easy'),
  w('fo-02', 'Hamburguesa', 'food-drinks', 'easy'),
  w('fo-03', 'Helado', 'food-drinks', 'easy', ['cucurucho']),
  w('fo-04', 'Manzana', 'food-drinks', 'easy'),
  w('fo-05', 'Banana', 'food-drinks', 'easy', ['platano']),
  w('fo-06', 'Torta', 'food-drinks', 'easy', ['pastel']),
  w('fo-07', 'Café', 'food-drinks', 'easy', ['cafe', 'taza de cafe']),
  w('fo-08', 'Mate', 'food-drinks', 'medium'),
  w('fo-09', 'Empanada', 'food-drinks', 'medium'),
  w('fo-10', 'Sandía', 'food-drinks', 'easy', ['sandia']),
  w('fo-11', 'Sushi', 'food-drinks', 'medium'),
  w('fo-12', 'Papas fritas', 'food-drinks', 'medium', ['patatas fritas']),
  w('fo-13', 'Donas', 'food-drinks', 'medium', ['dona', 'rosquilla']),
  w('fo-14', 'Huevo frito', 'food-drinks', 'medium', ['huevo']),
  w('fo-15', 'Pochoclo', 'food-drinks', 'hard', ['palomitas', 'palomitas de maiz', 'canguil']),
  w('fo-16', 'Ananá', 'food-drinks', 'medium', ['pina', 'piña', 'anana']),
  w('fo-17', 'Taco', 'food-drinks', 'medium', ['tacos']),
  w('fo-18', 'Croissant', 'food-drinks', 'hard', ['medialuna']),
  w('fo-19', 'Brócoli', 'food-drinks', 'medium', ['brocoli']),
  w('fo-20', 'Limonada', 'food-drinks', 'hard', ['jugo de limon']),

  // 4. Deportes (18)
  w('sp-01', 'Fútbol', 'sports', 'easy', ['futbol', 'pelota de futbol']),
  w('sp-02', 'Básquet', 'sports', 'easy', ['basquet', 'baloncesto', 'basquetbol']),
  w('sp-03', 'Tenis', 'sports', 'easy'),
  w('sp-04', 'Natación', 'sports', 'medium', ['natacion', 'nadar']),
  w('sp-05', 'Boxeo', 'sports', 'medium'),
  w('sp-06', 'Golf', 'sports', 'medium'),
  w('sp-07', 'Ciclismo', 'sports', 'medium'),
  w('sp-08', 'Surf', 'sports', 'medium', ['surfear']),
  w('sp-09', 'Esquí', 'sports', 'hard', ['esqui', 'esquiar']),
  w('sp-10', 'Béisbol', 'sports', 'medium', ['beisbol']),
  w('sp-11', 'Vóley', 'sports', 'medium', ['voley', 'voleibol']),
  w('sp-12', 'Tiro con arco', 'sports', 'hard', ['arqueria']),
  w('sp-13', 'Patinaje', 'sports', 'hard', ['patinar']),
  w('sp-14', 'Bolos', 'sports', 'medium', ['bowling']),
  w('sp-15', 'Ping pong', 'sports', 'medium', ['tenis de mesa']),
  w('sp-16', 'Rugby', 'sports', 'hard'),
  w('sp-17', 'Escalada', 'sports', 'hard', ['escalar']),
  w('sp-18', 'Ajedrez', 'sports', 'medium'),

  // 5. Profesiones (18)
  w('pr-01', 'Médico', 'professions', 'easy', ['medico', 'doctor', 'doctora']),
  w('pr-02', 'Bombero', 'professions', 'easy'),
  w('pr-03', 'Cocinero', 'professions', 'easy', ['chef']),
  w('pr-04', 'Policía', 'professions', 'easy', ['policia']),
  w('pr-05', 'Astronauta', 'professions', 'medium'),
  w('pr-06', 'Pintor', 'professions', 'medium', ['artista']),
  w('pr-07', 'Dentista', 'professions', 'medium', ['odontologo']),
  w('pr-08', 'Músico', 'professions', 'medium', ['musico']),
  w('pr-09', 'Fotógrafo', 'professions', 'medium', ['fotografo']),
  w('pr-10', 'Maestro', 'professions', 'medium', ['profesor', 'maestra', 'docente']),
  w('pr-11', 'Veterinario', 'professions', 'hard'),
  w('pr-12', 'Carpintero', 'professions', 'hard'),
  w('pr-13', 'Mecánico', 'professions', 'medium', ['mecanico']),
  w('pr-14', 'Mago', 'professions', 'medium'),
  w('pr-15', 'Piloto', 'professions', 'medium', ['aviador']),
  w('pr-16', 'Detective', 'professions', 'hard', ['investigador']),
  w('pr-17', 'Arquitecto', 'professions', 'hard'),
  w('pr-18', 'Jardinero', 'professions', 'medium'),

  // 6. Lugares (18)
  w('pl-01', 'Playa', 'places', 'easy'),
  w('pl-02', 'Casa', 'places', 'easy', ['hogar']),
  w('pl-03', 'Hospital', 'places', 'easy'),
  w('pl-04', 'Escuela', 'places', 'medium', ['colegio']),
  w('pl-05', 'Faro', 'places', 'medium'),
  w('pl-06', 'Castillo', 'places', 'easy'),
  w('pl-07', 'Pirámide', 'places', 'medium', ['piramide']),
  w('pl-08', 'Cine', 'places', 'medium'),
  w('pl-09', 'Estadio', 'places', 'medium', ['cancha']),
  w('pl-10', 'Aeropuerto', 'places', 'hard'),
  w('pl-11', 'Museo', 'places', 'hard'),
  w('pl-12', 'Isla', 'places', 'easy'),
  w('pl-13', 'Circo', 'places', 'medium'),
  w('pl-14', 'Biblioteca', 'places', 'hard'),
  w('pl-15', 'Campamento', 'places', 'medium', ['camping']),
  w('pl-16', 'Zoológico', 'places', 'hard', ['zoologico', 'zoo']),
  w('pl-17', 'Iglesia', 'places', 'medium'),
  w('pl-18', 'Puente', 'places', 'easy'),

  // 7. Transportes (18)
  w('tr-01', 'Automóvil', 'transport', 'easy', ['auto', 'coche', 'carro', 'automovil']),
  w('tr-02', 'Bicicleta', 'transport', 'easy', ['bici']),
  w('tr-03', 'Avión', 'transport', 'easy', ['avion', 'aeroplano']),
  w('tr-04', 'Barco', 'transport', 'easy', ['buque']),
  w('tr-05', 'Tren', 'transport', 'easy', ['ferrocarril']),
  w('tr-06', 'Cohete', 'transport', 'easy', ['nave espacial']),
  w('tr-07', 'Helicóptero', 'transport', 'medium', ['helicoptero']),
  w('tr-08', 'Submarino', 'transport', 'medium'),
  w('tr-09', 'Moto', 'transport', 'easy', ['motocicleta']),
  w('tr-10', 'Globo aerostático', 'transport', 'medium', ['globo']),
  w('tr-11', 'Colectivo', 'transport', 'medium', ['autobus', 'bus', 'micro', 'omnibus']),
  w('tr-12', 'Camión', 'transport', 'medium', ['camion']),
  w('tr-13', 'Velero', 'transport', 'medium'),
  w('tr-14', 'Patineta', 'transport', 'medium', ['skate', 'monopatin']),
  w('tr-15', 'Ambulancia', 'transport', 'medium'),
  w('tr-16', 'Teleférico', 'transport', 'hard', ['teleferico']),
  w('tr-17', 'Tractor', 'transport', 'medium'),
  w('tr-18', 'Canoa', 'transport', 'hard', ['kayak']),

  // 8. Naturaleza (18)
  w('na-01', 'Árbol', 'nature', 'easy', ['arbol']),
  w('na-02', 'Sol', 'nature', 'easy'),
  w('na-03', 'Luna', 'nature', 'easy'),
  w('na-04', 'Montaña', 'nature', 'easy', ['montana']),
  w('na-05', 'Arcoíris', 'nature', 'easy', ['arcoiris']),
  w('na-06', 'Volcán', 'nature', 'medium', ['volcan']),
  w('na-07', 'Flor', 'nature', 'easy'),
  w('na-08', 'Cactus', 'nature', 'medium'),
  w('na-09', 'Cascada', 'nature', 'medium', ['catarata']),
  w('na-10', 'Tornado', 'nature', 'medium', ['huracan', 'remolino']),
  w('na-11', 'Nube', 'nature', 'easy'),
  w('na-12', 'Rayo', 'nature', 'medium', ['relampago']),
  w('na-13', 'Río', 'nature', 'medium', ['rio']),
  w('na-14', 'Desierto', 'nature', 'medium'),
  w('na-15', 'Hongo', 'nature', 'medium', ['seta', 'champinon']),
  w('na-16', 'Iceberg', 'nature', 'hard', ['tempano']),
  w('na-17', 'Aurora boreal', 'nature', 'hard'),
  w('na-18', 'Terremoto', 'nature', 'hard', ['sismo']),

  // 9. Películas y personajes (18)
  w('mv-01', 'Pirata', 'movies-characters', 'easy'),
  w('mv-02', 'Fantasma', 'movies-characters', 'easy'),
  w('mv-03', 'Robot', 'movies-characters', 'easy'),
  w('mv-04', 'Vampiro', 'movies-characters', 'medium', ['dracula']),
  w('mv-05', 'Sirena', 'movies-characters', 'medium'),
  w('mv-06', 'Superhéroe', 'movies-characters', 'medium', ['superheroe']),
  w('mv-07', 'Bruja', 'movies-characters', 'easy'),
  w('mv-08', 'Ninja', 'movies-characters', 'medium'),
  w('mv-09', 'Momia', 'movies-characters', 'medium'),
  w('mv-10', 'Dragón', 'movies-characters', 'medium', ['dragon']),
  w('mv-11', 'Extraterrestre', 'movies-characters', 'medium', ['alien', 'marciano']),
  w('mv-12', 'Payaso', 'movies-characters', 'easy'),
  w('mv-13', 'Princesa', 'movies-characters', 'easy'),
  w('mv-14', 'Dinosaurio', 'movies-characters', 'easy'),
  w('mv-15', 'Zombie', 'movies-characters', 'medium', ['zombi']),
  w('mv-16', 'Frankenstein', 'movies-characters', 'hard'),
  w('mv-17', 'Centauro', 'movies-characters', 'hard'),
  w('mv-18', 'Vaquero', 'movies-characters', 'medium', ['cowboy']),

  // 10. Acciones (18)
  w('ac-01', 'Dormir', 'actions', 'easy', ['durmiendo']),
  w('ac-02', 'Llorar', 'actions', 'easy', ['llorando']),
  w('ac-03', 'Correr', 'actions', 'easy', ['corriendo']),
  w('ac-04', 'Pescar', 'actions', 'medium', ['pescando']),
  w('ac-05', 'Cocinar', 'actions', 'medium', ['cocinando']),
  w('ac-06', 'Bailar', 'actions', 'medium', ['bailando']),
  w('ac-07', 'Cantar', 'actions', 'medium', ['cantando']),
  w('ac-08', 'Saltar', 'actions', 'easy', ['saltando']),
  w('ac-09', 'Leer', 'actions', 'medium', ['leyendo']),
  w('ac-10', 'Volar', 'actions', 'medium', ['volando']),
  w('ac-11', 'Regar', 'actions', 'medium', ['regando']),
  w('ac-12', 'Estornudar', 'actions', 'hard', ['estornudando']),
  w('ac-13', 'Aplaudir', 'actions', 'hard', ['aplaudiendo']),
  w('ac-14', 'Bostezar', 'actions', 'hard', ['bostezando']),
  w('ac-15', 'Malabarismo', 'actions', 'hard', ['malabares', 'hacer malabares']),
  w('ac-16', 'Patadas', 'actions', 'medium', ['patear', 'pateando']),
  w('ac-17', 'Soplar', 'actions', 'medium', ['soplando']),
  w('ac-18', 'Abrazar', 'actions', 'medium', ['abrazo', 'abrazando']),

  // 11. Objetos difíciles (16)
  w('ho-01', 'Microscopio', 'hard-objects', 'medium'),
  w('ho-02', 'Telescopio', 'hard-objects', 'medium'),
  w('ho-03', 'Brújula', 'hard-objects', 'medium', ['brujula']),
  w('ho-04', 'Reloj de arena', 'hard-objects', 'medium'),
  w('ho-05', 'Acordeón', 'hard-objects', 'hard', ['acordeon']),
  w('ho-06', 'Jeringa', 'hard-objects', 'medium'),
  w('ho-07', 'Estetoscopio', 'hard-objects', 'hard'),
  w('ho-08', 'Ancla', 'hard-objects', 'medium'),
  w('ho-09', 'Termómetro', 'hard-objects', 'medium', ['termometro']),
  w('ho-10', 'Catapulta', 'hard-objects', 'hard'),
  w('ho-11', 'Gramófono', 'hard-objects', 'hard', ['tocadiscos', 'gramofono']),
  w('ho-12', 'Binoculares', 'hard-objects', 'hard', ['largavistas', 'prismaticos']),
  w('ho-13', 'Imán', 'hard-objects', 'medium', ['iman']),
  w('ho-14', 'Semáforo', 'hard-objects', 'medium', ['semaforo']),
  w('ho-15', 'Extintor', 'hard-objects', 'hard', ['matafuegos']),
  w('ho-16', 'Máquina de escribir', 'hard-objects', 'hard', ['maquina de escribir']),

  // 12. Conceptos y situaciones (16)
  w('cs-01', 'Cumpleaños', 'concepts-situations', 'easy', ['cumpleanos', 'fiesta de cumpleanos']),
  w('cs-02', 'Gravedad', 'concepts-situations', 'hard'),
  w('cs-03', 'Equilibrio', 'concepts-situations', 'hard'),
  w('cs-04', 'Amor', 'concepts-situations', 'medium', ['enamorado']),
  w('cs-05', 'Miedo', 'concepts-situations', 'medium', ['susto', 'asustado']),
  w('cs-06', 'Silencio', 'concepts-situations', 'hard'),
  w('cs-07', 'Tráfico', 'concepts-situations', 'medium', ['trafico', 'embotellamiento', 'transito']),
  w('cs-08', 'Idea', 'concepts-situations', 'medium', ['ocurrencia']),
  w('cs-09', 'Pesadilla', 'concepts-situations', 'hard'),
  w('cs-10', 'Fuego artificial', 'concepts-situations', 'medium', ['fuegos artificiales', 'pirotecnia']),
  w('cs-11', 'Navidad', 'concepts-situations', 'easy'),
  w('cs-12', 'Atasco', 'concepts-situations', 'hard', ['embotellamiento']),
  w('cs-13', 'Invisibilidad', 'concepts-situations', 'hard', ['invisible']),
  w('cs-14', 'Tiempo', 'concepts-situations', 'hard'),
  w('cs-15', 'Fiesta', 'concepts-situations', 'medium'),
  w('cs-16', 'Sorpresa', 'concepts-situations', 'medium'),
];

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function filterMatchingDrawWords(config: DrawConfig): DrawWordEntry[] {
  const categorySet = new Set(config.categories);
  return DRAW_WORDS_DATABASE.filter((entry) => {
    if (!categorySet.has(entry.category)) {
      return false;
    }
    if (config.difficulty !== 'mixta' && entry.difficulty !== config.difficulty) {
      return false;
    }
    return true;
  });
}

export function selectTwoWordChoices(
  config: DrawConfig,
  usedWordIds: Set<string>,
): [DrawWordEntry, DrawWordEntry] | null {
  let pool = filterMatchingDrawWords(config);
  if (pool.length < 2) {
    // Respaldo seguro dentro de categorías elegidas si la dificultad sola tiene menos de 2 palabras
    const catSet = new Set(config.categories);
    pool = DRAW_WORDS_DATABASE.filter((e) => catSet.has(e.category));
  }
  if (pool.length < 2) {
    pool = [...DRAW_WORDS_DATABASE];
  }

  let available = config.avoidRepeats
    ? pool.filter((entry) => !usedWordIds.has(entry.id))
    : pool;

  if (available.length < 2) {
    // Limpiar solo los ids del pool actual si ya se agotaron las palabras nuevas
    for (const entry of pool) {
      usedWordIds.delete(entry.id);
    }
    available = pool;
  }

  const shuffled = shuffleArray(available);
  const first = shuffled[0];
  if (!first) {
    return null;
  }
  // Intentar ofrecer una segunda palabra de distinta categoría cuando sea posible
  const differentCat = shuffled.find(
    (entry) => entry.id !== first.id && entry.category !== first.category,
  );
  const second = differentCat ?? shuffled.find((entry) => entry.id !== first.id);
  if (!second) {
    return null;
  }
  return [first, second];
}

export function isDrawGuessMatch(rawGuess: string, wordEntry: DrawWordEntry): boolean {
  const normalizedGuess = normalizeDrawGuess(rawGuess);
  if (!normalizedGuess) {
    return false;
  }

  if (normalizeDrawGuess(wordEntry.word) === normalizedGuess) {
    return true;
  }

  for (const synonym of wordEntry.synonyms) {
    if (normalizeDrawGuess(synonym) === normalizedGuess) {
      return true;
    }
  }

  return false;
}
