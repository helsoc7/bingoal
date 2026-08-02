export type Profile = {
  id: string;
  name: string;
  is_admin: boolean;
  created_at: string;
};

export type ChallengePoolItem = {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
};

export type EntryStatus = "open" | "pending" | "approved" | "rejected";

export type BingoEntry = {
  id: string;
  user_id: string;
  position: number;
  pool_item_id: string | null;
  title: string;
  description: string | null;
  is_custom: boolean;
  status: EntryStatus;
  submitted_at: string | null;
  decided_at: string | null;
  decided_by: string | null;
};

export type PendingReviewRow = BingoEntry & {
  profiles: Pick<Profile, "id" | "name">;
};

export type MemberRow = Profile & {
  filledCount: number;
};
