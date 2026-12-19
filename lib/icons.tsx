import React from 'react';
import {
  Utensils,
  Coffee,
  ShoppingBag,
  Car,
  Fuel,
  Home,
  Zap,
  HeartPulse,
  Dumbbell,
  Smartphone,
  Gift,
  BookOpen,
  Briefcase,
  Wallet,
  Landmark,
  CreditCard,
  PiggyBank,
  Coins,
  Users,
  Baby,
  Scissors,
  Laptop,
  Plane,
  Tag,
  TrendingUp,
  Award,
  HandCoins,
  Receipt,
  ShoppingCart,
  Wrench,
  Music,
  ShieldCheck,
  Clapperboard,
  PartyPopper,
  BriefcaseBusiness,
  CalendarClock,
  Clock,
  KeyRound,
  type LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  Utensils,
  Coffee,
  ShoppingBag,
  ShoppingCart,
  Car,
  Fuel,
  Home,
  Zap,
  HeartPulse,
  Dumbbell,
  Smartphone,
  Gift,
  BookOpen,
  Briefcase,
  Wallet,
  Landmark,
  CreditCard,
  PiggyBank,
  Coins,
  Users,
  Baby,
  Scissors,
  Laptop,
  Plane,
  Tag,
  TrendingUp,
  Award,
  HandCoins,
  Receipt,
  Wrench,
  Music,
  ShieldCheck,
  Clapperboard,
  PartyPopper,
  BriefcaseBusiness,
  CalendarClock,
  Clock,
  KeyRound,
};

export const ICON_GROUPS: Array<{ label: string; icons: string[] }> = [
  {
    label: 'Food & Shopping',
    icons: ['Utensils', 'Coffee', 'ShoppingCart', 'ShoppingBag', 'Gift'],
  },
  {
    label: 'Transport & Travel',
    icons: ['Car', 'Fuel', 'Plane', 'Wrench'],
  },
  {
    label: 'Home, Bills & Tech',
    icons: ['Home', 'KeyRound', 'Zap', 'Smartphone', 'Laptop', 'Receipt'],
  },
  {
    label: 'Health & Lifestyle',
    icons: ['HeartPulse', 'Dumbbell', 'Scissors', 'Baby', 'BookOpen', 'Music', 'Clapperboard', 'PartyPopper', 'Users'],
  },
  {
    label: 'Money & Work',
    icons: ['Briefcase', 'BriefcaseBusiness', 'Clock', 'CalendarClock', 'Wallet', 'Landmark', 'CreditCard', 'PiggyBank', 'Coins', 'HandCoins', 'TrendingUp', 'Award', 'ShieldCheck', 'Tag'],
  },
];

export const CATEGORY_ICON_NAMES = ICON_GROUPS.flatMap((g) => g.icons);

export const ACCOUNT_ICON_NAMES = [
  'Wallet',
  'Landmark',
  'Smartphone',
  'CreditCard',
  'PiggyBank',
  'Coins',
];

export const COLOR_PALETTE = [
  '#10b981', // emerald
  '#f59e0b', // amber
  '#3b82f6', // blue
  '#ef4444', // red
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#14b8a6', // teal
  '#6366f1', // indigo
  '#84cc16', // lime
  '#64748b', // slate
];

export function DynamicIcon({
  name,
  className = 'w-5 h-5',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const IconComponent = ICON_MAP[name] || Tag;
  return <IconComponent className={className} style={style} />;
}
