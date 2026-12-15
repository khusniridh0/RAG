import userAvatar from '@/assets/images/user.png'
import {
  Activity,
  Atom,
  AudioWaveform,
  Binary,
  Blocks,
  BookOpen,
  Bot,
  Boxes,
  Brain,
  ChartBarIcon,
  Code,
  Command,
  Compass,
  Cpu,
  Database,
  DatabaseCheck,
  Files,
  FileText,
  Flame,
  Folder,
  FolderArchive,
  GalleryVerticalEnd,
  GitBranch,
  HardDrive,
  Layers,
  Library,
  MessagesCircle,
  MessagesSquare,
  MessageSquareCode,
  Network,
  Rocket,
  Scroll,
  Search,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wand2,
  Workflow,
  Zap,
} from 'lucide-react'

export const DEFAULT_USER = {
  name: 'Pengguna Tamu',
  email: 'Sesi tidak disimpan',
  avatar: userAvatar,
}

export const DASHBOARD_PROJECTS = [
  {
    name: 'Acme Inc',
    logo: GalleryVerticalEnd,
    plan: 'Ruang Kerja',
  },
  {
    name: 'Acme Corp.',
    logo: AudioWaveform,
    plan: 'Ruang Kerja',
  },
  {
    name: 'Evil Corp.',
    logo: Command,
    plan: 'Ruang Kerja',
  },
]

export const DASHBOARD_FEATURES = [
  {
    key: 'chats',
    title: 'Obrolan RAG',
    url: '/',
    icon: MessagesCircle,
  },
  {
    key: 'analytic',
    title: 'Analitik',
    url: '/analytic',
    icon: ChartBarIcon,
  },
  {
    key: 'model',
    title: 'Model',
    url: '/model',
    icon: DatabaseCheck,
  },
]

export const NOTEBOOK_ICONS = [
  // AI & Intelligence
  { name: 'select_icon', value: 'Bot', Icon: Bot },
  { name: 'select_icon', value: 'Brain', Icon: Brain },
  { name: 'select_icon', value: 'Sparkles', Icon: Sparkles },
  { name: 'select_icon', value: 'Cpu', Icon: Cpu },
  { name: 'select_icon', value: 'Wand2', Icon: Wand2 },
  { name: 'select_icon', value: 'Atom', Icon: Atom },
  { name: 'select_icon', value: 'Binary', Icon: Binary },

  // Knowledge & Documents
  { name: 'select_icon', value: 'BookOpen', Icon: BookOpen },
  { name: 'select_icon', value: 'FileText', Icon: FileText },
  { name: 'select_icon', value: 'Library', Icon: Library },
  { name: 'select_icon', value: 'Folder', Icon: Folder },
  { name: 'select_icon', value: 'FolderArchive', Icon: FolderArchive },
  { name: 'select_icon', value: 'Files', Icon: Files },
  { name: 'select_icon', value: 'Scroll', Icon: Scroll },

  // Data, Vectors & Search
  { name: 'select_icon', value: 'Database', Icon: Database },
  { name: 'select_icon', value: 'Layers', Icon: Layers },
  { name: 'select_icon', value: 'Network', Icon: Network },
  { name: 'select_icon', value: 'Search', Icon: Search },
  { name: 'select_icon', value: 'Server', Icon: Server },
  { name: 'select_icon', value: 'HardDrive', Icon: HardDrive },
  { name: 'select_icon', value: 'Compass', Icon: Compass },

  // Code & Workflow
  { name: 'select_icon', value: 'Workflow', Icon: Workflow },
  { name: 'select_icon', value: 'Blocks', Icon: Blocks },
  { name: 'select_icon', value: 'Terminal', Icon: Terminal },
  { name: 'select_icon', value: 'Code', Icon: Code },
  { name: 'select_icon', value: 'GitBranch', Icon: GitBranch },
  { name: 'select_icon', value: 'Boxes', Icon: Boxes },
  { name: 'select_icon', value: 'Activity', Icon: Activity },

  // Chat, Speed & Security
  { name: 'select_icon', value: 'MessagesSquare', Icon: MessagesSquare },
  { name: 'select_icon', value: 'MessageSquareCode', Icon: MessageSquareCode },
  { name: 'select_icon', value: 'Send', Icon: Send },
  { name: 'select_icon', value: 'Zap', Icon: Zap },
  { name: 'select_icon', value: 'Flame', Icon: Flame },
  { name: 'select_icon', value: 'Rocket', Icon: Rocket },
  { name: 'select_icon', value: 'ShieldCheck', Icon: ShieldCheck },
]
