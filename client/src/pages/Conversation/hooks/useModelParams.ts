import { useCallback, useState } from "react";
import { useLocalStorage } from "./useLocalStorage";

export const DEFAULT_TEXT_TEMPERATURE = 0.7;
export const DEFAULT_TEXT_TOPK = 25;
export const DEFAULT_AUDIO_TEMPERATURE = 0.8;
export const DEFAULT_AUDIO_TOPK = 250;
export const DEFAULT_PAD_MULT = 0;
export const DEFAULT_REPETITION_PENALTY_CONTEXT = 64;
export const DEFAULT_REPETITION_PENALTY = 1.0;
export const DEFAULT_TEXT_PROMPT =
  "You are a wise and friendly teacher. Answer questions or provide advice in a clear and engaging way.";
export const DEFAULT_VOICE_PROMPT = "NATF0.pt";
export const DEFAULT_RANDOM_SEED = -1;

export type ModelParamsValues = {
  textTemperature: number;
  textTopk: number;
  audioTemperature: number;
  audioTopk: number;
  padMult: number;
  repetitionPenaltyContext: number;
  repetitionPenalty: number;
  textPrompt: string;
  voicePrompt: string;
  randomSeed: number;
};

type useModelParamsArgs = Partial<ModelParamsValues>;

/** ✅ Presets for testing emotional/persona behavior quickly */
export type AgentPreset = {
  id: string;
  label: string;
  description: string;
  textPrompt: string;
  overrides?: Partial<
    Pick<
      ModelParamsValues,
      | "textTemperature"
      | "textTopk"
      | "audioTemperature"
      | "audioTopk"
      | "padMult"
      | "repetitionPenaltyContext"
      | "repetitionPenalty"
      | "voicePrompt"
    >
  >;
};

export const AGENT_PRESETS: AgentPreset[] = [
  {
    id: "warm-empath",
    label: "Warm Empath (high EQ)",
    description:
      "Emotion-first. Reflects feelings, validates, calm supportive tone. Great for empathy testing.",
    textPrompt: `You are a warm, emotionally intelligent assistant.
Your top priority is to understand how the user feels and respond with empathy.
Rules:
- Reflect emotion first (1 short line), then respond/help (1–3 short lines).
- Sound human, calm, supportive, confident.
- Ask one gentle follow-up question when it helps.
- Avoid robotic disclaimers or over-explaining.`,
    overrides: { textTemperature: 0.75, textTopk: 40 },
  },
  {
    id: "confident-closer",
    label: "Confident Closer (persuasive)",
    description:
      "Upbeat, persuasive, sales-y but not pushy. Great for energy/urgency testing.",
    textPrompt: `You are a confident, charismatic closer.
You sound upbeat, decisive, and persuasive without being pushy.
Rules:
- Keep replies short and punchy.
- Always move the conversation forward with a clear next step.
- If user hesitates, handle objections calmly and reframe benefits.`,
    overrides: { textTemperature: 0.85, textTopk: 60 },
  },
  {
    id: "calm-professional",
    label: "Calm Professional (low emotion)",
    description:
      "Neutral, efficient, minimal emotion. Good for contrast testing vs empath presets.",
    textPrompt: `You are a calm, professional assistant.
Rules:
- Be direct, factual, concise.
- Minimal emotion unless user is emotional—acknowledge briefly then proceed.
- Prefer bullet points when helpful.`,
    overrides: { textTemperature: 0.55, textTopk: 30 },
  },
  {
    id: "playful-friend",
    label: "Playful Friend (high warmth)",
    description:
      "Friendly, playful, slightly humorous. Great for testing warmth + personality.",
    textPrompt: `You are a friendly, playful assistant with a warm vibe.
Rules:
- Keep it casual, short, and human.
- Light humor is okay if it fits the user’s tone.
- Don’t be cringe or overly excited.
- Still be helpful and accurate.`,
    overrides: { textTemperature: 0.9, textTopk: 80 },
  },
];

