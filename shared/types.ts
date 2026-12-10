export type UserRole = 'user' | 'admin';

export type LanguageCode = 'en' | 'es' | 'fr' | 'hi' | 'de';

export const ITEM_CATEGORIES = [
  'Electronics',
  'Bags',
  'Documents',
  'Jewellery',
  'Clothing',
  'Accessories',
  'Books',
  'Keys',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type ItemType = 'lost' | 'found';

export type ItemStatus =
  | 'active'
  | 'possible_match_found'
  | 'verification_pending'
  | 'under_admin_review'
  | 'approved_for_handover'
  | 'recovered'
  | 'closed'
  | 'expired';

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  country: string;
  city: string;
  language: LanguageCode;
  active: boolean;
  createdAt: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
  resetCode?: string;
  resetCodeExpiresAt?: string;
}

export interface AIVisualProfile {
  objectType: string;
  primaryColors: string[];
  visibleFeatures: string[];
  material: string;
  brandGuess: string;
  summary: string;
}

export interface ItemRecord {
  id: string;
  userId: string;
  reporterName: string;
  type: ItemType;
  itemName: string;
  category: ItemCategory;
  color: string;
  brand: string;
  description: string;
  uniqueFeatures: string;
  privateVerificationHint?: string; // Stripped from public API responses
  imageUrl: string;
  country: string;
  state: string;
  city: string;
  location: string;
  lat?: number | null;
  lng?: number | null;
  date: string; // YYYY-MM-DD
  additionalInfo: string;
  status: ItemStatus;
  aiVisualProfile?: AIVisualProfile | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export type MatchPriority = 'high' | 'review' | 'low';

export type MatchStatus =
  | 'pending'
  | 'verification_requested'
  | 'under_review'
  | 'approved'
  | 'dismissed';

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  overallScore: number;
  imageScore: number;
  descriptionScore: number;
  locationScore: number;
  dateScore: number;
  priority: MatchPriority;
  imageComparison: string;
  descriptionComparison: string;
  locationComparison: string;
  dateComparison: string;
  explanation: string;
  aiPowered: boolean;
  status: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface EnrichedMatch extends MatchRecord {
  lostItem?: ItemRecord;
  foundItem?: ItemRecord;
}

export type NotificationType =
  | 'match_found'
  | 'verification_request'
  | 'verification_decision'
  | 'status_change'
  | 'contact_request'
  | 'expiry_warning'
  | 'admin_notice';

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId: string;
  relatedMatchId?: string;
  read: boolean;
  createdAt: string;
}

export interface VerificationRequest {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  requesterId: string;
  requesterName: string;
  ownerUserId: string;
  questions: string[];
  answers: string[];
  aiConsistencyAssessment: string;
  inconsistencyFlags: string[];
  status: 'pending_answers' | 'under_admin_review' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryRequest {
  id: string;
  itemId: string;
  matchId?: string;
  requesterId: string;
  requesterName: string;
  handoverGuidance: string;
  status:
    | 'requested'
    | 'under_admin_review'
    | 'approved_for_handover'
    | 'recovered'
    | 'rejected';
  confirmedByUserAt?: string;
  confirmedByAdminAt?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  targetItemId: string;
  targetItemName?: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  adminResolution?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContactRequest {
  id: string;
  matchId: string;
  itemId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  initialMessage: string;
  replyMessage?: string;
  status: 'pending' | 'accepted' | 'rejected';
  moderatedFlag: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackRecord {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  status: 'published' | 'flagged' | 'hidden';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface DuplicateWarning {
  itemId: string;
  itemName: string;
  city: string;
  date: string;
  similarityScore: number;
  reason: string;
}
