import React from 'react';
import {
  BookOpen,
  CalendarDays,
  Clock,
  Coffee,
  Compass,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react';

export interface ModuleIconOption {
  id: string;
  label: string;
}

export const MODULE_ICON_OPTIONS: ModuleIconOption[] = [
  {id: 'sparkles', label: 'Fokus'},
  {id: 'droplets', label: 'Hidrasi'},
  {id: 'dumbbell', label: 'Olahraga'},
  {id: 'book', label: 'Baca'},
  {id: 'moon', label: 'Tidur'},
  {id: 'sun', label: 'Pagi'},
  {id: 'heart', label: 'Kesehatan'},
  {id: 'leaf', label: 'Nutrisi'},
  {id: 'coffee', label: 'Santai'},
  {id: 'target', label: 'Target'},
  {id: 'flame', label: 'Konsisten'},
  {id: 'compass', label: 'Refleksi'},
];

const LEGACY_EMOJI_MAP: Record<string, string> = {
  '✨': 'sparkles',
  '💧': 'droplets',
  '💪': 'dumbbell',
  '🏋️': 'dumbbell',
  '📖': 'book',
  '📚': 'book',
  '🌙': 'moon',
  '☀️': 'sun',
  '❤️': 'heart',
  '🩷': 'heart',
  '🌿': 'leaf',
  '🥗': 'leaf',
  '☕': 'coffee',
  '🎯': 'target',
  '🔥': 'flame',
  '🧭': 'compass',
  '👣': 'footprints',
  '⏰': 'clock',
};

export function normalizeIconKey(raw?: string): string {
  if (!raw) return 'sparkles';
  const trimmed = raw.trim();
  if (LEGACY_EMOJI_MAP[trimmed]) return LEGACY_EMOJI_MAP[trimmed];
  const valid = MODULE_ICON_OPTIONS.some((opt) => opt.id === trimmed);
  if (valid || trimmed === 'footprints' || trimmed === 'clock' || trimmed === 'calendar') {
    return trimmed;
  }
  return 'sparkles';
}

interface ModuleIconProps {
  name?: string;
  className?: string;
}

export const ModuleIcon: React.FC<ModuleIconProps> = ({name, className = 'w-4 h-4'}) => {
  const key = normalizeIconKey(name);
  switch (key) {
    case 'droplets':
      return <Droplets className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'footprints':
      return <Footprints className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'calendar':
      return <CalendarDays className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
};
