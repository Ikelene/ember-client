// The icons a plugin can use (PROTOCOL 18.5: the names are lucide's). One that isn't here draws nothing.
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, BarChart, Bell, BookOpen, Bookmark, Bot, Box, Bug, Calendar, Camera, Check, ChevronRight, Circle, Clock,
  Cloud, Code, Coffee, Coins, Copy, Cpu, CreditCard, Crown, Database, Download, ExternalLink, Eye, File, Flag, Flame, Folder, Gamepad2, Gift, GitBranch, Globe, Hammer,
  HardDrive, Hash, Headphones, Heart, HelpCircle, Home, Image as ImageIcon, Info, Key, Layers, Lightbulb, Link as LinkIcon, List, Lock, LogIn, LogOut, Mail,
  Map as MapIcon, MapPin, Megaphone, MessageCircle, Mic, Minus, Monitor, Moon, Music, Network, Package, Palette, Pause, Pencil, Phone, Pickaxe, Pin, Play, Plug, Plus,
  Power, Puzzle, Radio, RefreshCw, Rocket, Save, ScrollText, Search, Send, Server, Settings, Shield, ShoppingCart, Shuffle, Skull, Sparkles, Square, Star, StopCircle, Sun,
  Sword, Swords, Tag, Terminal, Thermometer, ThumbsDown, ThumbsUp, Ticket, Timer, Trash2, Trophy, Tv, Unlink, Upload, User, UserPlus, Users, Video, Volume2, Wifi, Wrench,
  X, Zap, Disc, FastForward, ListMusic, MicOff, Repeat, Rewind, SkipBack, SkipForward, Volume1, VolumeX,
} from 'lucide-react';

const ICONS = {
  'alert-triangle': AlertTriangle, 'arrow-down': ArrowDown, 'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'arrow-up': ArrowUp, award: Award, 'bar-chart': BarChart,
  bell: Bell, 'book-open': BookOpen, bookmark: Bookmark, bot: Bot, box: Box, bug: Bug, calendar: Calendar, camera: Camera, check: Check, 'chevron-right': ChevronRight,
  circle: Circle, clock: Clock, cloud: Cloud, code: Code, coffee: Coffee, coins: Coins, copy: Copy, cpu: Cpu, 'credit-card': CreditCard, crown: Crown, database: Database,
  download: Download, 'external-link': ExternalLink, eye: Eye, file: File, flag: Flag, flame: Flame, folder: Folder, 'gamepad-2': Gamepad2, gift: Gift,
  'git-branch': GitBranch, globe: Globe, hammer: Hammer, 'hard-drive': HardDrive, hash: Hash, headphones: Headphones, heart: Heart, 'help-circle': HelpCircle, home: Home,
  image: ImageIcon, info: Info, key: Key, layers: Layers, lightbulb: Lightbulb, link: LinkIcon, list: List, lock: Lock, 'log-in': LogIn, 'log-out': LogOut, mail: Mail,
  map: MapIcon, 'map-pin': MapPin, megaphone: Megaphone, 'message-circle': MessageCircle, mic: Mic, minus: Minus, monitor: Monitor, moon: Moon, music: Music,
  network: Network, package: Package, palette: Palette, pause: Pause, pencil: Pencil, phone: Phone, pickaxe: Pickaxe, pin: Pin, play: Play, plug: Plug, plus: Plus,
  power: Power, puzzle: Puzzle, radio: Radio, 'refresh-cw': RefreshCw, rocket: Rocket, save: Save, 'scroll-text': ScrollText, search: Search, send: Send, server: Server,
  settings: Settings, shield: Shield, 'shopping-cart': ShoppingCart, shuffle: Shuffle, skull: Skull, sparkles: Sparkles, square: Square, star: Star,
  'stop-circle': StopCircle, sun: Sun, sword: Sword, swords: Swords, tag: Tag, terminal: Terminal, thermometer: Thermometer, 'thumbs-down': ThumbsDown,
  'thumbs-up': ThumbsUp, ticket: Ticket, timer: Timer, 'trash-2': Trash2, trophy: Trophy, tv: Tv, unlink: Unlink, upload: Upload, user: User, 'user-plus': UserPlus,
  users: Users, video: Video, 'volume-2': Volume2, wifi: Wifi, wrench: Wrench, x: X, zap: Zap,
  disc: Disc, 'fast-forward': FastForward, 'list-music': ListMusic, 'mic-off': MicOff, repeat: Repeat, rewind: Rewind, 'skip-back': SkipBack, 'skip-forward': SkipForward,
  'volume-1': Volume1, 'volume-x': VolumeX,
};
export function PluginIcon({ name, size = 16, className }) {
  const I = Object.hasOwn(ICONS, name || '') ? ICONS[name] : null;
  return I ? <I size={size} className={className} aria-hidden="true" /> : null;
}
