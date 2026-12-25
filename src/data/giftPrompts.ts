import type { GiftDarePrompt, GiftWrapStyle, RibbonFateKind } from '../types/gifts.ts'

export interface GiftWrapPalette {
  id: GiftWrapStyle
  label: string
  bg: string
  ribbon: string
  shadow: string
  bow: string
  text: string
}

export const GIFT_WRAP_STYLES: Record<GiftWrapStyle, GiftWrapPalette> = {
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    bg: '#C93834',
    ribbon: '#F5BD4B',
    shadow: '#751A19',
    bow: '#F8DC9E',
    text: '#F8F5EC',
  },
  teal: {
    id: 'teal',
    label: 'Glacier',
    bg: '#2C7689',
    ribbon: '#F8F5EC',
    shadow: '#184754',
    bow: '#F5BD4B',
    text: '#F8F5EC',
  },
  gold: {
    id: 'gold',
    label: 'Honey Gold',
    bg: '#F5BD4B',
    ribbon: '#C93834',
    shadow: '#8F560E',
    bow: '#F47670',
    text: '#142938',
  },
  pine: {
    id: 'pine',
    label: 'Evergreen',
    bg: '#2A7A4B',
    ribbon: '#F5BD4B',
    shadow: '#134227',
    bow: '#F8F5EC',
    text: '#F8F5EC',
  },
  berry: {
    id: 'berry',
    label: 'Holly Berry',
    bg: '#941E2A',
    ribbon: '#C2D7DE',
    shadow: '#4B0B13',
    bow: '#F8F5EC',
    text: '#F8F5EC',
  },
  gingerbread: {
    id: 'gingerbread',
    label: 'Gingerbread',
    bg: '#E2854E',
    ribbon: '#142938',
    shadow: '#6E3014',
    bow: '#F8F5EC',
    text: '#142938',
  },
}

export const GIFT_WRAP_LIST: readonly GiftWrapPalette[] = [
  GIFT_WRAP_STYLES.crimson,
  GIFT_WRAP_STYLES.teal,
  GIFT_WRAP_STYLES.gold,
  GIFT_WRAP_STYLES.pine,
  GIFT_WRAP_STYLES.berry,
  GIFT_WRAP_STYLES.gingerbread,
]

export const COZY_DARES: readonly GiftDarePrompt[] = [
  {
    id: 'cozy-1',
    vibe: 'cozy',
    emoji: '🎤',
    seconds: 15,
    en: 'Sing the chorus of your favorite Christmas song like a dramatic opera star.',
    vi: 'Hát điệp khúc một bài nhạc Giáng Sinh theo phong cách ca sĩ opera kịch tính.',
  },
  {
    id: 'cozy-2',
    vibe: 'cozy',
    emoji: '🎅',
    seconds: 15,
    en: 'Give your best Santa impression and welcome everyone to Nhà 33!',
    vi: 'Đóng vai ông già Noel "Ho Ho Ho" và chào mừng cả nhà đến với Nhà 33!',
  },
  {
    id: 'cozy-3',
    vibe: 'cozy',
    emoji: '🥂',
    seconds: 15,
    en: 'Give a heartfelt (or hilarious) 1-sentence toast to the friend on your left.',
    vi: 'Gửi một lời chúc Tết/Giáng Sinh thật cảm động (hoặc lầy lội) cho người ngồi bên trái.',
  },
  {
    id: 'cozy-4',
    vibe: 'cozy',
    emoji: '🦌',
    seconds: 15,
    en: 'Strike a pose as a reindeer caught in headlights and hold it until the timer ends.',
    vi: 'Tạo dáng làm chú tuần lộc ngơ ngác bị đèn pha chiếu vào và giữ nguyên đến hết giờ.',
  },
  {
    id: 'cozy-5',
    vibe: 'cozy',
    emoji: '🎵',
    seconds: 15,
    en: 'Hum a holiday tune without words until someone in the room guesses it!',
    vi: 'Ngân nga một giai điệu lễ hội (không lời) cho đến khi có người đoán trúng!',
  },
  {
    id: 'cozy-6',
    vibe: 'cozy',
    emoji: '🎄',
    seconds: 15,
    en: 'Name 5 things that make you think of Christmas in under 10 seconds.',
    vi: 'Kể tên 5 thứ khiến bạn nghĩ ngay đến Giáng Sinh trong vòng 10 giây.',
  },
  {
    id: 'cozy-7',
    vibe: 'cozy',
    emoji: '🤗',
    seconds: 15,
    en: 'Give a dramatic slow-motion thank-you speech as if you just won an Oscar for this gift.',
    vi: 'Phát biểu nhận giải kiểu Oscar thật cảm xúc cho món quà sắp mở.',
  },
  {
    id: 'cozy-8',
    vibe: 'cozy',
    emoji: '📸',
    seconds: 15,
    en: 'Strike the ultimate Christmas magazine cover pose with your mystery box!',
    vi: 'Tạo dáng chụp bìa tạp chí Giáng Sinh sang chảnh nhất cùng hộp quà bí mật!',
  },
  {
    id: 'cozy-9',
    vibe: 'cozy',
    emoji: '🧠',
    seconds: 15,
    en: 'Holiday trivia: Name at least 3 of Santa’s reindeer (Rudolph counts!).',
    vi: 'Đố vui Giáng Sinh: Kể tên ít nhất 3 chú tuần lộc của ông già Noel (tính cả Rudolph!).',
  },
  {
    id: 'cozy-10',
    vibe: 'cozy',
    emoji: '❄️',
    seconds: 15,
    en: 'Speak only in a whisper like a sneaky elf until you finish opening your gift.',
    vi: 'Nói thì thầm như chú yêu tinh lén lút cho đến khi mở xong món quà.',
  },
  {
    id: 'cozy-11',
    vibe: 'cozy',
    emoji: '🌟',
    seconds: 15,
    en: 'Give genuine hype compliments to 2 different friends in the room.',
    vi: 'Dành 2 lời khen thật có tâm cho 2 người bạn khác nhau trong phòng.',
  },
  {
    id: 'cozy-12',
    vibe: 'cozy',
    emoji: '🎁',
    seconds: 15,
    en: 'Shake your mystery box gently and guess what it is using only dramatic sound effects.',
    vi: 'Lắc nhẹ hộp quà và đoán xem bên trong là gì chỉ bằng hiệu ứng âm thanh kịch tính.',
  },
  {
    id: 'cozy-13',
    vibe: 'cozy',
    emoji: '🕺',
    seconds: 15,
    en: 'Show off your signature 5-second "I just got a great gift" victory dance.',
    vi: 'Trình diễn điệu nhảy ăn mừng 5 giây kiểu "Trúng quà xịn rồi!"',
  },
  {
    id: 'cozy-14',
    vibe: 'cozy',
    emoji: '🍪',
    seconds: 15,
    en: 'Share your weirdest or funniest Christmas/holiday memory in one quick sentence.',
    vi: 'Kể nhanh trong 1 câu kỷ niệm lễ hội vui hoặc kỳ lạ nhất của bạn.',
  },
  {
    id: 'cozy-15',
    vibe: 'cozy',
    emoji: '🔔',
    seconds: 15,
    en: 'Say "Merry Christmas everyone!" in 3 different moods: sleepy, villain, and hyped.',
    vi: 'Nói "Giáng sinh vui vẻ!" theo 3 tâm trạng: buồn ngủ, phản diện, và siêu phấn khích.',
  },
  {
    id: 'cozy-16',
    vibe: 'cozy',
    emoji: '⛄',
    seconds: 15,
    en: 'Act out building a snowman and watching it melt — no words allowed!',
    vi: 'Diễn cảnh đắp người tuyết rồi nhìn nó tan chảy — không được nói!',
  },
]

