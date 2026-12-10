import fs from 'fs/promises';
import path from 'path';
import type {
  AuditLogRecord,
  ComplaintRecord,
  ContactRequest,
  FeedbackRecord,
  ItemRecord,
  MatchRecord,
  NotificationRecord,
  RecoveryRequest,
  StoredUser,
  VerificationRequest,
} from '../shared/types.ts';

export interface DatabaseSchema {
  users: StoredUser[];
  items: ItemRecord[];
  matches: MatchRecord[];
  notifications: NotificationRecord[];
  verificationRequests: VerificationRequest[];
  recoveryRequests: RecoveryRequest[];
  complaints: ComplaintRecord[];
  contactRequests: ContactRequest[];
  feedback: FeedbackRecord[];
  auditLogs: AuditLogRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

function createInitialSeedData(): DatabaseSchema {
  const now = new Date().toISOString();
  const futureExpiry = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();

  const sampleItems: ItemRecord[] = [
    {
      id: 'item_lost_backpack_1',
      userId: 'catalog_sample_1',
      reporterName: 'Aarav M.',
      type: 'lost',
      itemName: 'Blue Backpack',
      category: 'Bags',
      color: 'Navy Blue',
      brand: 'UrbanTrail',
      description: 'Blue backpack with black zip, padded laptop sleeve, and side water bottle pocket.',
      uniqueFeatures: 'Small silver keyring loop clipped to the upper front zipper pull',
      privateVerificationHint: 'Contains a spiral notebook with initials A.M. on the inside cover',
      imageUrl: '/src/assets/images/sample_blue_backpack_1796878678137.jpg',
      country: 'India',
      state: 'Telangana',
      city: 'Hyderabad',
      location: 'Secunderabad Railway Station, Platform 4',
      lat: 17.4344,
      lng: 78.5013,
      date: '2026-12-07',
      additionalInfo: 'Left near the main waiting bench around 11:30 AM.',
      status: 'possible_match_found',
      aiVisualProfile: {
        objectType: 'Travel Backpack',
        primaryColors: ['Navy Blue', 'Black'],
        visibleFeatures: ['Matte black front zippers', 'Side mesh pocket with steel bottle', 'Padded top handle'],
        material: 'Nylon canvas',
        brandGuess: 'UrbanTrail / Outdoor travel pack',
        summary: 'Deep navy blue nylon travel backpack with matte black zippers and side bottle compartment resting on a stone station bench.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'item_found_backpack_1',
      userId: 'catalog_sample_2',
      reporterName: 'Station Desk Staff',
      type: 'found',
      itemName: 'Navy Blue Travel Backpack',
      category: 'Bags',
      color: 'Dark Blue',
      brand: 'Unknown',
      description: 'Blue backpack with black zip and steel bottle in the side pocket found on a stone platform bench.',
      uniqueFeatures: 'Has black compression straps on both sides and dual front zip compartments',
      privateVerificationHint: 'Notebook inside front pocket with initials A.M.',
      imageUrl: '/src/assets/images/sample_blue_backpack_1796878678137.jpg',
      country: 'India',
      state: 'Telangana',
      city: 'Hyderabad',
      location: 'Secunderabad Railway Station Lost Property Office',
      lat: 17.4348,
      lng: 78.5019,
      date: '2026-12-07',
      additionalInfo: 'Turned in to the station lost property counter at 12:15 PM.',
      status: 'possible_match_found',
      aiVisualProfile: {
        objectType: 'Travel Backpack',
        primaryColors: ['Navy Blue', 'Black'],
        visibleFeatures: ['Matte black vertical zipper', 'Side pocket with metal bottle', 'Black side buckle straps'],
        material: 'Woven nylon',
        brandGuess: 'Unbranded travel pack',
        summary: 'Dark blue woven nylon backpack featuring matte black zippers and side buckle straps.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'item_lost_wallet_1',
      userId: 'catalog_sample_1',
      reporterName: 'Clara W.',
      type: 'lost',
      itemName: 'Black Leather Wallet',
      category: 'Accessories',
      color: 'Black',
      brand: 'Bellroy',
      description: 'Black leather wallet with a small brown mark near the lower stitched corner.',
      uniqueFeatures: 'Distinct warm brown scuff mark on the bottom right corner',
      privateVerificationHint: 'Contains a green library card and a transit pass',
      imageUrl: '/src/assets/images/sample_black_wallet_1796878678395.jpg',
      country: 'United Kingdom',
      state: 'England',
      city: 'London',
      location: 'King’s Cross Concourse Cafe',
      lat: 51.5308,
      lng: -0.1238,
      date: '2026-12-08',
      additionalInfo: 'Dropped near the window counter table.',
      status: 'possible_match_found',
      aiVisualProfile: {
        objectType: 'Bifold Leather Wallet',
        primaryColors: ['Black', 'Brown'],
        visibleFeatures: ['Stitched perimeter', 'Visible warm brown wear spot on corner'],
        material: 'Full-grain leather',
        brandGuess: 'Classic bifold',
        summary: 'Dark black leather bifold wallet showing a distinct warm brown scuff mark on the lower corner.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'item_found_wallet_1',
      userId: 'catalog_sample_2',
      reporterName: 'Cafe Barista',
      type: 'found',
      itemName: 'Dark Leather Bifold Wallet',
      category: 'Accessories',
      color: 'Dark Black',
      brand: 'Unknown',
      description: 'Dark black wallet with a brown spot found under a wooden cafe table.',
      uniqueFeatures: 'Noticeable tan-brown scuff mark on the lower edge',
      privateVerificationHint: 'Green library card inside inner sleeve',
      imageUrl: '/src/assets/images/sample_black_wallet_1796878678395.jpg',
      country: 'United Kingdom',
      state: 'England',
      city: 'London',
      location: 'King’s Cross Station Cafe Area',
      lat: 51.5311,
      lng: -0.1241,
      date: '2026-12-08',
      additionalInfo: 'Kept securely behind the cafe reception desk.',
      status: 'possible_match_found',
      aiVisualProfile: {
        objectType: 'Bifold Wallet',
        primaryColors: ['Black', 'Tan Brown'],
        visibleFeatures: ['Textured dark leather', 'Brown corner abrasion'],
        material: 'Leather',
        brandGuess: 'Unknown',
        summary: 'Black textured leather bifold wallet with a brown scuff spot on the corner.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'item_lost_laptop_1',
      userId: 'catalog_sample_1',
      reporterName: 'Kenji T.',
      type: 'lost',
      itemName: 'Silver Ultrabook Laptop',
      category: 'Electronics',
      color: 'Silver',
      brand: 'MacBook',
      description: 'Silver 14-inch aluminum laptop with a minimalist blue mountain ridge sticker on the lid.',
      uniqueFeatures: 'Blue mountain outline decal on the bottom-right edge of the lid',
      privateVerificationHint: 'Lock screen wallpaper shows Mount Fuji at sunrise',
      imageUrl: '/src/assets/images/sample_silver_laptop_1796878677408.jpg',
      country: 'Japan',
      state: 'Tokyo',
      city: 'Tokyo',
      location: 'Shibuya Station North Study Lounge',
      lat: 35.658,
      lng: 139.7016,
      date: '2026-12-06',
      additionalInfo: 'Was inside a charcoal sleeve when misplaced.',
      status: 'active',
      aiVisualProfile: {
        objectType: 'Laptop Computer',
        primaryColors: ['Silver', 'Navy Blue'],
        visibleFeatures: ['Aluminum unibody', 'Blue mountain decal sticker near front right corner'],
        material: 'Brushed aluminum',
        brandGuess: 'Apple MacBook',
        summary: 'Silver aluminum laptop closed on a stone table with a blue mountain silhouette sticker.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'item_found_keys_1',
      userId: 'catalog_sample_2',
      reporterName: 'Park Security',
      type: 'found',
      itemName: 'Brass Keyring with Leather Fob',
      category: 'Keys',
      color: 'Brass and Tan',
      brand: 'Yale',
      description: 'Brass keyring holding three house keys and a stitched tan leather tag stamped HOME.',
      uniqueFeatures: 'Leather fob stamped HOME with small key icon; one Yale brass/silver key',
      privateVerificationHint: 'Key stamped 246 on top face',
      imageUrl: '/src/assets/images/sample_brass_keys_1796878679460.jpg',
      country: 'United States',
      state: 'New York',
      city: 'New York',
      location: 'Bryant Park East Entrance',
      lat: 40.7536,
      lng: -73.9832,
      date: '2026-12-09',
      additionalInfo: 'Held at the Bryant Park Visitor Kiosk.',
      status: 'active',
      aiVisualProfile: {
        objectType: 'Set of Keys',
        primaryColors: ['Brass', 'Silver', 'Tan'],
        visibleFeatures: ['Stitched leather fob stamped HOME', 'Three metal keys including Yale 246'],
        material: 'Brass, steel, and stitched leather',
        brandGuess: 'Yale',
        summary: 'Three metal house keys attached to a brass ring with a stitched tan leather HOME fob.',
      },
      expiresAt: futureExpiry,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const sampleMatches: MatchRecord[] = [
    {
      id: 'match_backpack_1',
      lostItemId: 'item_lost_backpack_1',
      foundItemId: 'item_found_backpack_1',
      overallScore: 93,
      imageScore: 95,
      descriptionScore: 91,
      locationScore: 96,
      dateScore: 100,
      priority: 'high',
      imageComparison: 'Both photographs depict a deep navy blue nylon travel backpack with matte black vertical zippers, side compression straps, and a metallic bottle in the side pocket.',
      descriptionComparison: 'Both descriptions specify a blue backpack with a black zip and padded compartments; minor brand omission in the found report is consistent with third-party finders.',
      locationComparison: 'Both reports originate from Secunderabad Railway Station in Hyderabad, Telangana, India (~0.08 km apart).',
      dateComparison: 'Reported lost and found on the exact same day (2026-12-07).',
      explanation: 'Strong visual, semantic, geographic, and same-day alignment. Ownership verification is still required before handover.',
      aiPowered: false,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'match_wallet_1',
      lostItemId: 'item_lost_wallet_1',
      foundItemId: 'item_found_wallet_1',
      overallScore: 91,
      imageScore: 94,
      descriptionScore: 89,
      locationScore: 92,
      dateScore: 100,
      priority: 'high',
      imageComparison: 'Both images show a textured black leather bifold wallet with a distinctive warm brown scuff mark near the lower corner.',
      descriptionComparison: 'Semantic phrasing aligns closely: "Black leather wallet with a small brown mark" matches "Dark black wallet with a brown spot."',
      locationComparison: 'Both records are in London, England near King’s Cross Station (~0.04 km apart).',
      dateComparison: 'Lost and found on the same date (2026-12-08).',
      explanation: 'High visual and descriptive alignment in the same transit hub on the same date. Verify inner card contents before approving return.',
      aiPowered: false,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const sampleFeedback: FeedbackRecord[] = [
    {
      id: 'fb_1',
      userId: 'catalog_sample_1',
      userName: 'Aarav M.',
      rating: 5,
      comment: 'Matched my navy backpack within minutes of the railway desk filing the found report.',
      status: 'published',
      createdAt: now,
    },
  ];

  return {
    users: [],
    items: sampleItems,
    matches: sampleMatches,
    notifications: [],
    verificationRequests: [],
    recoveryRequests: [],
    complaints: [],
    contactRequests: [],
    feedback: sampleFeedback,
    auditLogs: [],
  };
}

let cachedDb: DatabaseSchema | null = null;
let writeChain: Promise<void> = Promise.resolve();

export async function ensureDb(): Promise<DatabaseSchema> {
  if (cachedDb) {
    return cachedDb;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const seed = createInitialSeedData();
    cachedDb = {
      users: parsed.users ?? seed.users,
      items: parsed.items ?? seed.items,
      matches: parsed.matches ?? seed.matches,
      notifications: parsed.notifications ?? seed.notifications,
      verificationRequests: parsed.verificationRequests ?? seed.verificationRequests,
      recoveryRequests: parsed.recoveryRequests ?? seed.recoveryRequests,
      complaints: parsed.complaints ?? seed.complaints,
      contactRequests: parsed.contactRequests ?? seed.contactRequests,
      feedback: parsed.feedback ?? seed.feedback,
      auditLogs: parsed.auditLogs ?? seed.auditLogs,
    };
  } catch {
    cachedDb = createInitialSeedData();
    await persistDb(cachedDb);
  }
  return cachedDb;
}

async function persistDb(db: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  await fs.rename(tmpFile, DB_FILE);
}

export async function mutateDb<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const resultPromise = writeChain.then(async () => {
    const db = await ensureDb();
    const result = await fn(db);
    await persistDb(db);
    return result;
  });
  writeChain = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

export async function readDb<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const db = await ensureDb();
  return fn(db);
}

export function sanitizeItemForPublic(item: ItemRecord, viewerUserId?: string, viewerRole?: string): ItemRecord {
  const isOwnerOrAdmin = viewerRole === 'admin' || (viewerUserId && item.userId === viewerUserId);
  if (isOwnerOrAdmin) {
    return { ...item };
  }
  const { privateVerificationHint: _hidden, ...publicCopy } = item;
  return publicCopy;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
