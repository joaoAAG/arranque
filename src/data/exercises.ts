import type { Exercise, MuscleGroup, Equipment } from '../db/schema';

/**
 * Editable exercise library (seed).
 * - Keep `id` stable: templates and history reference it.
 * - Bump SEED_VERSION after editing so existing installs pick up the changes.
 * - UI text is pt-PT.
 */
export const SEED_VERSION = 1;

type SeedExercise = Omit<Exercise, 'source'>;

export const GROUP_LABELS: Record<MuscleGroup, string> = {
  legs: 'Pernas',
  chest: 'Peito',
  back: 'Costas',
  shoulders: 'Ombros',
  arms: 'Braços',
  core: 'Core',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  machine: 'Máquina',
  cable: 'Cabo',
  dumbbell: 'Halteres',
  bodyweight: 'Peso do corpo',
};

export const SEED_EXERCISES: SeedExercise[] = [
  // ── Legs ──────────────────────────────────────────────
  {
    id: 'leg-press',
    name: 'Leg press',
    group: 'legs',
    equipment: 'machine',
    description:
      'Costas e cabeça bem apoiadas, pés à largura dos ombros a meio da plataforma. Desce de forma controlada até os joelhos fazerem cerca de 90° e empurra com os calcanhares.',
    muscles: ['Quadríceps', 'Glúteos', 'Isquiotibiais'],
    commonMistakes: [
      'Bloquear os joelhos em extensão total no topo',
      'Descer tanto que a zona lombar descola do encosto',
      'Deixar os joelhos fugirem para dentro',
    ],
  },
  {
    id: 'leg-extension',
    name: 'Extensão de pernas',
    group: 'legs',
    equipment: 'machine',
    description:
      'Ajusta o encosto para que o joelho fique alinhado com o eixo da máquina e o rolo sobre os tornozelos. Estica as pernas até quase à extensão total e desce devagar.',
    muscles: ['Quadríceps'],
    commonMistakes: ['Dar balanço com o corpo', 'Deixar o peso cair na descida', 'Eixo da máquina desalinhado com o joelho'],
  },
  {
    id: 'leg-curl',
    name: 'Flexão de pernas (leg curl)',
    group: 'legs',
    equipment: 'machine',
    description:
      'Sentado ou deitado, com o rolo logo acima dos calcanhares. Dobra os joelhos puxando o rolo em direção aos glúteos e volta devagar.',
    muscles: ['Isquiotibiais', 'Gémeos'],
    commonMistakes: ['Levantar a anca do banco', 'Movimentos rápidos e sem controlo', 'Amplitude incompleta'],
  },
  {
    id: 'hip-adduction',
    name: 'Adutores (máquina)',
    group: 'legs',
    equipment: 'machine',
    description: 'Sentado com as costas apoiadas, almofadas na parte interior dos joelhos. Junta as pernas de forma controlada e abre devagar.',
    muscles: ['Adutores'],
    commonMistakes: ['Abrir demasiado logo no início', 'Deixar as almofadas bater no fim'],
  },
  {
    id: 'hip-abduction',
    name: 'Abdutores (máquina)',
    group: 'legs',
    equipment: 'machine',
    description: 'Sentado com as costas apoiadas, almofadas na parte exterior dos joelhos. Afasta as pernas, segura um instante e volta devagar.',
    muscles: ['Glúteo médio', 'Abdutores'],
    commonMistakes: ['Inclinar o tronco para a frente para ganhar força', 'Usar impulso'],
  },
  {
    id: 'calf-raise-machine',
    name: 'Gémeos na máquina',
    group: 'legs',
    equipment: 'machine',
    description:
      'Ponta dos pés na plataforma, calcanhares no ar. Sobe o mais alto possível em pontas, segura 1 segundo e desce até sentir alongar.',
    muscles: ['Gémeos', 'Sóleo'],
    commonMistakes: ['Movimento curto e rápido', 'Dobrar os joelhos para ajudar'],
  },
  {
    id: 'goblet-squat',
    name: 'Agachamento goblet',
    group: 'legs',
    equipment: 'dumbbell',
    description:
      'Segura um halter junto ao peito. Pés à largura dos ombros, senta-te para trás e para baixo mantendo o peito erguido, e sobe empurrando o chão.',
    muscles: ['Quadríceps', 'Glúteos', 'Core'],
    commonMistakes: ['Calcanhares a levantar do chão', 'Costas arredondadas', 'Joelhos a fugirem para dentro'],
  },
  {
    id: 'romanian-deadlift-db',
    name: 'Peso morto romeno (halteres)',
    group: 'legs',
    equipment: 'dumbbell',
    description:
      'Em pé, halteres à frente das coxas, joelhos ligeiramente fletidos. Leva a anca para trás descendo os halteres junto às pernas até sentir alongar a parte de trás da coxa, e volta a subir.',
    muscles: ['Isquiotibiais', 'Glúteos', 'Lombares'],
    commonMistakes: ['Arredondar as costas', 'Afastar os halteres das pernas', 'Transformar o movimento num agachamento'],
  },
  {
    id: 'lunge',
    name: 'Afundo (lunge)',
    group: 'legs',
    equipment: 'bodyweight',
    description:
      'Dá um passo largo à frente e desce até ambos os joelhos fazerem cerca de 90°. Empurra com o pé da frente para voltar. Alterna as pernas. Podes segurar halteres quando ficar fácil.',
    muscles: ['Quadríceps', 'Glúteos'],
    commonMistakes: ['Passo demasiado curto', 'Joelho da frente a fugir para dentro', 'Tronco inclinado para a frente'],
  },
  {
    id: 'glute-bridge',
    name: 'Ponte de glúteos',
    group: 'legs',
    equipment: 'bodyweight',
    description: 'Deitado de costas, joelhos dobrados e pés no chão. Sobe a anca até alinhar ombros, anca e joelhos, aperta os glúteos 1 segundo e desce.',
    muscles: ['Glúteos', 'Isquiotibiais'],
    commonMistakes: ['Arquear a zona lombar em vez de usar os glúteos', 'Pés demasiado longe do corpo'],
  },

  // ── Chest ─────────────────────────────────────────────
  {
    id: 'chest-press-machine',
    name: 'Chest press (máquina)',
    group: 'chest',
    equipment: 'machine',
    description:
      'Ajusta o banco para que as pegas fiquem à altura do meio do peito. Omoplatas encostadas, empurra até quase esticar os braços e volta devagar.',
    muscles: ['Peitoral', 'Tríceps', 'Deltoide anterior'],
    commonMistakes: ['Banco demasiado alto ou baixo', 'Ombros a subirem em direção às orelhas', 'Bloquear os cotovelos'],
  },
  {
    id: 'pec-deck',
    name: 'Peck deck (aberturas)',
    group: 'chest',
    equipment: 'machine',
    description: 'Costas apoiadas, cotovelos ligeiramente fletidos. Junta os braços à frente do peito num arco e abre devagar até sentir alongar.',
    muscles: ['Peitoral'],
    commonMistakes: ['Abrir demasiado para trás', 'Usar balanço', 'Esticar totalmente os cotovelos'],
  },
  {
    id: 'incline-push-up',
    name: 'Flexões inclinadas',
    group: 'chest',
    equipment: 'bodyweight',
    description:
      'Mãos num banco ou barra elevada, corpo em linha reta da cabeça aos pés. Desce o peito até ao apoio e empurra. Quanto mais baixo o apoio, mais difícil.',
    muscles: ['Peitoral', 'Tríceps', 'Core'],
    commonMistakes: ['Anca a descair', 'Cotovelos muito abertos', 'Amplitude curta'],
  },

  // ── Back ──────────────────────────────────────────────
  {
    id: 'lat-pulldown',
    name: 'Puxada à frente',
    group: 'back',
    equipment: 'cable',
    description:
      'Sentado com as coxas presas, pega na barra um pouco mais aberta que os ombros. Puxa a barra até à parte de cima do peito, levando os cotovelos para baixo, e sobe devagar.',
    muscles: ['Grande dorsal', 'Bíceps', 'Romboides'],
    commonMistakes: ['Puxar atrás da cabeça', 'Inclinar muito o tronco para trás', 'Encolher os ombros'],
  },
  {
    id: 'seated-row-machine',
    name: 'Remada sentada (máquina)',
    group: 'back',
    equipment: 'machine',
    description: 'Peito apoiado na almofada. Puxa as pegas em direção ao corpo juntando as omoplatas e volta devagar com os braços esticados.',
    muscles: ['Romboides', 'Grande dorsal', 'Trapézio médio', 'Bíceps'],
    commonMistakes: ['Afastar o peito da almofada', 'Puxar só com os braços', 'Encolher os ombros'],
  },
  {
    id: 'cable-row',
    name: 'Remada baixa no cabo',
    group: 'back',
    equipment: 'cable',
    description:
      'Sentado, pés apoiados, joelhos ligeiramente dobrados, costas direitas. Puxa a pega até ao abdómen com os cotovelos junto ao corpo e estica os braços devagar.',
    muscles: ['Grande dorsal', 'Romboides', 'Bíceps'],
    commonMistakes: ['Balançar o tronco para a frente e para trás', 'Arredondar as costas'],
  },
  {
    id: 'assisted-pull-up',
    name: 'Elevações assistidas',
    group: 'back',
    equipment: 'machine',
    description:
      'Joelhos na plataforma de assistência (mais peso = mais ajuda). Puxa até o queixo passar a barra e desce de forma controlada até esticar os braços.',
    muscles: ['Grande dorsal', 'Bíceps', 'Antebraços'],
    commonMistakes: ['Descer de repente', 'Amplitude incompleta', 'Usar balanço das pernas'],
  },
  {
    id: 'back-extension',
    name: 'Extensão lombar (hiperextensão)',
    group: 'back',
    equipment: 'machine',
    description: 'Anca apoiada na almofada, braços cruzados no peito. Desce o tronco com as costas direitas e sobe até o corpo ficar em linha.',
    muscles: ['Lombares', 'Glúteos', 'Isquiotibiais'],
    commonMistakes: ['Subir além da linha do corpo (hiperextensão excessiva)', 'Movimentos bruscos'],
  },

  // ── Shoulders ─────────────────────────────────────────
  {
    id: 'shoulder-press-machine',
    name: 'Shoulder press (máquina)',
    group: 'shoulders',
    equipment: 'machine',
    description: 'Pegas à altura dos ombros, costas apoiadas. Empurra para cima até quase esticar os braços e desce devagar.',
    muscles: ['Deltoides', 'Tríceps'],
    commonMistakes: ['Arquear a zona lombar', 'Bloquear os cotovelos', 'Banco mal ajustado'],
  },
  {
    id: 'lateral-raise-db',
    name: 'Elevação lateral (halteres)',
    group: 'shoulders',
    equipment: 'dumbbell',
    description: 'Em pé, halteres leves ao lado do corpo, cotovelos ligeiramente fletidos. Sobe os braços para os lados até à altura dos ombros e desce devagar.',
    muscles: ['Deltoide lateral'],
    commonMistakes: ['Usar peso a mais e dar balanço', 'Subir acima dos ombros', 'Encolher os ombros'],
  },
  {
    id: 'face-pull',
    name: 'Face pull (cabo)',
    group: 'shoulders',
    equipment: 'cable',
    description: 'Corda à altura da cara. Puxa as pontas da corda em direção à testa, abrindo os cotovelos para os lados, e volta devagar.',
    muscles: ['Deltoide posterior', 'Trapézio', 'Rotadores'],
    commonMistakes: ['Puxar para o pescoço', 'Inclinar o tronco para trás'],
  },

  // ── Arms ──────────────────────────────────────────────
  {
    id: 'triceps-pushdown',
    name: 'Extensão de tríceps no cabo',
    group: 'arms',
    equipment: 'cable',
    description: 'Cotovelos colados ao corpo, pega na barra ou corda. Estica os braços para baixo e volta até cerca de 90° sem mexer os cotovelos.',
    muscles: ['Tríceps'],
    commonMistakes: ['Afastar os cotovelos do corpo', 'Usar o peso do corpo para empurrar'],
  },
  {
    id: 'biceps-curl-machine',
    name: 'Curl de bíceps (máquina)',
    group: 'arms',
    equipment: 'machine',
    description: 'Braços apoiados na almofada, axilas encostadas ao topo. Dobra os cotovelos até cima e desce devagar até quase esticar.',
    muscles: ['Bíceps', 'Braquial'],
    commonMistakes: ['Levantar os braços da almofada', 'Descer sem controlo'],
  },
  {
    id: 'biceps-curl-db',
    name: 'Curl de bíceps (halteres)',
    group: 'arms',
    equipment: 'dumbbell',
    description: 'Em pé, halteres ao lado do corpo com as palmas para a frente. Dobra os cotovelos sem os mexer do sítio e desce devagar.',
    muscles: ['Bíceps'],
    commonMistakes: ['Balançar o tronco', 'Cotovelos a avançarem'],
  },
  {
    id: 'assisted-dip',
    name: 'Dips assistidos',
    group: 'arms',
    equipment: 'machine',
    description: 'Joelhos na plataforma de assistência, mãos nas barras paralelas. Desce até os cotovelos fazerem cerca de 90° e empurra para cima.',
    muscles: ['Tríceps', 'Peitoral', 'Deltoide anterior'],
    commonMistakes: ['Descer demasiado', 'Ombros a subirem para as orelhas'],
  },

  // ── Core ──────────────────────────────────────────────
  {
    id: 'ab-crunch-machine',
    name: 'Abdominal na máquina',
    group: 'core',
    equipment: 'machine',
    description: 'Sentado, pega nas pegas ou apoia o peito na almofada. Enrola o tronco para a frente contraindo o abdómen e volta devagar.',
    muscles: ['Reto abdominal'],
    commonMistakes: ['Puxar com os braços', 'Peso a mais e amplitude curta'],
  },
  {
    id: 'plank',
    name: 'Prancha',
    group: 'core',
    equipment: 'bodyweight',
    description:
      'Antebraços no chão, cotovelos debaixo dos ombros, corpo em linha reta. Aperta abdómen e glúteos e mantém a posição (começa com 20–30 s).',
    muscles: ['Core', 'Ombros', 'Glúteos'],
    commonMistakes: ['Anca demasiado alta ou a descair', 'Prender a respiração'],
  },
  {
    id: 'dead-bug',
    name: 'Dead bug',
    group: 'core',
    equipment: 'bodyweight',
    description:
      'Deitado de costas, braços esticados para o teto e joelhos a 90°. Estica um braço e a perna oposta devagar, mantendo a lombar colada ao chão, e alterna.',
    muscles: ['Core profundo', 'Reto abdominal'],
    commonMistakes: ['Lombar a descolar do chão', 'Fazer depressa'],
  },
];
