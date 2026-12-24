import {
  Atom,
  BookOpen,
  Code2,
  Feather,
  Globe2,
  GraduationCap,
  MessageSquare,
  SearchCheck,
  Sigma,
  ClipboardList,
} from 'lucide-react';
import type { AiModeId } from '../types/app';

export function ModeIcon({ mode, className = 'w-4 h-4' }: { mode: AiModeId; className?: string }) {
  switch (mode) {
    case 'deep_research':
      return <SearchCheck className={className} />;
    case 'learning':
      return <GraduationCap className={className} />;
    case 'quran':
      return <BookOpen className={className} />;
    case 'geography':
      return <Globe2 className={className} />;
    case 'math':
      return <Sigma className={className} />;
    case 'science':
      return <Atom className={className} />;
    case 'creative':
      return <Feather className={className} />;
    case 'coding':
      return <Code2 className={className} />;
    case 'exam_prep':
      return <ClipboardList className={className} />;
    default:
      return <MessageSquare className={className} />;
  }
}
