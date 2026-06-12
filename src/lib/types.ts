import type { Database } from "./supabase/types";

export type JobRow = Database["public"]["Tables"]["jobs"]["Row"];
export type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
export type ConfigRow = Database["public"]["Tables"]["configs"]["Row"];
export type JobStatus = Database["public"]["Enums"]["job_status"];
export type LeadSource = Database["public"]["Enums"]["lead_source"];
export type EmailStatus = Database["public"]["Enums"]["email_status"];
export type AiProvider = Database["public"]["Enums"]["ai_provider"];

/** Search parameters captured by the /scrape form and stored on the job. */
export interface JobParams {
  niche: string;
  location: string;
  count: number;
  jobTitles?: string;
  industry?: string;
  minLeads: number; // fallback threshold
  demo?: boolean; // demo mode: synthetic leads, no scraping credits
}

export interface SourceCounts {
  apify: number;
  gmaps: number;
}

export interface JobProgress {
  total: number;
  scraped: number;
  enriched: number;
  personalized: number;
}
