import serverBannerDev from '../assets/images/server_banner_dev_1796374915449.jpg';
import showcaseUiPreview from '../assets/images/showcase_ui_preview_1796374916268.jpg';
import showcaseGameArena from '../assets/images/showcase_game_arena_1796374917408.jpg';
import showcaseDesignStudy from '../assets/images/showcase_design_study_1796374917409.jpg';
import showcaseLofiStudy from '../assets/images/showcase_lofi_study_1796374919234.jpg';
import type { ChatMessage, PersistedState, StickerDef, UserProfile } from '../types';

export const STORAGE_KEY = 'cordmn_discord_state_v1';

export const GENERATED_MEDIA = {
  serverBannerDev,
  showcaseUiPreview,
  showcaseGameArena,
  showcaseDesignStudy,
  showcaseLofiStudy,
};

export const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Түгээмэл',
    emojis: ['👍', '❤️', '🔥', '😂', '🎉', '🙌', '🚀', '💯', '👀', '✨', '😎', '🤝'],
  },
  {
    label: 'Инээмсэглэл',
    emojis: ['😀', '😄', '😁', '😅', '🤣', '😊', '🙂', '😉', '🤔', '😮', '🥳', '🤯', '😴', '🥹', '🫡', '🫠'],
  },
  {
    label: 'Гар ба сэтгэл',
    emojis: ['👏', '💪', '🙏', '✌️', '👌', '🫶', '💜', '💙', '💚', '🧡', '⚡', '⭐', '🏆', '🎯', '💡', '✅'],
  },
  {
    label: 'Код ба тоглоом',
    emojis: ['💻', '⌨️', '🎧', '🎮', '🕹️', '🖥️', '📱', '☕', '🍵', '🍕', '🎵', '🎨', '📸', '📌', '🔧', '🐛'],
  },
];

export const STICKERS: StickerDef[] = [
  {
    id: 'stk_gg',
    label: 'Сайн тоглолоо!',
    subtitle: 'Гайхалтай тоглолт',
    bg: '#3f48b8',
    accent: '#8ea1ff',
    emoji: '🏆',
  },
  {
    id: 'stk_ship',
    label: 'Байршуулалт амжилттай',
    subtitle: 'Үндсэн орчинд байршууллаа',
    bg: '#1c7c4a',
    accent: '#6ee7a8',
    emoji: '🚀',
  },
  {
    id: 'stk_coffee',
    label: 'Кофе завсарлага',
    subtitle: '5 минутын дараа ирнэ',
    bg: '#7c4a1c',
    accent: '#f5be7a',
    emoji: '☕',
  },
  {
    id: 'stk_fire',
    label: 'Түймэр дизайн',
    subtitle: 'Яг гоё болжээ',
    bg: '#9a2f2f',
    accent: '#ff9696',
    emoji: '🔥',
  },
  {
    id: 'stk_hi',
    label: 'Сайн байна уу!',
    subtitle: 'Тавтай морил',
    bg: '#2c5d8f',
    accent: '#8ec7ff',
    emoji: '👋',
  },
  {
    id: 'stk_focus',
    label: 'Гүн төвлөрөл',
    subtitle: 'Төвлөрч сууж байна',
    bg: '#4b3b75',
    accent: '#c4b5fd',
    emoji: '🎧',
  },
];

export const SLASH_COMMANDS = [
  {
    name: '/poll',
    usage: '/poll Асуулт | Сонголт 1 | Сонголт 2',
    description: 'Шууд санал асуулга үүсгэх (эсвэл цонх нээх)',
  },
  {
    name: '/dice',
    usage: '/dice',
    description: '1–6 хүртэл шоо хаях',
  },
  {
    name: '/flip',
    usage: '/flip',
    description: 'Зоос шидэх (Сүлд / Тоо)',
  },
  {
    name: '/shrug',
    usage: '/shrug [мессеж]',
    description: '¯\\_(ツ)_/¯ тэмдэг нэмж илгээх',
  },
  {
    name: '/help',
    usage: '/help',
    description: 'Бүх боломжит командуудын жагсаалтыг харах',
  },
  {
    name: '/clear',
    usage: '/clear',
    description: 'Энэ сувагт таны илгээсэн сүүлийн мессежүүдийг цэвэрлэх',
  },
];

