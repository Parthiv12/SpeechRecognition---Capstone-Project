// Fully implemented by me, Parthiv
type DraftAudio = {
  uri: string;
  name: string;
  type: string;
};

type DraftImage = {
  uri: string;
  name: string;
  type: string;
};

export type UploadCustomDraft = {
  passageTitle: string;
  passageText: string;
  audioFile: DraftAudio | null;
  hasOcrImported: boolean;
  lastOcrImage: DraftImage | null;
};

const cache: Record<string, UploadCustomDraft> = {};

export function loadUploadCustomDraft(key: string): UploadCustomDraft | null {
  const draft = cache[key];
  if (!draft) return null;

  return {
    passageTitle: draft.passageTitle,
    passageText: draft.passageText,
    audioFile: draft.audioFile ? { ...draft.audioFile } : null,
    hasOcrImported: draft.hasOcrImported,
    lastOcrImage: draft.lastOcrImage ? { ...draft.lastOcrImage } : null,
  };
}

export function saveUploadCustomDraft(key: string, draft: UploadCustomDraft) {
  cache[key] = {
    passageTitle: draft.passageTitle,
    passageText: draft.passageText,
    audioFile: draft.audioFile ? { ...draft.audioFile } : null,
    hasOcrImported: draft.hasOcrImported,
    lastOcrImage: draft.lastOcrImage ? { ...draft.lastOcrImage } : null,
  };
}

export function clearUploadCustomDraft(key: string) {
  delete cache[key];
}
