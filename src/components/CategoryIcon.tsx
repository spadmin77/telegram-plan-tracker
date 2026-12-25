import {
  CalendarCheck,
  GraduationCap,
  HeartHandshake,
  MoonStar,
  Music2,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import type { ActivityCategory } from '../types';

interface Props {
  category: ActivityCategory;
  size?: number;
}

export function CategoryIcon({ category, size = 18 }: Props) {
  const icon = (() => {
    switch (category) {
      case 'worship':
        return <Music2 size={size} aria-hidden="true" />;
      case 'prayer':
        return <MoonStar size={size} aria-hidden="true" />;
      case 'training':
        return <GraduationCap size={size} aria-hidden="true" />;
      case 'media':
        return <Video size={size} aria-hidden="true" />;
      case 'charity':
        return <HeartHandshake size={size} aria-hidden="true" />;
      case 'fellowship':
        return <Users size={size} aria-hidden="true" />;
      case 'contribution':
        return <Wallet size={size} aria-hidden="true" />;
      default:
        return <CalendarCheck size={size} aria-hidden="true" />;
    }
  })();

  return <div className={`cat-icon cat-${category}`}>{icon}</div>;
}
