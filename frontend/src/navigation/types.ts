//navigation/types.ts

export type WordStatus = "correct" | "mispronounced" | "skipped" | "timing" | "added";

export type PassageAttempt = {
  id: string;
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
};

export type PracticeSession = {
  id: string;
  dateLabel: string;        // e.g. "February 10, 2026"
  durationMin: number;      // e.g. 25
  passagesCount: number;    // e.g. 2
  avgScorePercent: number;  // e.g. 90
  languageTags: string[];   // e.g. ["EN","AR"]
  passages: PassageAttempt[];
};

export type UIState = {
  expandedById: Record<string, boolean>;
  showTextById: Record<string, boolean>;
};

export type AuthStackParams = {
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
  Dashboard: undefined;
  NewSessionSetup: undefined;
  ProfileSettings: undefined;
  
  RecordingScreen: {
    title: string,
    text: string,
    reference_audio_uri: string,
    durationMin: number,
    dateLabel: string,
    passageCount: number,
    avgScorePercent: number
  }
    
  Library: {
    sessionId: number;   //sarah- added to pass in session id to library after creating session
    sessionDateLabel?: string;   
    sessionName?: string;
    languageCode: string;       
  } 
  
  UploadCustom: {
    sessionId: number;
    languageCode: string;
  };

  PassageDetail: {
    passageId: string;
    title: string;
    languageCode: string;
    difficulty: "easy" | "medium" | "hard";
    excerpt: string;
    fullText: string;
  };

  // tap a session -> details
  SessionDetails: { 
    session: PracticeSession;
    uiState?: UIState;
  };

  ProgressAnalytics: {
    overallAvgScore: number;
    totalPassages: number;
  }
};