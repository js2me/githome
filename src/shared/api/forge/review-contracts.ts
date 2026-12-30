/** Normalized data consumed by the shared code-review UI. */
export interface ReviewFileChange {
  a_mode?: string;
  b_mode?: string;
  old_path: string;
  new_path: string;
  diff: string;
  new_file: boolean;
  renamed_file: boolean;
  deleted_file: boolean;
  too_large?: boolean;
  collapsed?: boolean;
  generated_file?: boolean;
  added_lines?: number;
  removed_lines?: number;
  file_hash?: string;
  localGroup?: 'staged' | 'unstaged';
  localPreview?: 'loading' | 'conflict' | 'binary' | 'tooLarge' | 'unavailable';
}

export interface ReviewNoteLinePoint {
  type?: string | null;
  old_line?: number | null;
  new_line?: number | null;
  line_code?: string | null;
}

export interface ReviewImagePoint {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReviewNotePosition {
  position_type?: string | null;
  base_sha?: string | null;
  start_sha?: string | null;
  head_sha?: string | null;
  old_path?: string | null;
  new_path?: string | null;
  old_line?: number | null;
  new_line?: number | null;
  x?: number | null;
  y?: number | null;
  width?: number | null;
  height?: number | null;
  line_range?: {
    start?: ReviewNoteLinePoint | null;
    end?: ReviewNoteLinePoint | null;
  } | null;
}

export interface ReviewSuggestion {
  id: number;
  from_line: number;
  to_line: number;
  appliable: boolean;
  applied: boolean;
  from_content: string;
  to_content: string;
}

export interface ReviewNote {
  id: number;
  type?: string | null;
  body: string;
  author?: {
    id?: number;
    name?: string;
    username?: string;
    avatar_url?: string | null;
  };
  created_at: string;
  updated_at: string;
  system?: boolean;
  internal?: boolean;
  confidential?: boolean;
  resolvable?: boolean;
  can_toggle_resolution?: boolean;
  resolved?: boolean;
  can_update?: boolean;
  position?: ReviewNotePosition | null;
  suggestions?: ReviewSuggestion[] | null;
}

export interface ReviewDiscussion {
  id: string;
  individual_note: boolean;
  notes: ReviewNote[];
}

export interface DiffCommentLinePoint {
  oldLine: number | null;
  newLine: number | null;
  type: 'old' | 'new';
}

export interface CreateDiffCommentInput {
  body: string;
  oldPath: string;
  newPath: string;
  oldLine: number | null;
  newLine: number | null;
  image?: ReviewImagePoint;
  lineRange?: {
    start: DiffCommentLinePoint;
    end: DiffCommentLinePoint;
  };
}
