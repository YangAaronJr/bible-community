export interface CircleInfo {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  max_members: number;
  avatar_url?: string | null;
  shared_plan_id?: string | null;
  shared_plan_start_date?: string | null;
}

export interface CircleMemberProfile {
  user_id: string;
  role: "member" | "leader";
  display_name: string;
  avatar_url?: string | null;
}
