
export enum SegmentType {
  TEXT = 'TEXT',
  FORMULA = 'FORMULA',
  STEP = 'STEP',
  IMAGE = 'IMAGE'
}

export interface SyncPoint {
  id: string;
  text: string;
  type: SegmentType;
  visualContent?: string; // URL for image, LaTeX for formula, Step text
  visualDescription?: string; // For generating images or alt text
  duration?: number; // Estimated duration in seconds (optional)
  audioUrl?: string; // URL for generated audio
  metadata?: Record<string, any>;
}

export interface VoiceClone {
  id: string;
  name: string;
  description?: string;
  audioUrl?: string;
  sampleAudioUrl?: string;
  status?: 'processing' | 'ready' | 'completed' | 'failed';
  createdAt?: string;
  creatorId?: string;
  isDefault?: boolean;
  trainingProgress?: number;
}

export interface VoiceRecording {
  blob: Blob;
  url: string;
  duration: number;
  sampleRate: number;
}

export interface VoiceUploadResponse {
  voiceId: string;
  name?: string;
  previewUrl?: string;
  status?: 'processing' | 'ready' | 'completed' | 'failed';
  message?: string;
}

export const FREE_VOICE_PROFILES: VoiceProfile[] = [
  { id: 'elena-stem', name: 'Dr. Elena Vance (STEM)', accent: 'Neutral', language: 'en-US' },
  { id: 'marcus-clear', name: 'Prof. Marcus (Calculus)', accent: 'British', language: 'en-GB' },
  { id: 'aminata-tutor', name: 'Aminata (Friendly Tutor)', accent: 'West African', language: 'en-SL' }
];

export interface WordTimestamp {
  word: string;
  startMs: number;
  endMs: number;
  sentenceIndex?: number;
}

export interface VoiceProfile {
  id: string;
  name: string;
  type?: 'PREMADE' | 'CLONED';
  description?: string;
  language?: string;
  accent: string;
  gender?: 'male' | 'female' | 'neutral';
  age?: 'young' | 'adult' | 'mature';
  style?: 'narrative' | 'conversational' | 'professional' | 'casual' | 'dramatic';
  previewUrl?: string;
  sampleAudioUrl?: string;
  isPremium?: boolean;
  isCustom?: boolean;
  creatorId?: string;
  tags?: string[];
  rating?: number;
  usageCount?: number;
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface Chapter {
  id: string;
  title: string;
  content?: string; // HTML or Markdown
  text?: string;
  audioUrl?: string;
  duration?: number; // in seconds
  durationMs?: number; // in milliseconds
  order?: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverUrl: string;
  coverImage?: string;
  description: string;
  price?: number;
  priceUSD?: number;
  priceSLL?: number;
  hasVideo?: boolean;
  videoUrl?: string;
  rating: number;
  category: string;
  genre?: string;
  status?: 'draft' | 'published' | 'archived' | 'pending' | 'approved' | 'rejected';
  pageCount?: number;
  reviews: Review[];
  chapters: Chapter[];
  content?: SyncPoint[];
  voiceProfileId?: string; // ID of the voice to use for TTS
  aiSummary?: string;
  totalDuration?: number; // in seconds
  creatorId?: string;
  createdAt?: string;
  Seller?: {
    id?: string;
    businessName?: string;
    User?: { name: string; email?: string };
  };
}

export type ViewState = 'HOME' | 'LOGIN' | 'MARKETPLACE' | 'LIBRARY' | 'STUDIO' | 'READER' | 'MAPS' | 'VISION' | 'CHECKOUT' | 'WALLET' | 'SELLER_DASHBOARD' | 'SELLER_ONBOARDING' | 'SELLER_REGISTRATION' | 'SELLER_REQUEST' | 'REGISTER' | 'REFERRALS' | 'READING_ANALYTICS' | 'NOT_FOUND' | 'ADMIN_DASHBOARD' | 'ADMIN_BOOK_MANAGEMENT' | 'ADMIN_WALLET_MANAGEMENT' | 'PRIVACY' | 'TERMS' | 'ABOUT' | 'CONTACT' | 'FAQ' | 'SUPPORT' | 'BOOK_EDITOR';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'learner' | 'seller' | 'admin' | 'support';
  walletBalance: {
    sll: number;
    usd: number;
  };
  avatarUrl?: string;
  status?: 'Active' | 'Suspended' | 'Pending';
  kyc_status?: 'unverified' | 'pending' | 'approved' | 'rejected';
  referralCode?: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: 'deposit' | 'withdrawal' | 'purchase' | 'refund' | 'payout' | 'admin_adjustment';
  amount: number;
  currency: 'USD' | 'SLL';
  status: 'pending' | 'completed' | 'failed' | 'rejected';
  method?: string;
  accountNumber?: string;
  description?: string;
  rejectionReason?: string;
  createdAt: string;
  User?: { name: string; email: string };
}

export interface Subscription {
  id: string;
  userId: string;
  groupId?: string;
  sponsorId?: string;
  planId: string;
  status: 'active' | 'expired' | 'cancelled';
  startDate: string;
  endDate: string;
  amount: number;
  currency: 'USD' | 'SLL';
  allowedBookIds?: string[] | null;
  tier?: 'halfDay' | 'daily' | 'weekly' | 'monthly';
  isActive?: boolean;
  autoRenew?: boolean;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  targetId: string;
  details: Record<string, any>;
  createdAt: string;
  User: { name: string; email: string };
}

export interface FormulaBreakdown {
  id: string;
  latex: string;
  explanation: string;
  concepts: string[];
}

export interface ConceptDefinition {
  id: string;
  name: string;
  description: string;
  visualUrl?: string;
}

export interface SearchResults {
  query: string;
  results: {
    books: Book[];
    formulas: FormulaBreakdown[];
    concepts: ConceptDefinition[];
  };
}

export interface SellerProfile {
  id: string;
  userId: string;
  storeName?: string;
  businessName?: string;
  bio?: string;
  status: 'pending' | 'active' | 'approved' | 'rejected';
  commissionRate?: number;
  logoUrl?: string;
  createdAt?: string;
  User: { name: string; email: string };
}

export interface Note {
  id: string;
  bookId: string;
  pageId: number;
  content: string;
  color?: string;
  highlightText?: string;
  createdAt: string;
}

export interface UserGroup {
  id: string;
  name: string;
  description?: string;
  type: 'CUG' | 'ORGANIZATION' | 'GOVERNMENT' | 'PRIVATE';
  sponsorId?: string;
  status: 'pending' | 'active' | 'inactive';
  maxMembers: number;
  prepaidBalance: number;
  currency: 'USD' | 'SLL';
  allowedBookIds?: string[] | null;
  GroupSponsor?: { name: string; email: string };
  GroupMembers?: Array<{ id: string }>;
}

export interface GroundingChunk {
  web?: { uri: string; title: string };
  maps?: {
    uri: string;
    title: string;
    placeAnswerSources?: { reviewSnippets: { text: string }[] }[];
  };
}

