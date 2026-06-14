// types/domain.ts

export type Stage =
  | 'WISHLIST'
  | 'APPLIED'
  | 'INTERVIEWING'
  | 'OFFER'
  | 'REJECTED';

export const STAGE_ORDER: Stage[] = [
  'WISHLIST',
  'APPLIED',
  'INTERVIEWING',
  'OFFER',
  'REJECTED',
];

export const STAGE_LABELS: Record<Stage, string> = {
  WISHLIST:     'Wishlist',
  APPLIED:      'Applied',
  INTERVIEWING: 'Interviewing',
  OFFER:        'Offer',
  REJECTED:     'Rejected',
};

export interface Job {
  id:          string;
  title:       string;
  company:     string;
  location:    string;
  salary:      string;
  sourceUrl:   string;
  notes:       string;
  description: string;
  stage:       Stage;
  addedAt:     string; // ISO 8601
  updatedAt:   string;
}

export interface Kit {
  id:                 string;
  jobId:              string;
  coverLetter:        string;
  resumeBullets:      string[];
  interviewQuestions: string[];
  companyBrief:       string;
  generatedAt:        string;
}

export interface UserProfile {
  content:   string;
  updatedAt: string;
}
