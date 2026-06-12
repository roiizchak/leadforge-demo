import type { LeadRow } from "./types";

// Columns: required first_name, email, {{Personalization}} + useful extras.
const COLUMNS: { header: string; key: keyof LeadRow }[] = [
  { header: "first_name", key: "first_name" },
  { header: "email", key: "email" },
  { header: "{{Personalization}}", key: "personalization" },
  { header: "last_name", key: "last_name" },
  { header: "company", key: "company" },
  { header: "title", key: "title" },
  { header: "phone", key: "phone" },
  { header: "email_status", key: "email_status" },
  { header: "source", key: "source" },
  { header: "linkedin", key: "linkedin" },
];

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function leadsToCsv(leads: LeadRow[]): string {
  const head = COLUMNS.map((c) => c.header).join(",");
  const rows = leads.map((lead) =>
    COLUMNS.map((c) => escapeCell(lead[c.key])).join(","),
  );
  // BOM so Excel reads UTF-8 correctly.
  return "﻿" + [head, ...rows].join("\r\n");
}