export const SPICY_DARES: readonly GiftDarePrompt[] = [
  {
    id: 'spicy-1',
    vibe: 'spicy',
    emoji: '🔥',
    seconds: 15,
    en: 'Hot take! Share your most controversial food or dating opinion — or take a sip.',
    vi: 'Quan điểm gây tranh cãi! Nêu một ý kiến "ngược đời" về đồ ăn hoặc tình yêu — hoặc uống 1 ngụm.',
  },
  {
    id: 'spicy-2',
    vibe: 'spicy',
    emoji: '🍻',
    seconds: 15,
    en: 'Pick two friends who must cheer a festive toast with you right now!',
    vi: 'Chỉ định 2 người bạn phải cụng ly chúc mừng thật hoành tráng với bạn ngay lúc này!',
  },
  {
    id: 'spicy-3',
    vibe: 'spicy',
    emoji: '📞',
    seconds: 15,
    en: 'Do your most accurate impression of someone else in this room until they confess!',
    vi: 'Nhái lại điệu bộ/câu cửa miệng của một người trong phòng cho đến khi mọi người đoán ra!',
  },
  {
    id: 'spicy-4',
    vibe: 'spicy',
    emoji: '😈',
    seconds: 15,
    en: 'Confess the worst or funniest gift you have ever received — no names spared!',
    vi: 'Khai thật món quà "khó đỡ" hoặc hài hước nhất bạn từng nhận được!',
  },
  {
    id: 'spicy-5',
    vibe: 'spicy',
    emoji: '💋',
    seconds: 15,
    en: 'Pitch your mystery box like a late-night TV infomercial trying to hype it up.',
    vi: 'Rao bán hộp quà bí mật này theo kiểu quảng cáo truyền hình khuya cực lố.',
  },
  {
    id: 'spicy-6',
    vibe: 'spicy',
    emoji: '🥂',
    seconds: 15,
    en: 'Who in the room is most likely to survive a zombie apocalypse? Explain in 10s (loser takes a sip).',
    vi: 'Ai trong phòng dễ sống sót nhất khi tận thế zombie? Giải thích trong 10 giây (người bị nhắc uống 1 ngụm).',
  },
  {
    id: 'spicy-7',
    vibe: 'spicy',
    emoji: '🎤',
    seconds: 15,
    en: 'Freestyle a 2-line rap about your mystery box or take a festive sip!',
    vi: 'Rap freestyle 2 câu về hộp quà của bạn — không làm được thì uống 1 ngụm!',
  },
  {
    id: 'spicy-8',
    vibe: 'spicy',
    emoji: '🌶️',
    seconds: 15,
    en: 'Show the last meme or non-private photo you took on your phone — or take a sip.',
    vi: 'Cho cả nhóm xem tấm meme hoặc ảnh vui gần nhất trong điện thoại — hoặc uống 1 ngụm.',
  },
  {
    id: 'spicy-9',
    vibe: 'spicy',
    emoji: '👀',
    seconds: 15,
    en: 'Name the friend most likely to accidentally spoil a surprise party. They toast with you!',
    vi: 'Chỉ mặt người dễ làm lộ bất ngờ nhất trong hội. Hai bạn cùng cụng ly nhé!',
  },
  {
    id: 'spicy-10',
    vibe: 'spicy',
    emoji: '🎭',
    seconds: 15,
    en: 'Read the gift clue in your sexiest movie-trailer voiceover voice.',
    vi: 'Đọc gợi ý trên hộp quà bằng giọng thuyết minh trailer phim điện ảnh quyến rũ nhất.',
  },
  {
    id: 'spicy-11',
    vibe: 'spicy',
    emoji: '⚡',
    seconds: 15,
    en: 'Play 1 round of Rock-Paper-Scissors with the friend across from you. Loser takes a sip!',
    vi: 'Oẳn tù tì 1 ván với người đối diện. Ai thua uống 1 ngụm!',
  },
  {
    id: 'spicy-12',
    vibe: 'spicy',
    emoji: '🫣',
    seconds: 15,
    en: 'Share your most chaotic impulse purchase of the year — everyone reacts!',
    vi: 'Thú nhận món đồ "mua trong lúc bốc đồng" nhất của bạn trong năm nay!',
  },
  {
    id: 'spicy-13',
    vibe: 'spicy',
    emoji: '🍾',
    seconds: 15,
    en: 'Give a playful roast + immediate compliment to the friend on your right.',
    vi: 'Cà khịa nhẹ 1 câu rồi khen ngay 1 câu thật lòng cho người ngồi bên phải.',
  },
  {
    id: 'spicy-14',
    vibe: 'spicy',
    emoji: '💃',
    seconds: 15,
    en: 'Do a dramatic runway walk holding your gift box like it is a luxury handbag.',
    vi: 'Catwalk thật thần thái ôm hộp quà như đang xách túi hiệu tiền tỷ.',
  },
]

