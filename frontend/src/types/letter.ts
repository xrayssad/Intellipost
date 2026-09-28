export interface Letter {
  id: number;
  reference_number: string;
  original_filename: string;
  file_path: string;
  extracted_text?: string;
  sender_name?: string;
  subject?: string;
  urgency: string;
  status: string;
  suggested_department_id?: number;
  confirmed_department_id?: number;
  assigned_officer_id?: number;
  ai_confidence_score?: number;
  requires_human_check: boolean;
  created_at: string;
  routed_at?: string;
  closed_at?: string;
  suggested_department?: string;
  confirmed_department?: string;

  /* Aliases za nyuma-compatible (frontend inazitumia) */
  sender?: string;
  confidence_score?: string;
  suggested_recipient?: string;
  final_department?: string;
  final_recipient?: string;
}

export type LetterStatus =
  | "uploaded"
  | "ocr_processing"
  | "pending_review"
  | "routed"
  | "in_review"
  | "actioned"
  | "closed";

export type Urgency = "low" | "normal" | "high" | "critical";
