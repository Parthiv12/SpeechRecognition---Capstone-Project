// navigation/types.ts
// Defines shared TypeScript types used for navigation and UI state in the frontend.
// Includes session, passage attempt, and screen parameter types for React Navigation.
// Everyone contributed types to this file.
export type WordStatus =
  | "correct"
  | "mispronounced"
  | "skipped"
  | "timing"
  | "added";

export type PassageAttempt = {
  id: number; //Changed from string to number - Ariq
  title: string;
  languageTag: string; // e.g. "EN" for English 

  scorePercent: number;
  accuracyPercent: number;
  wordsMatched: number;
  wordsTotal: number;

  mispronounced: number;
  skipped: number;
  added: number;
  timing: number;

  tokens?: { word: string; status: WordStatus }[];
  userAudioUrl?: string;
  referenceAudioUrl?: string;
};

export type PracticeSession = {
  id: number; //Changed from string to number - Ariq

  name?: string;

  dateLabel: string;        // e.g. "February 10, 2026"
  durationMin: number;      // e.g. 25
  passagesCount: number;    // e.g. 2
  avgScorePercent: number;  // e.g. 90
  languageTags: string[];   // e.g. ["EN","AR"]
  passages: PassageAttempt[];
};

export type UIState = {
  expandedById: Record<number, boolean>;
  showTextById: Record<number, boolean>;
};

export type AuthStackParams = {
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
  Dashboard: undefined;
  NewSessionSetup: undefined;
  ProfileSettings: undefined;

  RecordingScreen: {
    sessionId: number;
    title: string;
    text: string;
    reference_audio_uri: string;

    passages?: PassageAttempt[];

    passageAttemptList?: PassageAttempt[];

    durationMs: number;
    dateLabel: string;
    passageCount: number;
    avgScorePercent: number;
    score: number[];
    languageCode: string;
    reference_passage_id: number;
    passageAccuracy?: number; // Accuracy for this specific passage (if attempts exist)
  };

  Library: {
    sessionId: number;   // Sarah
    sessionDateLabel?: string; //Sarah
    passages: PassageAttempt[]; // Added by Ariq
    durationMs: number; // Added by Ariq
    score: number[]; // Added by Ariq
    avgScorePercent: number; // Added by Ariq
    passageCount: number;   // Added by Ariq
    sessionName?: string;  //Sarah
    languageCode: string; //Sarah
  };
  
  UploadCustom: {
    sessionId: number;
    languageCode: string;
  };

  PassageDetail: {
    passageId: string;
    title: string;
    languageCode: string;
    difficulty: "easy" | "challenging";
    excerpt: string;
    fullText: string;
  };

  // tap a session -> details
  SessionDetails: {
    session?: PracticeSession;
    sessionId?: number;
    uiState?: UIState;
  };

  ProgressAnalytics: {
    sessions: PracticeSession[];
  };
};