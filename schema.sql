BEGIN;

CREATE TABLE public.users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email text NOT NULL UNIQUE,
    pass text NOT NULL,
    first_name text,
    last_name text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    is_verified boolean NOT NULL DEFAULT false
);

CREATE TABLE public.sessions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL,
    score integer,
    start_time timestamp with time zone NOT NULL,
    end_time timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    language_code text NOT NULL,
    name text NOT NULL,
    duration_ms bigint NOT NULL DEFAULT 0,
    CONSTRAINT fk_sessions_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE
);

CREATE TABLE public.reference_passages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    passage_text text NOT NULL,
    language text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    owner_user_id bigint,
    source text NOT NULL DEFAULT 'system',
    title text NOT NULL,
    deleted_at timestamp with time zone,
    difficulty text,
    CONSTRAINT chk_reference_passages_source
        CHECK (source IN ('system', 'user')),
    CONSTRAINT chk_reference_passages_owner_matches_source
        CHECK (
            ((source = 'system') AND owner_user_id IS NULL)
            OR
            ((source = 'user') AND owner_user_id IS NOT NULL)
        ),
    CONSTRAINT reference_passages_difficulty_check
        CHECK (difficulty IS NULL OR difficulty IN ('easy', 'challenging')),
    CONSTRAINT fk_reference_passages_owner
        FOREIGN KEY (owner_user_id)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_reference_passages_deleted_at
    ON public.reference_passages (deleted_at);

CREATE TABLE public.reference_audio (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reference_passage_id bigint NOT NULL,
    audio_url text NOT NULL,
    CONSTRAINT fk_audio_passage
        FOREIGN KEY (reference_passage_id)
        REFERENCES public.reference_passages(id)
        ON DELETE CASCADE
);

CREATE TABLE public.reference_azure (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reference_passage_id bigint UNIQUE,
    reference_audio_id bigint,
    azure_result_jsonb jsonb NOT NULL,
    CONSTRAINT reference_azure_reference_passage_id_fkey
        FOREIGN KEY (reference_passage_id)
        REFERENCES public.reference_passages(id)
        ON DELETE CASCADE
);

CREATE TABLE public.attempts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    score integer,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    reference_passage_id bigint,
    attempt_number integer NOT NULL,
    session_id bigint NOT NULL,
    user_audio_url text,
    CONSTRAINT fk_attempts_reference
        FOREIGN KEY (reference_passage_id)
        REFERENCES public.reference_passages(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attempts_session
        FOREIGN KEY (session_id)
        REFERENCES public.sessions(id)
        ON DELETE CASCADE
);

CREATE TABLE public.evaluation_jobs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    attempt_id bigint,
    final_score_json jsonb,
    status text DEFAULT 'queued',
    progress integer DEFAULT 0,
    message text,
    CONSTRAINT fk_jobs_attempt
        FOREIGN KEY (attempt_id)
        REFERENCES public.attempts(id)
        ON DELETE CASCADE
);

CREATE TABLE public.final_scoring_azure (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    attempt_id integer NOT NULL UNIQUE,
    reference_passage_id integer NOT NULL,
    reference_azure_id integer,
    overall_accuracy numeric(5,2) NOT NULL DEFAULT 0.00,
    total_words integer NOT NULL DEFAULT 0,
    correct_words integer NOT NULL DEFAULT 0,
    mispronounced_words integer NOT NULL DEFAULT 0,
    timing_words integer NOT NULL DEFAULT 0,
    skipped_words integer NOT NULL DEFAULT 0,
    added_words integer NOT NULL DEFAULT 0,
    created_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_final_scoring_azure_attempt
        FOREIGN KEY (attempt_id)
        REFERENCES public.attempts(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_final_scoring_azure_reference_passage
        FOREIGN KEY (reference_passage_id)
        REFERENCES public.reference_passages(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_final_scoring_azure_reference_azure
        FOREIGN KEY (reference_azure_id)
        REFERENCES public.reference_azure(id)
        ON DELETE SET NULL
);

CREATE TABLE public.final_scoring_words_2 (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    final_scoring_azure_id integer NOT NULL UNIQUE,
    word_status jsonb NOT NULL DEFAULT '[]'::jsonb,
    spoken_phonemes jsonb,
    created_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_final_scoring_words_2_parent
        FOREIGN KEY (final_scoring_azure_id)
        REFERENCES public.final_scoring_azure(id)
        ON DELETE CASCADE
);

CREATE TABLE public.upload_jobs (
    id text PRIMARY KEY,
    user_id bigint NOT NULL,
    session_id bigint NOT NULL,
    status text NOT NULL,
    stage text NOT NULL,
    progress_percent integer NOT NULL DEFAULT 0,
    message text,
    error_message text,
    reference_passage_id bigint,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_upload_jobs_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_upload_jobs_session
        FOREIGN KEY (session_id)
        REFERENCES public.sessions(id)
        ON DELETE CASCADE
);

COMMIT;

