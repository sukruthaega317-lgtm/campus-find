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

export interface AuthUser {
  userId: string;
  role: UserRole;
  fullName: string;
  email: string;
  studentId: string;
  department: string;
}

export interface PublicReporter {
  id: string;
  fullName: string;
  department: string;
  studentCode: string;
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

export interface MatchCandidate {
  matchedItemId: string;
  score: number;
  reasons: string[];
  matchedItem: ItemDTO;
}

export interface ClaimDTO {
  id: string;
  itemId: string;
  claimantId: string;
  verificationDetails: string;
  status: ClaimStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  claimantName?: string;
  claimantDepartment?: string;
  claimantCode?: string;
  itemTitle?: string;
  itemType?: ReportType;
  itemStatus?: ItemStatus;
}

export interface MessageDTO {
  id: string;
  itemId: string;
  senderId: string;
  recipientId: string;
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
  itemTitle: string;
  senderName: string;
  recipientName: string;
}

export interface ChatThreadDTO {
  threadKey: string;
  itemId: string;
  itemTitle: string;
  itemType: ReportType;
  itemStatus: ItemStatus;
  itemLocation: string;
  itemImagePath: string;
  partnerId: string;
  partnerName: string;
  partnerDepartment: string;
  lastMessage: string;
  lastSenderId: string;
  lastTimestamp: string;
  unreadCount: number;
  messageCount: number;
}

export interface DashboardPayload {
  stats: {
    totalLost: number;
    totalFound: number;
    possibleMatches: number;
    returnedItems: number;
    myReports: number;
    unreadMessages: number;
  };
  recentItems: ItemDTO[];
  userMatches: Array<{ sourceItem: ItemDTO; candidates: MatchCandidate[] }>;
  highlightedMatches: Array<{
    lostItem: ItemDTO;
    foundItem: ItemDTO;
    score: number;
    reasons: string[];
  }>;
}

export interface AdminOverviewPayload {
  stats: {
    totalReports: number;
    totalStudents: number;
    pendingClaims: number;
    possibleMatches: number;
    returnedItems: number;
  };
  items: ItemDTO[];
  students: Array<{
    id: string;
    studentId: string;
    fullName: string;
    email: string;
    department: string;
    role: UserRole;
    active: boolean;
    isDemo: boolean;
    reportCount: number;
    createdAt: string;
  }>;
  claims: ClaimDTO[];
}

export type AppView =
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'search'
  | 'my-reports'
  | 'messages'
  | 'admin';

export const CAMPUS_ILLUSTRATION =
  '/src/assets/images/campus_login_illustration_1798608534557.jpg';
