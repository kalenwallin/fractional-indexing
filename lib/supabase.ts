import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

const supabaseUrl = "https://mqjjrpbosvpbsiyeafvo.supabase.co";
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1xampycGJvc3ZwYnNpeWVhZnZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU2NTA1MDAsImV4cCI6MjA4MTIyNjUwMH0.fafdKyAPErnxNjwaEgvFehf1_GOaJE-YWlx_qAR55T8";

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
