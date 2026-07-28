import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type SessionRow = {
  id: number;
  selected_ids: string[];
  mode: "select" | "slot" | "vote" | "result";
  top3_ids: string[];
  votes: Record<string, string>;
  present: string[];
  winner_id: string | null;
  status: string;
  updated_at: string;
};

export async function getSession(): Promise<SessionRow | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) {
    console.error("getSession error", error);
    return null;
  }
  return data as SessionRow;
}

export async function updateSession(updates: Partial<SessionRow>) {
  const { error } = await supabase
    .from("sessions")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) console.error("updateSession error", error);
}