export function createInitialState(): PersistedState {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  const currentUser: UserProfile = {
    id: 'u_me',
    displayName: 'Бат-Ивжих',
    username: 'batarivjikh',
    status: 'online',
    avatarBg: '#5865f2',
    avatarAccent: '#8ea1ff',
    initials: 'БИ',
    bannerColor: '#4752c4',
    role: 'admin',
    roleLabel: 'Админ',
    roleColor: '#8ea1ff',
    roles: [
      { name: 'Үүсгэн байгуулагч', color: '#8ea1ff' },
      { name: 'Бүрэн стек хөгжүүлэгч', color: '#45d483' },
    ],
    customStatus: 'Шинэ вэб төсөл дээр ажиллаж байна',
    bio: 'Улаанбаатар хотоос React, TypeScript болон UI/UX дизайн сонирхогч хөгжүүлэгч.',
    joinedAt: '2023 оны 4-р сар',
    isCurrentUser: true,
  };

  const otherUsers: UserProfile[] = [
    {
      id: 'u_bataa',
      displayName: 'Бат-Эрдэнэ',
      username: 'baterdene.dev',
      status: 'online',
      avatarBg: '#23a55a',
      avatarAccent: '#6ee7a8',
      initials: 'БЭ',
      bannerColor: '#1b6f3d',
      role: 'admin',
      roleLabel: 'Админ',
      roleColor: '#57f287',
      roles: [
        { name: 'Админ', color: '#57f287' },
        { name: 'Go backend хөгжүүлэгч', color: '#38bdf8' },
      ],
      activity: 'VS Code ашиглаж байна',
      customStatus: 'API хурд сайжруулж байна',
      bio: 'Системийн архитектур, Go болон PostgreSQL. Нээлттэй эхийн төслүүдэд дуртай.',
      joinedAt: '2022 оны 11-р сар',
    },
    {
      id: 'u_saruul',
      displayName: 'Саруул',
      username: 'saruul_ui',
      status: 'online',
      avatarBg: '#e0568a',
      avatarAccent: '#f9a8d4',
      initials: 'СР',
      bannerColor: '#9c2d59',
      role: 'mod',
      roleLabel: 'Модератор',
      roleColor: '#f472b6',
      roles: [
        { name: 'Модератор', color: '#f472b6' },
        { name: 'Бүтээгдэхүүний дизайнер', color: '#c084fc' },
      ],
      activity: 'Figma дээр ажиллаж байна',
      customStatus: 'Дизайны систем шинэчилж байна',
      bio: 'Дизайн систем, типографи болон бичил хөдөлгөөний фен.',
      joinedAt: '2023 оны 2-р сар',
    },
    {
      id: 'u_temuulen',
      displayName: 'Тэмүүлэн',
      username: 'temka_gg',
      status: 'dnd',
      avatarBg: '#d97706',
      avatarAccent: '#fcd34d',
      initials: 'ТМ',
      bannerColor: '#8c4b04',
      role: 'mod',
      roleLabel: 'Модератор',
      roleColor: '#fbbf24',
      roles: [
        { name: 'Модератор', color: '#fbbf24' },
        { name: 'Багийн ахлагч', color: '#f87171' },
      ],
      activity: 'Valorant тоглож байна',
      customStatus: 'Эрэмбийн тоглолт хийж байна',
      bio: 'Өдөр нь Frontend хөгжүүлэгч, орой нь Radiant зэрэглэлд хүрэхээр хичээгч.',
      joinedAt: '2023 оны 6-р сар',
    },
    {
      id: 'u_bot',
      displayName: 'NomadBot',
      username: 'nomadbot',
      status: 'online',
      avatarBg: '#4e5d94',
      avatarAccent: '#a5b4fc',
      initials: 'NB',
      bannerColor: '#36416b',
      role: 'bot',
      roleLabel: 'БОТ',
      roleColor: '#a5b4fc',
      roles: [{ name: 'Туслах бот', color: '#a5b4fc' }],
      activity: '/help командыг хүлээж байна',
      bio: 'Серверийн автоматжуулалт, санал асуулга, шоо хаях болон зарлалын албан ёсны бот.',
      joinedAt: '2022 оны 10-р сар',
      isBot: true,
    },
    {
      id: 'u_anujin',
      displayName: 'Анужин',
      username: 'anujin.k',
      status: 'online',
      avatarBg: '#0ea5e9',
      avatarAccent: '#7dd3fc',
      initials: 'АН',
      bannerColor: '#0a5e85',
      role: 'member',
      roleColor: '#7dd3fc',
      roles: [{ name: 'Frontend хөгжүүлэгч', color: '#7dd3fc' }],
      activity: 'Spotify сонсож байна',
      customStatus: 'Lo-fi хөгжим ба React',
      bio: 'Tailwind CSS болон хөдөлгөөнт дүрслэл сонирхон суралцаж байна.',
      joinedAt: '2024 оны 1-р сар',
    },
    {
      id: 'u_ganzorig',
      displayName: 'Ганзориг',
      username: 'ganzo_mn',
      status: 'idle',
      avatarBg: '#7c3aed',
      avatarAccent: '#c4b5fd',
      initials: 'ГЗ',
      bannerColor: '#4e2299',
      role: 'member',
      roleColor: '#c4b5fd',
      roles: [{ name: 'DevOps', color: '#c4b5fd' }],
      activity: 'Docker контейнер шалгаж байна',
      bio: 'Linux, Kubernetes, CI/CD болон механик гар цуглуулагч.',
      joinedAt: '2023 оны 9-р сар',
    },
    {
      id: 'u_nomin',
      displayName: 'Номин',
      username: 'nomin_art',
      status: 'online',
      avatarBg: '#14b8a6',
      avatarAccent: '#5eead4',
      initials: 'НМ',
      bannerColor: '#0e6b61',
      role: 'member',
      roleColor: '#5eead4',
      roles: [{ name: '3D загварчлал', color: '#5eead4' }],
      activity: 'Blender ашиглаж байна',
      bio: '3D орчин, гэрэлтүүлэг болон дижитал зураг.',
      joinedAt: '2024 оны 3-р сар',
    },
    {
      id: 'u_enkhjin',
      displayName: 'Энхжин',
      username: 'enkhjin_m',
      status: 'online',
      avatarBg: '#e11d48',
      avatarAccent: '#fda4af',
      initials: 'ЭЖ',
      bannerColor: '#8f122d',
      role: 'member',
      roles: [{ name: 'CS2 баг', color: '#fda4af' }],
      activity: 'CS2 тоглож байна',
      bio: 'AWP бууны тоглолтод мэргэшсэн. Орой 21:00 цагаас тавуулаа тоглоно.',
      joinedAt: '2024 оны 5-р сар',
    },
    {
      id: 'u_orgil',
      displayName: 'Мөнх-Оргил',
      username: 'orgil.io',
      status: 'offline',
      avatarBg: '#475569',
      avatarAccent: '#94a3b8',
      initials: 'МО',
      bannerColor: '#334155',
      role: 'member',
      roles: [{ name: 'Flutter гар утасны апп хөгжүүлэгч', color: '#94a3b8' }],
      bio: 'iOS болон Android апп хөгжүүлэгч.',
      joinedAt: '2023 оны 12-р сар',
    },
    {
      id: 'u_khuslen',
      displayName: 'Хүслэн',
      username: 'khuslen_b',
      status: 'offline',
      avatarBg: '#6366f1',
      avatarAccent: '#a5b4fc',
      initials: 'ХС',
      bannerColor: '#3e40a1',
      role: 'member',
      roles: [{ name: 'Номын клуб', color: '#a5b4fc' }],
      bio: 'Ном унших, кофе чанах, тэмдэглэл хөтлөх.',
      joinedAt: '2024 оны 7-р сар',
    },
    {
      id: 'u_dulguun',
      displayName: 'Дөлгөөн',
      username: 'dulguun_photo',
      status: 'idle',
      avatarBg: '#0284c7',
      avatarAccent: '#7dd3fc',
      initials: 'ДЛ',
      bannerColor: '#075985',
      role: 'member',
      roles: [{ name: 'Гэрэл зураг', color: '#7dd3fc' }],
      activity: 'Lightroom Classic ашиглаж байна',
      bio: 'Улаанбаатарын шөнийн гудамжны гэрэл зурагчин.',
      joinedAt: '2024 оны 8-р сар',
    },
    {
      id: 'u_zolboo',
      displayName: 'Золбоо',
      username: 'zolboo_ts',
      status: 'offline',
      avatarBg: '#059669',
      avatarAccent: '#6ee7b7',
      initials: 'ЗБ',
      bannerColor: '#065f46',
      role: 'member',
      roles: [{ name: 'TypeScript', color: '#6ee7b7' }],
      bio: 'Бүрэн төрөлжсөн код бичих дуртай.',
      joinedAt: '2025 оны 1-р сар',
    },
  ];

  const users: Record<string, UserProfile> = { [currentUser.id]: currentUser };
  for (const u of otherUsers) users[u.id] = u;

  const servers = [
    {
      id: 'srv_dev',
      name: 'УБ хөгжүүлэгчдийн төв',
      shortName: 'UB',
      iconBg: '#5865f2',
      iconAccent: '#8ea1ff',
      bannerUrl: serverBannerDev,
      description: 'Монголын программ хангамж хөгжүүлэгчид, дизайнеруудын нээлттэй нийгэмлэг.',
      memberCount: 1284,
      onlineCount: 142,
      inviteCode: 'cord.mn/ub-dev-hub',
      verified: true,
      categories: [
        { id: 'cat_dev_info', name: 'МЭДЭЭЛЭЛ' },
        { id: 'cat_dev_text', name: 'ТЕКСТ СУВГУУД' },
        { id: 'cat_dev_voice', name: 'ДУУТ СУВГУУД' },
      ],
      channels: [
        {
          id: 'ch_dev_welcome',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_info',
          name: 'зарлал',
          type: 'announcement' as const,
          topic: 'Серверийн шинэ мэдээ, эвент болон уулзалтын албан ёсны зарлалууд',
        },
        {
          id: 'ch_dev_rules',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_info',
          name: 'дүрэм-журам',
          type: 'text' as const,
          topic: 'Бие биенээ хүндэлж, бүтээлч яриа өрнүүлцгээе',
        },
        {
          id: 'ch_dev_general',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_text',
          name: 'ерөнхий',
          type: 'text' as const,
          topic: 'Чөлөөт яриа, код, технологи болон өдөр тутмын сонин сайхан — /help бичээд үзээрэй',
        },
        {
          id: 'ch_dev_showcase',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_text',
          name: 'бүтээл-хуваалцах',
          type: 'text' as const,
          topic: 'Өөрийн хийсэн апп, UI загвар, төслүүдээ хуваалцаж санал аваарай',
          unread: true,
          mentions: 2,
        },
        {
          id: 'ch_dev_help',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_text',
          name: 'код-тусламж',
          type: 'text' as const,
          topic: 'React, TypeScript, Backend, DevOps асуулт хариулт',
        },
        {
          id: 'ch_dev_voice_lounge',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_voice',
          name: 'Чөлөөт яриа',
          type: 'voice' as const,
          voiceUserIds: ['u_bataa', 'u_saruul'],
          bitrate: '64 kbps',
        },
        {
          id: 'ch_dev_voice_pair',
          serverId: 'srv_dev',
          categoryId: 'cat_dev_voice',
          name: 'Хамт код бичих',
          type: 'voice' as const,
          voiceUserIds: ['u_anujin'],
          bitrate: '96 kbps',
          userLimit: 8,
        },
      ],
      memberIds: [
        'u_me',
        'u_bataa',
        'u_saruul',
        'u_temuulen',
        'u_bot',
        'u_anujin',
        'u_ganzorig',
        'u_nomin',
        'u_enkhjin',
        'u_dulguun',
        'u_orgil',
        'u_khuslen',
        'u_zolboo',
      ],
    },
    {
      id: 'srv_game',
      name: 'Нүүдэлчин тоглоомчид',
      shortName: 'NG',
      iconBg: '#d94645',
      iconAccent: '#fca5a5',
      bannerUrl: showcaseGameArena,
      description: 'Valorant, CS2, Dota 2 баг хайх болон оройн тэмцээний сервер.',
      memberCount: 864,
      onlineCount: 97,
      inviteCode: 'cord.mn/nomad-gg',
      categories: [
        { id: 'cat_game_text', name: 'ТОГЛООМЫН СУВГУУД' },
        { id: 'cat_game_voice', name: 'БАГИЙН ӨРӨӨНҮҮД' },
      ],
      channels: [
        {
          id: 'ch_game_lobby',
          serverId: 'srv_game',
          categoryId: 'cat_game_text',
          name: 'баг-хайх',
          type: 'text' as const,
          topic: 'Оройн эрэмбийн, Premier болон тусгай тоглолтын баг бүрдүүлэлт',
          unread: true,
          mentions: 1,
        },
        {
          id: 'ch_game_clips',
          serverId: 'srv_game',
          categoryId: 'cat_game_text',
          name: 'шилдэг-агшин',
          type: 'text' as const,
          topic: 'Дэлгэцийн зураг, газрын зургийн шинжилгээ болон онцлох агшнаа хуваалцах',
        },
        {
          id: 'ch_game_v1',
          serverId: 'srv_game',
          categoryId: 'cat_game_voice',
          name: 'Баг #1 — Valorant',
          type: 'voice' as const,
          voiceUserIds: ['u_temuulen', 'u_enkhjin'],
          userLimit: 5,
        },
        {
          id: 'ch_game_v2',
          serverId: 'srv_game',
          categoryId: 'cat_game_voice',
          name: 'Баг #2 — CS2',
          type: 'voice' as const,
          voiceUserIds: [],
          userLimit: 5,
        },
      ],
      memberIds: ['u_me', 'u_temuulen', 'u_enkhjin', 'u_bataa', 'u_bot', 'u_ganzorig', 'u_orgil', 'u_zolboo'],
    },
    {
      id: 'srv_design',
      name: 'Монгол дизайны студи',
      shortName: 'DS',
      iconBg: '#be3a6d',
      iconAccent: '#f9a8d4',
      bannerUrl: showcaseDesignStudy,
      description: 'UI/UX, график дизайн, 3D дүрслэл болон портфолио шүүмжлэл.',
      memberCount: 540,
      onlineCount: 61,
      inviteCode: 'cord.mn/design-mn',
      categories: [
        { id: 'cat_ds_text', name: 'СТУДИ' },
        { id: 'cat_ds_voice', name: 'ШҮҮМЖ ӨРӨӨ' },
      ],
      channels: [
        {
          id: 'ch_ds_inspo',
          serverId: 'srv_design',
          categoryId: 'cat_ds_text',
          name: 'урам-зориг',
          type: 'text' as const,
          topic: 'Өдөр бүрийн архитектур, типографи болон визуал судалгаа',
        },
        {
          id: 'ch_ds_critique',
          serverId: 'srv_design',
          categoryId: 'cat_ds_text',
          name: 'санал-шүүмж',
          type: 'text' as const,
          topic: 'Figma холбоос эсвэл зургаа оруулаад бүтээлч зөвлөгөө аваарай',
        },
        {
          id: 'ch_ds_voice',
          serverId: 'srv_design',
          categoryId: 'cat_ds_voice',
          name: 'Шууд шүүмж',
          type: 'voice' as const,
          voiceUserIds: ['u_nomin'],
        },
      ],
      memberIds: ['u_me', 'u_saruul', 'u_nomin', 'u_anujin', 'u_dulguun', 'u_khuslen'],
    },
    {
      id: 'srv_lofi',
      name: 'Тайван хөгжим ба суралцах',
      shortName: 'LF',
      iconBg: '#1c8a66',
      iconAccent: '#6ee7b7',
      bannerUrl: showcaseLofiStudy,
      description: 'Тайван хөгжим сонсон, Помодоро аргаар хамт суралцах, номын клуб.',
      memberCount: 712,
      onlineCount: 48,
      inviteCode: 'cord.mn/lofi-study',
      categories: [
        { id: 'cat_lf_text', name: 'СУРАЛЦАХ' },
        { id: 'cat_lf_voice', name: 'НАМ ГҮМ ӨРӨӨ' },
      ],
      channels: [
        {
          id: 'ch_lf_chat',
          serverId: 'srv_lofi',
          categoryId: 'cat_lf_text',
          name: 'өдрийн-зорилго',
          type: 'text' as const,
          topic: 'Өнөөдөр дуусгах 3 ажлаа бичээд хамтдаа биелүүлье',
        },
        {
          id: 'ch_lf_voice',
          serverId: 'srv_lofi',
          categoryId: 'cat_lf_voice',
          name: 'Помодоро 50/10',
          type: 'voice' as const,
          voiceUserIds: ['u_dulguun'],
        },
      ],
      memberIds: ['u_me', 'u_anujin', 'u_dulguun', 'u_khuslen', 'u_saruul'],
    },
  ];

  const discoverServers = [
    {
      id: 'srv_startup',
      name: 'Startup Mongolia',
      shortName: 'SM',
      iconBg: '#0284c7',
      iconAccent: '#7dd3fc',
      bannerUrl: serverBannerDev,
      description: 'Стартап үүсгэн байгуулагчид, бүтээгдэхүүн менежерүүд, хөрөнгө оруулалтын хэлэлцүүлэг.',
      memberCount: 2140,
      onlineCount: 189,
      inviteCode: 'cord.mn/startup-mn',
      categoryTag: 'Технологи',
      verified: true,
      categories: [
        { id: 'cat_sm_t', name: 'ХЭЛЭЛЦҮҮЛЭГ' },
        { id: 'cat_sm_v', name: 'ТАНИЛЦУУЛГЫН ӨРӨӨ' },
      ],
      channels: [
        {
          id: 'ch_sm_gen',
          serverId: 'srv_startup',
          categoryId: 'cat_sm_t',
          name: 'ерөнхий',
          type: 'text' as const,
          topic: 'Шинэ санаа, зах зээлийн судалгаа болон танилцуулга',
        },
        {
          id: 'ch_sm_pitch',
          serverId: 'srv_startup',
          categoryId: 'cat_sm_v',
          name: 'Баасан гарагийн Pitch',
          type: 'voice' as const,
          voiceUserIds: [],
        },
      ],
      memberIds: ['u_me', 'u_bataa', 'u_saruul', 'u_bot'],
    },
    {
      id: 'srv_photo',
      name: 'Гэрэл Зураг MN',
      shortName: 'ГЗ',
      iconBg: '#475569',
      iconAccent: '#cbd5e1',
      bannerUrl: showcaseDesignStudy,
      description: '35мм хальс, гудамжны зураг, байгалийн гэрэл зураг сонирхогчдын клуб.',
      memberCount: 930,
      onlineCount: 74,
      inviteCode: 'cord.mn/photo-mn',
      categoryTag: 'Бүтээлч',
      categories: [{ id: 'cat_ph_t', name: 'ГАЛЕРЕЙ' }],
      channels: [
        {
          id: 'ch_ph_gen',
          serverId: 'srv_photo',
          categoryId: 'cat_ph_t',
          name: 'шинэ-зургууд',
          type: 'text' as const,
          topic: 'Өөрийн дарсан зургаа камер, линзийн мэдээлэлтэй хуваалцаарай',
        },
      ],
      memberIds: ['u_me', 'u_dulguun', 'u_nomin'],
    },
    {
      id: 'srv_music',
      name: 'УБ инди ба синт хөгжим',
      shortName: 'IS',
      iconBg: '#6d28d9',
      iconAccent: '#c4b5fd',
      bannerUrl: showcaseUiPreview,
      description: 'Хөгжим зохиогчид, Ableton/Logic продюсерууд болон дууны жагсаалт солилцох нийгэмлэг.',
      memberCount: 628,
      onlineCount: 52,
      inviteCode: 'cord.mn/indie-ub',
      categoryTag: 'Хөгжим',
      categories: [
        { id: 'cat_mu_t', name: 'СТУДИ' },
        { id: 'cat_mu_v', name: 'СОНСОХ ӨРӨӨ' },
      ],
      channels: [
        {
          id: 'ch_mu_gen',
          serverId: 'srv_music',
          categoryId: 'cat_mu_t',
          name: 'beat-хуваалцах',
          type: 'text' as const,
          topic: 'Шинэ туршилтын бүтээл, синтезаторын тохиргоо, дууны жагсаалт санал болгох',
        },
        {
          id: 'ch_mu_v',
          serverId: 'srv_music',
          categoryId: 'cat_mu_v',
          name: 'Хамтдаа хөгжим сонсох',
          type: 'voice' as const,
          voiceUserIds: [],
        },
      ],
      memberIds: ['u_me', 'u_anujin', 'u_khuslen', 'u_bot'],
    },
  ];

  const messages: Record<string, ChatMessage[]> = {
    ch_dev_welcome: [
      {
        id: 'm_w1',
        channelId: 'ch_dev_welcome',
        authorId: 'u_bataa',
        content:
          '**UB Dev Hub**-д тавтай морил! 🎉 Энэ долоо хоногийн Бямба гарагт `15:00` цагаас **Frontend архитектур ба UI урлал** сэдвээр нээлттэй онлайн уулзалт болно.',
        timestamp: now - day * 2 + hour * 2,
        pinned: true,
        embed: {
          siteName: 'UB Dev Hub · Эвент',
          title: 'Өвлийн хөгжүүлэгчдийн уулзалт #14',
          description:
            'React 19, Tailwind v4 болон бодит цагийн вэб аппын туршлага солилцох чөлөөт уулзалт. Бүх түвшний хөгжүүлэгчдэд нээлттэй.',
          accentColor: '#5865f2',
          fields: [
            { label: 'Огноо', value: '2026.12.06 · 15:00' },
            { label: 'Байршил', value: '🔊 Чөлөөт яриа суваг' },
          ],
          imageUrl: serverBannerDev,
        },
        reactions: [
          { emoji: '🔥', userIds: ['u_saruul', 'u_anujin', 'u_temuulen', 'u_me'] },
          { emoji: '🎉', userIds: ['u_ganzorig', 'u_nomin'] },
        ],
      },
    ],
    ch_dev_rules: [
      {
        id: 'm_r1',
        channelId: 'ch_dev_rules',
        authorId: 'u_bot',
        content:
          'Серверийн үндсэн дүрмүүд:\n1. **Хүндэтгэлтэй харилцах** — хүн бүрийн санал бодлыг хүндэл.\n2. **Зөв сувагт бичих** — кодын асуултаа #код-тусламж, бүтээлээ #бүтээл-хуваалцах сувагт оруулаарай.\n3. **Спам хийхгүй** — зөвшөөрөлгүй сурталчилгаа хориотой.\n4. **Тусламж хэрэгтэй бол** `@Бат-Эрдэнэ` эсвэл `@Саруул` руу хандаарай.',
        timestamp: now - day * 5,
        pinned: true,
        reactions: [{ emoji: '✅', userIds: ['u_bataa', 'u_saruul', 'u_anujin', 'u_me'] }],
      },
    ],
    ch_dev_general: [
      {
        id: 'm_g1',
        channelId: 'ch_dev_general',
        authorId: 'u_bataa',
        content: 'Өглөөний мэнд бүгдээрээ! Өнөөдөр хэн ямар төсөл дээр сууж байна? ☕',
        timestamp: now - day + hour * 1,
        reactions: [
          { emoji: '☕', userIds: ['u_saruul', 'u_anujin'] },
          { emoji: '👋', userIds: ['u_ganzorig', 'u_me'] },
        ],
      },
      {
        id: 'm_g2',
        channelId: 'ch_dev_general',
        authorId: 'u_saruul',
        content:
          'Сайн уу! Шинэ чат аппынхаа dark mode өнгөний системийг янзалж дууслаа. #бүтээл-хуваалцах дээр сая зураг оруулчихсан шүү 👀',
        timestamp: now - day + hour * 1 + min * 4,
        reactions: [{ emoji: '🔥', userIds: ['u_bataa', 'u_anujin', 'u_nomin'] }],
      },
      {
        id: 'm_g3',
        channelId: 'ch_dev_general',
        authorId: 'u_saruul',
        content: 'Ялангуяа кирилл `ө`, `ү` үсгүүдийн жигд харагдацад анхаарсан.',
        timestamp: now - day + hour * 1 + min * 5,
        reactions: [],
      },
      {
        id: 'm_g4',
        channelId: 'ch_dev_general',
        authorId: 'u_anujin',
        content:
          'Өчигдөр Web Audio API ашиглаад дуугүй файлгүйгээр микрофон mute/unmute дуу хийж үзсэн, аймаар цэвэрхэн болдог юм байна!\n```ts\nconst osc = ctx.createOscillator();\nosc.frequency.setValueAtTime(523.25, ctx.currentTime);\nosc.start();\n```',
        timestamp: now - hour * 3,
        pinned: true,
        reactions: [
          { emoji: '🚀', userIds: ['u_bataa', 'u_saruul', 'u_me'] },
          { emoji: '💡', userIds: ['u_ganzorig'] },
        ],
      },
      {
        id: 'm_g5',
        channelId: 'ch_dev_general',
        authorId: 'u_ganzorig',
        content: 'Гоё шийдэл байна! Багцын хэмжээ огт нэмэгдэхгүй давуу талтай.',
        timestamp: now - hour * 2 - min * 48,
        replyToId: 'm_g4',
        reactions: [{ emoji: '👍', userIds: ['u_anujin'] }],
      },
      {
        id: 'm_g6',
        channelId: 'ch_dev_general',
        authorId: 'u_bot',
        content: 'Энэ долоо хоногийн уулзалтын сэдвийг санал хураалтаар сонгоорой:',
        timestamp: now - hour * 1 - min * 20,
        poll: {
          question: 'Бямба гарагийн шууд сургалтыг ямар сэдвээр хийх вэ?',
          options: [
            { id: 'opt_1', label: 'Бодит цагийн чат ба WebSocket', voterIds: ['u_bataa', 'u_anujin', 'u_nomin'] },
            { id: 'opt_2', label: 'Discord шиг интерфэйсийн дизайн ба CSS хувьсагчид', voterIds: ['u_saruul', 'u_me'] },
            { id: 'opt_3', label: 'TypeScript-ийн гүйцэтгэл ба тест', voterIds: ['u_ganzorig'] },
          ],
        },
        reactions: [],
      },
      {
        id: 'm_g7',
        channelId: 'ch_dev_general',
        authorId: 'u_temuulen',
        content:
          'Сайн уу @Бат-Ивжих! Шинэ сервер загвар яг жинхэнэ юм шиг болж байна шүү. Доор мессеж бичээд, зураг чирч оруулаад эсвэл `/poll`, `/dice` гээд туршаад үзээрэй 🙌',
        timestamp: now - min * 18,
        reactions: [
          { emoji: '❤️', userIds: ['u_saruul', 'u_bataa'] },
          { emoji: '💯', userIds: ['u_anujin'] },
        ],
      },
    ],
    ch_dev_showcase: [
      {
        id: 'm_s1',
        channelId: 'ch_dev_showcase',
        authorId: 'u_saruul',
        content:
          'Сая дуусгасан **Аудио долгионы студи** интерфейсийн бараан горимын туршилт! Санал бодлоо хуваалцаарай @Бат-Ивжих 👇',
        timestamp: now - hour * 4,
        attachments: [
          {
            id: 'att_ui_1',
            type: 'image',
            url: showcaseUiPreview,
            name: 'waveform-studio-v2.jpg',
            caption: 'Бараан интерфейсийн долгионы урьдчилсан харагдац — 16:9',
          },
        ],
        reactions: [
          { emoji: '🔥', userIds: ['u_bataa', 'u_anujin', 'u_nomin', 'u_temuulen'] },
          { emoji: '❤️', userIds: ['u_dulguun'] },
        ],
      },
      {
        id: 'm_s2',
        channelId: 'ch_dev_showcase',
        authorId: 'u_bataa',
        content: 'Өнгөний ялгарал болон зай авалт маш цэвэрхэн болжээ. Хажуугийн замын хэсэг их эмх цэгцтэй харагдаж байна!',
        timestamp: now - hour * 3 - min * 40,
        replyToId: 'm_s1',
        reactions: [{ emoji: '🙏', userIds: ['u_saruul'] }],
      },
      {
        id: 'm_s3',
        channelId: 'ch_dev_showcase',
        authorId: 'u_ganzorig',
        content: 'Миний оройн ажлын ширээний шинэ тохижилт иймэрхүү боллоо:',
        timestamp: now - min * 42,
        attachments: [
          {
            id: 'att_desk_1',
            type: 'image',
            url: serverBannerDev,
            name: 'ub-night-setup.jpg',
          },
        ],
        reactions: [
          { emoji: '😎', userIds: ['u_temuulen', 'u_anujin'] },
          { emoji: '✨', userIds: ['u_saruul'] },
        ],
      },
    ],
    ch_dev_help: [
      {
        id: 'm_h1',
        channelId: 'ch_dev_help',
        authorId: 'u_anujin',
        content:
          'Tailwind v4 дээр `.dark` класс гараар солиход `dark:*` стиль ажиллахгүй бол яах билээ?',
        timestamp: now - hour * 5,
        reactions: [],
      },
      {
        id: 'm_h2',
        channelId: 'ch_dev_help',
        authorId: 'u_bataa',
        content:
          '`src/index.css` файлын `@import "tailwindcss";` мөрийн яг доор нь ийм custom-variant нэмчихэд шууд ажиллана:\n```css\n@import "tailwindcss";\n@custom-variant dark (&:where(.dark, .dark *));\n```',
        timestamp: now - hour * 4 - min * 52,
        replyToId: 'm_h1',
        pinned: true,
        reactions: [
          { emoji: '🙌', userIds: ['u_anujin'] },
          { emoji: '✅', userIds: ['u_saruul', 'u_ganzorig'] },
        ],
      },
    ],
    ch_game_lobby: [
      {
        id: 'm_gm1',
        channelId: 'ch_game_lobby',
        authorId: 'u_temuulen',
        content: 'Орой **21:00**-оос Valorant-ийн бүтэн таван хүний багт орох хүн байна уу? Одоо `2` хүн дутуу байна @Бат-Ивжих 🎮',
        timestamp: now - hour * 2,
        reactions: [
          { emoji: '🎮', userIds: ['u_enkhjin', 'u_bataa'] },
          { emoji: '🔥', userIds: ['u_enkhjin'] },
        ],
      },
      {
        id: 'm_gm2',
        channelId: 'ch_game_lobby',
        authorId: 'u_enkhjin',
        content: 'Би бэлэн! `Баг #1 — Valorant` дуут өрөөнд ороод хүлээж байя.',
        timestamp: now - hour * 1 - min * 45,
        reactions: [{ emoji: '👍', userIds: ['u_temuulen'] }],
      },
    ],
    ch_game_clips: [
      {
        id: 'm_gc1',
        channelId: 'ch_game_clips',
        authorId: 'u_enkhjin',
        content: 'Шинэ хавцлын газрын зургийн гэрэлтүүлэг үнэхээр кино шиг болжээ 🌅',
        timestamp: now - hour * 6,
        attachments: [
          {
            id: 'att_game_1',
            type: 'image',
            url: showcaseGameArena,
            name: 'canyon-fortress-dusk.jpg',
          },
        ],
        reactions: [
          { emoji: '🤯', userIds: ['u_temuulen', 'u_bataa'] },
          { emoji: '🔥', userIds: ['u_ganzorig'] },
        ],
      },
    ],
    ch_ds_inspo: [
      {
        id: 'm_ds1',
        channelId: 'ch_ds_inspo',
        authorId: 'u_nomin',
        content: 'Сүүдэр ба метал гадаргуугийн өнөөдрийн гэрэлтүүлгийн судалгаа:',
        timestamp: now - hour * 7,
        attachments: [
          {
            id: 'att_ds_1',
            type: 'image',
            url: showcaseDesignStudy,
            name: 'brutalist-light-study.jpg',
          },
        ],
        reactions: [
          { emoji: '✨', userIds: ['u_saruul', 'u_dulguun'] },
          { emoji: '❤️', userIds: ['u_anujin'] },
        ],
      },
    ],
    ch_ds_critique: [
      {
        id: 'm_dsc1',
        channelId: 'ch_ds_critique',
        authorId: 'u_saruul',
        content: 'Шинэ дүрс тэмдэг эсвэл нүүр хуудсаа энд оруулаад бие биедээ зөвлөгөө өгөөрэй 🎨',
        timestamp: now - day,
        reactions: [{ emoji: '👏', userIds: ['u_nomin'] }],
      },
    ],
    ch_lf_chat: [
      {
        id: 'm_lf1',
        channelId: 'ch_lf_chat',
        authorId: 'u_dulguun',
        content: 'Гадаа сэрүүхэн, халуун цайтай суугаад ажиллахад яг таарсан орой байна 🍵',
        timestamp: now - hour * 2 - min * 10,
        attachments: [
          {
            id: 'att_lf_1',
            type: 'image',
            url: showcaseLofiStudy,
            name: 'rainy-study-desk.jpg',
          },
        ],
        reactions: [
          { emoji: '🍵', userIds: ['u_anujin', 'u_saruul'] },
          { emoji: '❤️', userIds: ['u_khuslen'] },
        ],
      },
    ],
    ch_sm_gen: [
      {
        id: 'm_sm1',
        channelId: 'ch_sm_gen',
        authorId: 'u_bataa',
        content: 'Startup Mongolia серверт тавтай морил! Өөрийн хийж буй бүтээгдэхүүнээ товч танилцуулаарай 🚀',
        timestamp: now - day,
        reactions: [{ emoji: '🚀', userIds: ['u_saruul'] }],
      },
    ],
    ch_ph_gen: [
      {
        id: 'm_ph1',
        channelId: 'ch_ph_gen',
        authorId: 'u_dulguun',
        content: 'Шинэ 35мм цувралаа удахгүй энд оруулна аа 📸',
        timestamp: now - day,
        reactions: [{ emoji: '👀', userIds: ['u_nomin'] }],
      },
    ],
    ch_mu_gen: [
      {
        id: 'm_mu1',
        channelId: 'ch_mu_gen',
        authorId: 'u_anujin',
        content: 'Код бичихдээ сонсдог хамгийн дуртай синт хөгжим болон дууны жагсаалтаа хуваалцаарай 🎧',
        timestamp: now - day,
        reactions: [{ emoji: '🎵', userIds: ['u_khuslen'] }],
      },
    ],
    // Direct messages
    dm_u_bataa: [
      {
        id: 'm_dm_b1',
        channelId: 'dm_u_bataa',
        authorId: 'u_bataa',
        content: 'Сайн уу! Саяын өөрчлөлтийн хүсэлтийг шалгалаа, маш цэгцтэй бичсэн байна 👍',
        timestamp: now - hour * 3,
        reactions: [{ emoji: '🙌', userIds: ['u_me'] }],
      },
      {
        id: 'm_dm_b2',
        channelId: 'dm_u_bataa',
        authorId: 'u_me',
        content: 'Баярлалаа! Одоо чатлах UI болон дуут өрөөний хэсгийг сайжруулж байна.',
        timestamp: now - hour * 2 - min * 50,
        reactions: [{ emoji: '🔥', userIds: ['u_bataa'] }],
      },
      {
        id: 'm_dm_b3',
        channelId: 'dm_u_bataa',
        authorId: 'u_bataa',
        content: 'Гоё шүү, бэлэн болонгуут #бүтээл-хуваалцах дээр тавиарай!',
        timestamp: now - hour * 2 - min * 44,
        reactions: [],
      },
    ],
    dm_u_saruul: [
      {
        id: 'm_dm_s1',
        channelId: 'dm_u_saruul',
        authorId: 'u_saruul',
        content: 'Өнгөний кодуудыг явуулъя: Хөх ягаан `#5865f2`, Саарал `#313338`, Хажуугийн самбар `#2b2d31`, Тулгуур самбар `#1e1f22` ✨',
        timestamp: now - hour * 5,
        reactions: [{ emoji: '💜', userIds: ['u_me'] }],
      },
    ],
    dm_u_temuulen: [
      {
        id: 'm_dm_t1',
        channelId: 'dm_u_temuulen',
        authorId: 'u_temuulen',
        content: 'Орой 21:00 цагаас 1-2 тоглолт хийх үү?',
        timestamp: now - min * 35,
        reactions: [],
      },
    ],
    dm_u_anujin: [
      {
        id: 'm_dm_a1',
        channelId: 'dm_u_anujin',
        authorId: 'u_anujin',
        content: 'Сайн уу! Өчигдрийн UI загвар үнэхээр гоё болсон байна лээ 😊',
        timestamp: now - day + hour * 4,
        reactions: [],
      },
    ],
  };

  return {
    currentUser,
    users,
    servers,
    discoverServers,
    dmThreads: [
      { id: 'dm_u_bataa', participantId: 'u_bataa' },
      { id: 'dm_u_saruul', participantId: 'u_saruul' },
      { id: 'dm_u_temuulen', participantId: 'u_temuulen', unread: true, mentions: 1 },
      { id: 'dm_u_anujin', participantId: 'u_anujin' },
    ],
    friendIds: ['u_bataa', 'u_saruul', 'u_temuulen', 'u_anujin', 'u_ganzorig', 'u_nomin', 'u_dulguun', 'u_orgil'],
    friendRequests: [
      { id: 'fr_1', userId: 'u_enkhjin', direction: 'incoming', createdAt: '2 цагийн өмнө' },
      { id: 'fr_2', userId: 'u_khuslen', direction: 'outgoing', createdAt: 'Өчигдөр' },
    ],
    messages: Object.fromEntries(Object.keys(messages).map((channelId) => [channelId, []])),
    mutedChannelIds: [],
    userNotes: {
      u_bataa: 'Backend Go & систем архитектурын зөвлөх',
      u_saruul: 'UI/UX дизайн систем хариуцагч',
    },
    settings: {
      theme: 'dark',
      density: 'cozy',
      soundEnabled: true,
      autoReplyEnabled: true,
      showMemberList: true,
      fontSize: 'md',
    },
  };
}

