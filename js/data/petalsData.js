// ====================================================================
// DATOS DEL LIRIO SECRETO
// ====================================================================
// Cómo personalizar con tus assets reales:
// 1. Pétalos: Guarda tus PNGs transparentes (recortes reales orientados
//    hacia arriba con la base abajo) en `assets/petals/` y pon la ruta
//    en la propiedad `petalImage` (ej: "assets/petals/petalo-1.png").
//    Si `petalImage` es null, se usa la forma orgánica SVG de prueba.
// 2. Letras del código: En PUZZLE_TILES puedes asignar una imagen
//    recortada a `image` (ej: "assets/letters/P.png"). Si es null,
//    se renderiza la ficha de papel tipográfica.
// ====================================================================

window.LILY_CONFIG = {
  secretCode: ['P', 'A', 'N'],

  // Piezas disponibles para arrastrar o tocar (desordenadas)
  puzzleTiles: [
    { id: 'tile-a', value: 'A', image: null },
    { id: 'tile-r', value: 'R', image: null },
    { id: 'tile-p', value: 'P', image: null },
    { id: 'tile-o', value: 'O', image: null },
    { id: 'tile-n', value: 'N', image: null },
    { id: 'tile-l', value: 'L', image: null }
  ],

  // 6 Pétalos del Lirio (3 externos + 3 internos)
  // Cada pétalo tiene un perfil sutil de torsión 3D (`twist`) para que la
  // propia curvatura deforme orgánicamente los bordes sin simetría artificial.
  petals: [
    {
      id: 1,
      layer: 'outer', // 'outer' (0°, 120°, 240°) o 'inner' (60°, 180°, 300°)
      angle: 0,
      delayOffset: 0.00,
      twist: [1.5, -3.5, 4.0, -2.5, 2.0, -1.5],
      petalImage: "assets/petals/petalo-1.png",
      subtitle: "Pétalo I",
      title: "Para ti",
      dateNote: "",
      letter: `Hola princesita de mi corazón.\n\nEste regalo lo hice especialmente para tí y espero que te esté gustando lo que ves.\n\nGenuinamente haría cualquier cosa que esté a mi alcance para verte completamente feliz, y pues, a sabiendas que no puedo verte cuando quiera para poder darte cositas bonitas, decidí hacerte este hermoso lirio.\n\nPuedes explorar todo la escena ver el modelo, quizás le vaya agregando cosas en un futuro para que este regalito sea algo especial que dure toda la vida.\n\nFeliz cumpleaños mi niña bonita.`,
      photo: null // Opcional: "assets/photos/recuerdo-1.jpg"
    },
    {
      id: 2,
      layer: 'inner',
      angle: 60,
      delayOffset: 0.22,
      twist: [-1.2, 3.0, -4.5, 3.5, -2.0, 2.5],
      petalImage: "assets/petals/petalo-2.png",
      subtitle: "Pétalo II",
      title: "Tus penas",
      dateNote: "",
      letter: `Me gustan mucho tus ojos y tu mirada, y es que, dentro de ella puedo observar todas tus penas y malas experiencias, las vivencias que te hicieron mas fuerte en el camino que te llevó hacia aquí.\n\nPuedo ver los 19 años que han pasado con todo detalle y todo lo que te aflige y disgusta, puedo ver aquello que no te deja dormir o te hace molestar por la ansiedad.\n\nPero no me gustan por eso, sino por que, a pesar de aquello puedo observar esos rayos enormes de felicidad que expulsan cuando te hago reír y te sientes bien, cuando pasas buenos momentos y cuando me ves por primera vez en el dia.\n\nCuando tus penas se convierten en sonrisas, es mi momento favorito del dia.\n\nTe amo mi bebé preciosa.`,
      photo: null
    },
    {
      id: 3,
      layer: 'outer',
      angle: 120,
      delayOffset: 0.08,
      twist: [-1.8, 4.0, -3.0, 4.5, -3.0, 1.5],
      petalImage: "assets/petals/petalo-3.png",
      subtitle: "Pétalo III",
      title: "Los pequeños detalles tuyos",
      dateNote: "Lo que observo en silencio",
      letter: `Me sé tus gestos de memoria: la forma en que te emocionas contando algo que te apasiona, tu voz cuando recién te despiertas y esa ternura que no puedes esconder aunque intentes hacerte la seria.\n\nTodo eso me enamora todos los días un poquito más.`,
      photo: null
    },
    {
      id: 4,
      layer: 'inner',
      angle: 180,
      delayOffset: 0.28,
      twist: [1.0, -4.0, 3.5, -3.0, 4.0, -2.0],
      petalImage: "assets/petals/petalo-4.png",
      subtitle: "Pétalo IV",
      title: "Nuestras risas guardadas",
      dateNote: "Archivo secreto",
      letter: `Hay momentos contigo que sigo recordando de la nada y me hacen sonreír solo.\n\nGracias por ser mi cómplice, mi calma cuando los días pesan y la persona con la que quiero seguir coleccionando anécdotas raras y bonitas.`,
      photo: null
    },
    {
      id: 5,
      layer: 'outer',
      angle: 240,
      delayOffset: 0.14,
      twist: [1.2, 2.5, -4.0, 3.0, -2.5, 3.0],
      petalImage: "assets/petals/petalo-5.png",
      subtitle: "Pétalo V",
      title: "Lo mucho que te admiro",
      dateNote: "Para que nunca lo olvides",
      letter: `Más allá de lo hermosa que eres, admiro tu fuerza, tu corazón noble y la manera en que luchas por tus metas.\n\nEstoy profundamente orgulloso de la mujer que eres y de verte crecer cada año.`,
      photo: null
    },
    {
      id: 6,
      layer: 'inner',
      angle: 300,
      delayOffset: 0.34,
      twist: [-1.5, -2.5, 4.5, -3.5, 2.5, -2.5],
      petalImage: "assets/petals/petalo-6.png",
      subtitle: "Pétalo VI",
      title: "Cartas de cada día",
      dateNote: "",
      letter: `Negrita, espero que te hayan gustado las cartas que hice para ti.\n\nLas hice con todo mi corazón y, lo más importante, las hice en momentos en los cuales pensé muchas cosas bonitas de ti.\n\nSe me hace diferente, pues siento que los dos nos tratamos muy bonito todo el rato y a cada rato, y eso me hace sentir muy bien también porque, a pesar de que las cartas son muy bonitas, todos nuestros días también son cartas muy bonitas que cada día leemos.\n\nCartas que nos hacen sentir tristes a veces, cartas que a veces nos hacen enojar, pero son las cartas de amor más bonitas que he leído en toda mi vida.\n\nEstoy muy agradecido de haberme encontrado contigo en la vida, como siempre digo, y espero que este año que viene, junto con tu cumpleaños y Año Nuevo, puedas agarrar un pedacito más de vida para tu corazón y así quedes feliz para la eternidad.\n\nTe amo, mi negrita hermosa.\n\nFeliz cumpleaños.`,
      photo: null
    }
  ]
};
