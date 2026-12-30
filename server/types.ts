export type ItemCategory =
  | 'ID Card'
  | 'Books'
  | 'Electronics'
  | 'Wallet'
  | 'Bags'
  | 'Keys'
  | 'Other';

export type ItemStatus = 'Lost' | 'Found' | 'Possible Match' | 'Returned';

export type ReportType = 'lost' | 'found';

export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export type UserRole = 'student' | 'admin';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'ID Card',
  'Books',
  'Electronics',
  'Wallet',
  'Bags',
  'Keys',
  'Other',
];

export const CAMPUS_LOCATIONS: string[] = [
  'Central Library',
  'Science Block',
  'Engineering Hall',
  'Main Cafeteria',
  'Student Union',
  'Lecture Hall B',
  'Sports Complex',
  'Hostel North Gate',
  'Innovation Lab',
  'Parking Lot A',
];

export const ITEM_STATUSES: ItemStatus[] = [
  'Lost',
  'Found',
  'Possible Match',
  'Returned',
];

export interface StudentRecord {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  department: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface ItemRecord {
  id: string;
  reporterId: string;
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  eventDate: string;
  imagePath: string;
  status: ItemStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MessageRecord {
  id: string;
  itemId: string;
  senderId: string;
  recipientId: string;
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ClaimRecord {
  id: string;
  itemId: string;
  claimantId: string;
  verificationDetails: string;
  status: ClaimStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  role: UserRole;
  expiresAt: string;
  createdAt: string;
}

export interface AdminConfig {
  claimed: boolean;
  passwordHash: string;
  fullName: string;
  email: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  students: StudentRecord[];
  items: ItemRecord[];
  messages: MessageRecord[];
  claims: ClaimRecord[];
  sessions: SessionRecord[];
  admin: AdminConfig;
}

export interface PublicReporter {
  id: string;
  fullName: string;
  department: string;
  studentCode: string;
}

export interface MatchCandidate {
  matchedItemId: string;
  score: number;
  reasons: string[];
  matchedItem: ItemDTO;
}

export interface ItemDTO {
  id: string;
  reporterId: string;
  reporter: PublicReporter;
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  eventDate: string;
  imagePath: string;
  status: ItemStatus;
  possibleMatchCount: number;
  createdAt: string;
  updatedAt: string;
}