export interface RibbonFateMeta {
  fate: RibbonFateKind
  emoji: string
  accent: string
  titleEn: string
  titleVi: string
  descEn: string
  descVi: string
}

export const RIBBON_FATES: Record<RibbonFateKind, RibbonFateMeta> = {
  'frost-shield': {
    fate: 'frost-shield',
    emoji: '🛡️',
    accent: '#59AEC2',
    titleEn: 'Frost Shield',
    titleVi: 'Khiên Băng Bảo Vệ',
    descEn: 'Your gift is locked in frost — nobody can steal or swap it for the rest of the game!',
    descVi: 'Món quà này được khóa khiên băng — không ai có thể cướp hay tráo trong suốt buổi chơi!',
  },
  'santas-choice': {
    fate: 'santas-choice',
    emoji: '🎅',
    accent: '#F47670',
    titleEn: "Santa's Choice",
    titleVi: 'Quyền Chọn Của Noel',
    descEn: 'You decide which friend picks a gift next — skip the wheel!',
    descVi: 'Bạn được quyền chọn ngay ai sẽ là người mở quà tiếp theo!',
  },
  'golden-peek': {
    fate: 'golden-peek',
    emoji: '🔍',
    accent: '#F5BD4B',
    titleEn: 'Golden Peek',
    titleVi: 'Gợi Ý Vàng',
    descEn: 'Ask the room (or secretly ask the giver) 1 yes/no question about your box before tearing it open!',
    descVi: 'Hỏi cả phòng 1 câu hỏi Có/Không về món quà bên trong trước khi xé giấy!',
  },
  'gift-shuffle': {
    fate: 'gift-shuffle',
    emoji: '🔀',
    accent: '#E2854E',
    titleEn: 'Cabin Shuffle',
    titleVi: 'Hoán Đổi Bất Ngờ',
    descEn: 'Pick any 2 unshielded opened gifts under the tree and make their owners swap!',
    descVi: 'Chọn 2 món quà đã mở (không có khiên) và bắt chủ nhân của chúng tráo đổi cho nhau!',
  },
  'pass-circle': {
    fate: 'pass-circle',
    emoji: '🔄',
    accent: '#4EB374',
    titleEn: 'Reindeer Rotate',
    titleVi: 'Vòng Xoay Tuần Lộc',
    descEn: 'Choose Left or Right — every unshielded opened gift rotates one spot around the circle!',
    descVi: 'Chọn Trái hoặc Phải — tất cả quà đã mở (không có khiên) xoay vòng 1 vị trí!',
  },
}