export function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as PersistedState;
    if (!parsed || !parsed.servers || !parsed.currentUser || !parsed.messages) {
      return createInitialState();
    }
    // Refresh bundled image URLs in case Vite asset hashes changed across builds
    const fresh = createInitialState();
    const bannerMap: Record<string, string | undefined> = {
      srv_dev: serverBannerDev,
      srv_game: showcaseGameArena,
      srv_design: showcaseDesignStudy,
      srv_lofi: showcaseLofiStudy,
      srv_startup: serverBannerDev,
      srv_photo: showcaseDesignStudy,
      srv_music: showcaseUiPreview,
    };
    parsed.servers = parsed.servers.map((s) => ({
      ...s,
      bannerUrl: bannerMap[s.id] ?? s.bannerUrl,
    }));
    parsed.discoverServers = (parsed.discoverServers ?? fresh.discoverServers).map((s) => ({
      ...s,
      bannerUrl: bannerMap[s.id] ?? s.bannerUrl,
    }));
    return {
      ...fresh,
      ...parsed,
      // Bundled demo conversations are not real Community content. The real
      // Supabase workspace loader repopulates this map after authentication.
      messages: {},
      settings: { ...fresh.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialState();
  }
}

export function pickSimulatedReply(
  userText: string,
  channelId: string,
  isDm: boolean,
  dmParticipantId: string | undefined,
  users: Record<string, UserProfile>,
  memberIds: string[],
): { authorId: string; content: string; reaction?: string } | null {
  const lower = userText.toLowerCase().trim();
  if (!lower) return null;

  // Choose who replies: if DM, always the DM partner; if @mentioned, that person; else an active online member
  let authorId: string | undefined = isDm ? dmParticipantId : undefined;

  if (!authorId) {
    for (const id of memberIds) {
      const u = users[id];
      if (!u || u.isCurrentUser || u.isBot) continue;
      if (
        lower.includes(`@${u.displayName.toLowerCase()}`) ||
        lower.includes(`@${u.username.toLowerCase()}`) ||
        lower.includes(u.displayName.toLowerCase())
      ) {
        authorId = id;
        break;
      }
    }
  }

  if (!authorId) {
    const candidates = memberIds.filter((id) => {
      const u = users[id];
      return u && !u.isCurrentUser && !u.isBot && u.status !== 'offline';
    });
    if (candidates.length === 0) return null;
    authorId = candidates[Math.floor(Math.random() * candidates.length)];
  }

  const author = users[authorId];
  if (!author || author.isCurrentUser) return null;

  // Contextual natural Mongolian responses
  if (/(сайн уу|сайн байна|мэнд|hello|hi |hey|өглөөний|оройн|сн уу)/i.test(lower)) {
    const replies = [
      'Сайн уу! Юу хийж байна даа? 👋',
      'Сайн байна уу, өнөөдөр сонин сайхан юутай вэ? 😊',
      'Мэнд ээ! Сая орж ирлээ, ажил сайн явж байна уу?',
      'Сайн уу! Яг цагаа олж орж ирлээ шүү 🙌',
    ];
    return { authorId, content: replies[Math.floor(Math.random() * replies.length)], reaction: '👋' };
  }

  if (/(баярлалаа|thanks|thx|баярлав|гоё шүү|янзтай|мундаг)/i.test(lower)) {
    const replies = [
      'Зүгээр ээ, хэзээ ч асуугаарай! 🙌',
      'Баярлалаа, урам авлаа шүү ✨',
      'Амжилт хүсье! Дахиад хэрэг гарвал бичээрэй.',
    ];
    return { authorId, content: replies[Math.floor(Math.random() * replies.length)], reaction: '❤️' };
  }

  if (/(тоглох|valorant|cs2|dota|ranked|дуут|voice|орох уу)/i.test(lower) || channelId.includes('game')) {
    const replies = [
      'Би 10 минутын дараа бэлэн болно! Дуут өрөөнд ороод хүлээж байгаарай 🎮',
      'За яг орлоо! Өнөөдөр заавал хожно шүү 🔥',
      'Хэдүүлээ болох вэ? Бас @Энхжин орно гэж байсан.',
    ];
    return { authorId, content: replies[Math.floor(Math.random() * replies.length)], reaction: '🎮' };
  }

  if (/(код|react|css|typescript|bug|алдаа|api|deploy|сайт|дизайн|figma|ui)/i.test(lower)) {
    const replies = [
      'Сонирхолтой юм! Код эсвэл зургаас нь энд хуваалцвал хамт харъя 👀',
      'Яг зөв санаа байна. Миний бодлоор component-оо жижигхэн салгачихвал дараа нь засахад хамаагүй амар болдог.',
      'Тэр хэсэг дээр `overflow-hidden` эсвэл `min-w-0` шалгаад үзсэн үү? Ихэнхдээ түүнээс болдог шүү 💡',
      'UI нь маш цэвэрхэн болж байна! Өнгөний ялгарал нь нүдэнд их амархан байна ✨',
    ];
    return { authorId, content: replies[Math.floor(Math.random() * replies.length)], reaction: '🔥' };
  }

  if (lower.includes('?')) {
    const replies = [
      'Сайн асуулт байна! Миний хувьд тийм гэж бодож байна, бусад нь юу гэх бол? 🤔',
      'Одоо шалгаад хариу бичье, ерөнхийдөө болох ёстой шүү 👍',
      'Тийм ээ, өмнө нь туршиж үзэхэд их аятайхан ажиллаж байсан!',
    ];
    return { authorId, content: replies[Math.floor(Math.random() * replies.length)] };
  }

  const generalReplies = [
    'Санал нэг байна! 💯',
    'Гоё сонсогдож байна шүү, үргэлжлүүлээрэй 🚀',
    'Ойлголоо, тэгвэл түр азнаад хамт шалгая 👍',
    'Нээрээ тийм шүү, өнөөдөр ер нь их бүтээмжтэй өдөр болж байна.',
    'Haha яг үнэн 😄',
    'Сонин сайхан зүйл байвал дахиад хуваалцаарай!',
  ];
  return {
    authorId,
    content: generalReplies[Math.floor(Math.random() * generalReplies.length)],
    reaction: Math.random() > 0.5 ? '👍' : undefined,
  };
}
