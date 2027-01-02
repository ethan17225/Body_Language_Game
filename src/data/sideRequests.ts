import type { SideRequestPrompt } from '../types/sideRequest.ts'

export interface CategoryBlitzTopic {
  en: string
  vi: string
}

export const CATEGORY_BLITZ_TOPICS: readonly CategoryBlitzTopic[] = [
  { en: 'Street foods', vi: 'Món ăn đường phố' },
  { en: 'Animals', vi: 'Các loài động vật' },
  { en: 'Fruits & drinks', vi: 'Trái cây & đồ uống' },
  { en: 'Famous movies or shows', vi: 'Phim hoặc show nổi tiếng' },
  { en: 'Things in a kitchen', vi: 'Đồ dùng trong bếp' },
  { en: 'Countries or cities', vi: 'Quốc gia hoặc thành phố' },
  { en: 'Jobs & professions', vi: 'Nghề nghiệp' },
  { en: 'Sports & games', vi: 'Thể thao & trò chơi' },
]

export const SIDE_REQUEST_PROMPTS: readonly SideRequestPrompt[] = [
  {
    id: 'sing-song',
    effort: 'high',
    seconds: 60,
    emoji: '🎤',
    titleEn: 'Sing a 1-Minute Song',
    titleVi: 'Hát liên tục 1 phút',
    descEn: 'Sing any song out loud for 60 seconds straight without stopping.',
    descVi: 'Hát to một bài hát bất kỳ liên tục trong 60 giây không ngừng.',
  },
  {
    id: 'exercise-burst',
    effort: 'medium-high',
    seconds: 45,
    emoji: '💪',
    titleEn: 'Exercise Burst',
    titleVi: 'Thử thách thể lực',
    descEn: 'Complete 15 push-ups, or 25 squats or jumping jacks, before the timer ends.',
    descVi: 'Hoàn thành 15 cái chống đẩy, hoặc 25 cái squat hay bật nhảy trước khi hết giờ.',
  },
  {
    id: 'one-leg-statue',
    effort: 'medium',
    seconds: 30,
    emoji: '🦸',
    titleEn: 'One-Leg Statue',
    titleVi: 'Tượng một chân',
    descEn: 'Hold a silly superhero pose on one foot for 30 seconds without wobbling or laughing.',
    descVi: 'Giữ dáng siêu anh hùng hài hước trên một chân trong 30 giây không loạng choạng hay bật cười.',
  },
  {
    id: 'category-blitz',
    effort: 'quick',
    seconds: 20,
    emoji: '⚡',
    titleEn: 'Rapid-Fire Category Blitz',
    titleVi: 'Kể tên siêu tốc',
    descEn: 'Name 10 items in a random category within 20 seconds without repeating.',
    descVi: 'Kể tên 10 thứ thuộc một chủ đề ngẫu nhiên trong 20 giây không lặp lại.',
  },
  {
    id: 'hold-skyla',
    effort: 'medium-high',
    seconds: 20,
    emoji: '🐶',
    titleEn: 'Hold Skyla Calm',
    titleVi: 'Bế Skyla thật êm',
    descEn: 'Hold Skyla gently for 20 seconds without letting her squirm to get down or walk away.',
    descVi: 'Bế Skyla nhẹ nhàng trong 20 giây và đừng để bé vùng vẫy đòi đi xuống hoặc bỏ đi.',
  },
  {
    id: 'call-skyla',
    effort: 'medium',
    seconds: 25,
    emoji: '🐾',
    titleEn: 'Call Skyla Over',
    titleVi: 'Gọi Skyla lại gần',
    descEn: 'Stand a few steps away and get Skyla to walk over using only voice, clapping, or funny sounds, with no treats or pulling.',
    descVi: 'Đứng cách vài bước và gọi Skyla tự chạy lại chỉ bằng giọng nói, vỗ tay hoặc âm thanh vui nhộn, không dùng đồ ăn hay kéo bé.',
  },
  {
    id: 'skyla-selfie',
    effort: 'medium',
    seconds: 30,
    emoji: '📸',
    titleEn: 'Skyla Selfie Challenge',
    titleVi: 'Chụp selfie cùng Skyla',
    descEn: 'Take a photo with Skyla where both you and Skyla look at the camera at the same time.',
    descVi: 'Chụp một tấm ảnh selfie cùng Skyla sao cho cả bạn và bé đều nhìn vào camera cùng lúc.',
  },
  {
    id: 'skyla-stare',
    effort: 'quick',
    seconds: 10,
    emoji: '👀',
    titleEn: 'Skyla Staring Contest',
    titleVi: 'Thi nhìn mắt với Skyla',
    descEn: 'Hold gentle eye contact with Skyla for 10 seconds straight without her looking away.',
    descVi: 'Nhìn mắt nhẹ nhàng với Skyla liên tục 10 giây mà không để bé quay mặt đi.',
  },
]
