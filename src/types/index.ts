export type FootballPosition = "Torwart" | "Abwehr" | "Mittelfeld" | "Sturm" | "Flexibel";
export type PreferredFoot = "links" | "rechts" | "beidfuessig";

export type Profile = {
  id: string;
  name: string;
  is_admin: boolean;
  created_at: string;
  avatar_url: string | null;
  position: FootballPosition | null;
  jersey_number: number | null;
  preferred_foot: PreferredFoot | null;
  birth_date: string | null;
  bio: string | null;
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