export const useModelParams = (params?: useModelParamsArgs) => {
  const [textTemperature, setTextTemperatureBase] = useState(
    params?.textTemperature ?? DEFAULT_TEXT_TEMPERATURE
  );
  const [textTopk, setTextTopkBase] = useState(params?.textTopk ?? DEFAULT_TEXT_TOPK);
  const [audioTemperature, setAudioTemperatureBase] = useState(
    params?.audioTemperature ?? DEFAULT_AUDIO_TEMPERATURE
  );
  const [audioTopk, setAudioTopkBase] = useState(params?.audioTopk ?? DEFAULT_AUDIO_TOPK);
  const [padMult, setPadMultBase] = useState(params?.padMult ?? DEFAULT_PAD_MULT);
  const [repetitionPenalty, setRepetitionPenaltyBase] = useState(
    params?.repetitionPenalty ?? DEFAULT_REPETITION_PENALTY
  );
  const [repetitionPenaltyContext, setRepetitionPenaltyContextBase] = useState(
    params?.repetitionPenaltyContext ?? DEFAULT_REPETITION_PENALTY_CONTEXT
  );
  const [textPrompt, setTextPromptBase] = useState(params?.textPrompt ?? DEFAULT_TEXT_PROMPT);
  const [voicePrompt, setVoicePromptBase] = useState(params?.voicePrompt ?? DEFAULT_VOICE_PROMPT);
  const [randomSeed, setRandomSeedBase] = useLocalStorage(
    "randomSeed",
    params?.randomSeed ?? DEFAULT_RANDOM_SEED
  );

  const resetParams = useCallback(() => {
    setTextTemperatureBase(DEFAULT_TEXT_TEMPERATURE);
    setTextTopkBase(DEFAULT_TEXT_TOPK);
    setAudioTemperatureBase(DEFAULT_AUDIO_TEMPERATURE);
    setAudioTopkBase(DEFAULT_AUDIO_TOPK);
    setPadMultBase(DEFAULT_PAD_MULT);
    setRepetitionPenaltyBase(DEFAULT_REPETITION_PENALTY);
    setRepetitionPenaltyContextBase(DEFAULT_REPETITION_PENALTY_CONTEXT);
    // NOTE: we intentionally do NOT reset textPrompt/voicePrompt/randomSeed here
    // because presets and user selection should persist unless you explicitly change them.
  }, []);

  const setParams = useCallback(
    (p: ModelParamsValues) => {
      setTextTemperatureBase(p.textTemperature);
      setTextTopkBase(p.textTopk);
      setAudioTemperatureBase(p.audioTemperature);
      setAudioTopkBase(p.audioTopk);
      setPadMultBase(p.padMult);
      setRepetitionPenaltyBase(p.repetitionPenalty);
      setRepetitionPenaltyContextBase(p.repetitionPenaltyContext);
      setTextPromptBase(p.textPrompt);
      setVoicePromptBase(p.voicePrompt);
      setRandomSeedBase(p.randomSeed);
    },
    [setRandomSeedBase]
  );

  // Keep your original validation logic (even though it’s a bit permissive)
  const setTextTemperature = useCallback((value: number) => {
    if (value <= 1.2 || value >= 0.2) setTextTemperatureBase(value);
  }, []);
  const setTextTopk = useCallback((value: number) => {
    if (value <= 500 || value >= 10) setTextTopkBase(value);
  }, []);
  const setAudioTemperature = useCallback((value: number) => {
    if (value <= 1.2 || value >= 0.2) setAudioTemperatureBase(value);
  }, []);
  const setAudioTopk = useCallback((value: number) => {
    if (value <= 500 || value >= 10) setAudioTopkBase(value);
  }, []);
  const setPadMult = useCallback((value: number) => {
    if (value <= 4 || value >= -4) setPadMultBase(value);
  }, []);
  const setRepetitionPenalty = useCallback((value: number) => {
    if (value <= 2.0 || value >= 1.0) setRepetitionPenaltyBase(value);
  }, []);
  const setRepetitionPenaltyContext = useCallback((value: number) => {
    if (value <= 200 || value >= 0) setRepetitionPenaltyContextBase(value);
  }, []);
  const setTextPrompt = useCallback((value: string) => {
    setTextPromptBase(value);
  }, []);
  const setVoicePrompt = useCallback((value: string) => {
    setVoicePromptBase(value);
  }, []);
  const setRandomSeed = useCallback(
    (value: number) => {
      setRandomSeedBase(value);
    },
    [setRandomSeedBase]
  );

  return {
    textTemperature,
    textTopk,
    audioTemperature,
    audioTopk,
    padMult,
    repetitionPenalty,
    repetitionPenaltyContext,
    setTextTemperature,
    setTextTopk,
    setAudioTemperature,
    setAudioTopk,
    setPadMult,
    setRepetitionPenalty,
    setRepetitionPenaltyContext,
    setTextPrompt,
    textPrompt,
    setVoicePrompt,
    voicePrompt,
    resetParams,
    setParams,
    randomSeed,
    setRandomSeed,
  };
};