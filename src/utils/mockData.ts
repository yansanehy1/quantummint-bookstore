import { Book, SegmentType, User, Subscription, Transaction, Review } from '../types/types';

export const INITIAL_BOOKS: Book[] = [
  {
    id: 'qm-book-1',
    title: 'Quantum Mechanics & Relativity in Practice',
    author: 'Dr. Elena Vance',
    category: 'Science',
    genre: 'Physics',
    description: 'A comprehensive educational guide covering core quantum mechanics, wave-particle duality, and Einstein’s special relativity with step-by-step formula breakdown for WASSCE & undergraduate STEM students.',
    coverUrl: 'icon:sparkles',
    price: 15.0,
    rating: 4.9,
    status: 'published',
    pageCount: 320,
    totalDuration: 1840,
    creatorId: 'seller-1',
    createdAt: '2026-02-15T10:00:00Z',
    reviews: [
      {
        id: 'rev-1',
        userId: 'user-1',
        userName: 'Fatmata Conteh',
        rating: 5,
        comment: 'The audio step-by-step formula explanations made understanding Schrödinger equation so intuitive!',
        date: '2026-03-01'
      }
    ],
    chapters: [
      {
        id: 'ch-1',
        title: 'Chapter 1: Foundations of Quantum Theory',
        duration: 480,
        order: 1,
        text: 'Welcome to the quantum realm. Energy is not continuous but comes in discrete packets called quanta.'
      },
      {
        id: 'ch-2',
        title: 'Chapter 2: Mass-Energy Equivalence & Relativity',
        duration: 620,
        order: 2,
        text: 'Einstein revolutionized our concept of spacetime and energy equivalence.'
      }
    ],
    content: [
      {
        id: 'seg-1',
        text: 'Welcome to Chapter 1: Foundations of Quantum Theory. Energy at microscopic scales is emitted and absorbed in quantized packets known as photons.',
        type: SegmentType.TEXT,
        visualContent: 'Energy is quantized: E = h\\nu',
        duration: 8
      },
      {
        id: 'seg-2',
        text: 'The fundamental equation connecting energy E, Planck constant h, and frequency nu is expressed as:',
        type: SegmentType.FORMULA,
        visualContent: 'E = h \\nu = \\hbar \\omega',
        visualDescription: 'Planck-Einstein relation showing energy quantization',
        duration: 10
      },
      {
        id: 'seg-3',
        text: 'Step 1: First, calculate the angular frequency omega from the linear frequency nu.',
        type: SegmentType.STEP,
        visualContent: '\\omega = 2\\pi \\nu',
        visualDescription: 'Step 1: Frequency to angular frequency conversion',
        duration: 6
      },
      {
        id: 'seg-4',
        text: 'In 1905, Albert Einstein extended this concept to show that mass and energy are directly interchangeable.',
        type: SegmentType.TEXT,
        visualContent: 'Mass-Energy Equivalence Principle',
        duration: 7
      },
      {
        id: 'seg-5',
        text: 'The famous mass-energy relationship relates rest energy E to invariant mass m and the speed of light c squared.',
        type: SegmentType.FORMULA,
        visualContent: 'E = m c^2',
        visualDescription: 'Einstein mass-energy equivalence formula',
        duration: 9
      },
      {
        id: 'seg-6',
        text: 'When quantum particles travel, their wave function Psi evolves according to the time-dependent Schrödinger equation:',
        type: SegmentType.FORMULA,
        visualContent: 'i \\hbar \\frac{\\partial}{\\partial t} \\Psi(\\mathbf{r}, t) = \\hat{H} \\Psi(\\mathbf{r}, t)',
        visualDescription: 'Time-dependent Schrödinger wave equation',
        duration: 14
      },
      {
        id: 'seg-7',
        text: 'Notice how the Hamiltonian operator H acts as the total energy generator for the quantum state.',
        type: SegmentType.STEP,
        visualContent: '\\hat{H} = -\\frac{\\hbar^2}{2m}\\nabla^2 + V(\\mathbf{r})',
        visualDescription: 'Hamiltonian operator breakdown into kinetic and potential energy',
        duration: 11
      }
    ]
  },
  {
    id: 'qm-book-2',
    title: 'Advanced Calculus & Vector Analysis',
    author: 'Prof. Marcus Thorne',
    category: 'Mathematics',
    genre: 'Mathematics',
    description: 'Master multivariable calculus, line integrals, Stokes theorem, and vector fields with interactive visual graphs and clear spoken pronunciations.',
    coverUrl: 'icon:ruler',
    price: 18.0,
    rating: 4.8,
    status: 'published',
    pageCount: 410,
    totalDuration: 2400,
    creatorId: 'seller-1',
    createdAt: '2026-01-20T10:00:00Z',
    reviews: [
      {
        id: 'rev-2',
        userId: 'user-2',
        userName: 'Mohamed Kamara',
        rating: 5,
        comment: 'Indispensable for WASSCE and engineering prep.',
        date: '2026-02-14'
      }
    ],
    chapters: [
      {
        id: 'ch-201',
        title: 'Chapter 1: Gradient, Divergence, and Curl',
        duration: 540,
        order: 1
      }
    ],
    content: [
      {
        id: 'seg-201',
        text: 'Vector calculus extends ordinary differential calculus to multidimensional vector fields.',
        type: SegmentType.TEXT,
        visualContent: 'Vector Calculus Fundamentals',
        duration: 7
      },
      {
        id: 'seg-202',
        text: 'The del operator nabla defines spatial derivatives in three dimensions.',
        type: SegmentType.FORMULA,
        visualContent: '\\nabla = \\hat{i}\\frac{\\partial}{\\partial x} + \\hat{j}\\frac{\\partial}{\\partial y} + \\hat{k}\\frac{\\partial}{\\partial z}',
        visualDescription: 'Vector differential operator Del',
        duration: 10
      },
      {
        id: 'seg-203',
        text: 'The fundamental theorem of calculus in two dimensions is Green theorem:',
        type: SegmentType.FORMULA,
        visualContent: '\\oint_C (L\\,dx + M\\,dy) = \\iint_D \\left(\\frac{\\partial M}{\\partial x} - \\frac{\\partial L}{\\partial y}\\right) dx\\,dy',
        visualDescription: 'Green Theorem converting line integral to double integral',
        duration: 12
      }
    ]
  },
  {
    id: 'qm-book-3',
    title: 'Organic Chemistry Principles & Mechanisms',
    author: 'Dr. Sarah Kamara',
    category: 'Science',
    genre: 'Chemistry',
    description: 'Reaction pathways, electron pushing, functional groups, and chemical kinetics tailored for West African Senior School Certificate Examination (WASSCE).',
    coverUrl: 'icon:book',
    price: 12.0,
    rating: 4.7,
    status: 'published',
    pageCount: 280,
    totalDuration: 1600,
    creatorId: 'seller-2',
    createdAt: '2026-03-05T10:00:00Z',
    reviews: [],
    chapters: [
      {
        id: 'ch-301',
        title: 'Chapter 1: Alkanes, Alkenes, and Hydrocarbons',
        duration: 400,
        order: 1
      }
    ],
    content: [
      {
        id: 'seg-301',
        text: 'Hydrocarbons form the bedrock of organic chemistry in fuels, pharmaceuticals, and synthetic materials.',
        type: SegmentType.TEXT,
        visualContent: 'C_n H_{2n+2}',
        duration: 7
      },
      {
        id: 'seg-302',
        text: 'The combustion of methane balances with oxygen to yield carbon dioxide and water vapor:',
        type: SegmentType.FORMULA,
        visualContent: '\\text{CH}_4 + 2\\text{O}_2 \\longrightarrow \\text{CO}_2 + 2\\text{H}_2\\text{O}',
        visualDescription: 'Stoichiometric combustion equation for methane',
        duration: 9
      }
    ]
  },
  {
    id: 'qm-book-4',
    title: 'Foundations of Genetics & Molecular Biology',
    author: 'Dr. Amadu Jalloh',
    category: 'Science',
    genre: 'Biology',
    description: 'DNA replication, transcription, translation, Mendelian genetics, and biotechnology principles explained with interactive audio and visual illustrations.',
    coverUrl: 'icon:library',
    price: 14.0,
    rating: 4.9,
    status: 'published',
    pageCount: 340,
    totalDuration: 1950,
    creatorId: 'seller-2',
    createdAt: '2026-02-28T10:00:00Z',
    reviews: [],
    chapters: [
      {
        id: 'ch-401',
        title: 'Chapter 1: The Central Dogma of Molecular Biology',
        duration: 520,
        order: 1
      }
    ],
    content: [
      {
        id: 'seg-401',
        text: 'The central dogma states that genetic information flows from DNA to RNA to protein.',
        type: SegmentType.TEXT,
        visualContent: '\\text{DNA} \\xrightarrow{\\text{Transcription}} \\text{mRNA} \\xrightarrow{\\text{Translation}} \\text{Protein}',
        duration: 8
      }
    ]
  },
  {
    id: 'qm-book-5',
    title: 'Sierra Leone Secondary Science Core (WASSCE)',
    author: 'Ministry of Education Curriculum Board',
    category: 'Science',
    genre: 'General Science',
    description: 'Complete syllabus guide for Junior and Senior Secondary Science with sample exam questions, formula breakdowns, and audio lectures.',
    coverUrl: 'icon:book',
    price: 10.0,
    rating: 4.9,
    status: 'published',
    pageCount: 390,
    totalDuration: 2200,
    creatorId: 'seller-1',
    createdAt: '2026-01-10T10:00:00Z',
    reviews: [],
    chapters: [
      {
        id: 'ch-501',
        title: 'Chapter 1: Physical Quantities, Units and Measurements',
        duration: 450,
        order: 1
      }
    ],
    content: [
      {
        id: 'seg-501',
        text: 'Fundamental quantities include mass, length, time, electric current, temperature, amount of substance, and luminous intensity.',
        type: SegmentType.TEXT,
        visualContent: 'SI Base Units',
        duration: 8
      }
    ]
  }
];

export const MOCK_USERS: Record<string, User> = {
  learner: {
    id: 'user-learner-1',
    name: 'Sahr Yansaneh',
    email: 'learner@quantummint.com',
    role: 'learner',
    walletBalance: {
      sll: 2500000,
      usd: 120.0
    },
    status: 'Active',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
  },
  seller: {
    id: 'user-seller-1',
    name: 'Dr. Elena Vance (Author & Educator)',
    email: 'creator@quantummint.com',
    role: 'seller',
    walletBalance: {
      sll: 8400000,
      usd: 420.0
    },
    status: 'Active',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
  },
  admin: {
    id: 'user-admin-1',
    name: 'System Administrator',
    email: 'admin@quantummint.com',
    role: 'admin',
    walletBalance: {
      sll: 15000000,
      usd: 750.0
    },
    status: 'Active',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'
  }
};
