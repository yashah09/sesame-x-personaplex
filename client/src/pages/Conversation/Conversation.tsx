import {
  FC,
  MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSocket } from "./hooks/useSocket";
import { SocketContext } from "./SocketContext";
import { ServerAudio } from "./components/ServerAudio/ServerAudio";
import { UserAudio } from "./components/UserAudio/UserAudio";
import { Button } from "../../components/Button/Button";
import { ServerAudioStats } from "./components/ServerAudio/ServerAudioStats";
import { AudioStats } from "./hooks/useServerAudio";
import { TextDisplay } from "./components/TextDisplay/TextDisplay";
import { MediaContext } from "./MediaContext";
import { ServerInfo } from "./components/ServerInfo/ServerInfo";
import {
  AGENT_PRESETS,
  AgentPreset,
  ModelParamsValues,
  useModelParams,
} from "./hooks/useModelParams";
import fixWebmDuration from "webm-duration-fix";
import { getMimeType, getExtension } from "./getMimeType";
import { type ThemeType } from "./hooks/useSystemTheme";

type ConversationProps = {
  workerAddr: string;
  workerAuthId?: string;
  sessionAuthId?: string;
  sessionId?: number;
  email?: string;
  theme: ThemeType;
  audioContext: MutableRefObject<AudioContext | null>;
  worklet: MutableRefObject<AudioWorkletNode | null>;
  onConversationEnd?: () => void;
  isBypass?: boolean;
  startConnection: () => Promise<void>;
} & Partial<ModelParamsValues>;

const buildURL = ({
  workerAddr,
  params,
  workerAuthId,
  email,
  textSeed,
  audioSeed,
}: {
  workerAddr: string;
  params: ModelParamsValues;
  workerAuthId?: string;
  email?: string;
  textSeed: number;
  audioSeed: number;
}) => {
  // NOTE: do NOT use hooks inside here. keep it pure.
  const newWorkerAddr =
    workerAddr === "same" || workerAddr === ""
      ? `${window.location.hostname}:${window.location.port}`
      : workerAddr;

  if (workerAddr === "same" || workerAddr === "") {
    console.log("Overriding workerAddr to", newWorkerAddr);
  }

  const wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";
  const url = new URL(`${wsProtocol}://${newWorkerAddr}/api/chat`);

  if (workerAuthId) url.searchParams.append("worker_auth_id", workerAuthId);
  if (email) url.searchParams.append("email", email);

  // Model params
  url.searchParams.append("text_temperature", params.textTemperature.toString());
  url.searchParams.append("text_topk", params.textTopk.toString());
  url.searchParams.append("audio_temperature", params.audioTemperature.toString());
  url.searchParams.append("audio_topk", params.audioTopk.toString());
  url.searchParams.append("pad_mult", params.padMult.toString());
  url.searchParams.append(
    "repetition_penalty_context",
    params.repetitionPenaltyContext.toString()
  );
  url.searchParams.append("repetition_penalty", params.repetitionPenalty.toString());

  // Seeds
  url.searchParams.append("text_seed", textSeed.toString());
  url.searchParams.append("audio_seed", audioSeed.toString());

  // Prompts
  url.searchParams.append("text_prompt", params.textPrompt.toString());
  url.searchParams.append("voice_prompt", params.voicePrompt.toString());

  console.log(url.toString());
  return url.toString();
};

export const Conversation: FC<ConversationProps> = ({
  workerAddr,
  workerAuthId,
  audioContext,
  worklet,
  sessionAuthId,
  sessionId,
  onConversationEnd,
  startConnection,
  isBypass = false,
  email,
  theme,
  ...params
}) => {
  const getAudioStats = useRef<() => AudioStats>(() => ({
    playedAudioDuration: 0,
    missedAudioDuration: 0,
    totalAudioMessages: 0,
    delay: 0,
    minPlaybackDelay: 0,
    maxPlaybackDelay: 0,
  }));

  const isRecording = useRef<boolean>(false);
  const audioChunks = useRef<Blob[]>([]);

  const audioStreamDestination = useRef<MediaStreamAudioDestinationNode>(
    audioContext.current!.createMediaStreamDestination()
  );
  const stereoMerger = useRef<ChannelMergerNode>(
    audioContext.current!.createChannelMerger(2)
  );
  const audioRecorder = useRef<MediaRecorder>(
    new MediaRecorder(audioStreamDestination.current.stream, {
      mimeType: getMimeType("audio"),
      audioBitsPerSecond: 128000,
    })
  );

  const [audioURL, setAudioURL] = useState<string>("");
  const [isOver, setIsOver] = useState(false);

  // ✅ model params state (now includes textPrompt/voicePrompt setters)
  const modelParams = useModelParams(params);

  const micDuration = useRef<number>(0);
  const actualAudioPlayed = useRef<number>(0);
  const textContainerRef = useRef<HTMLDivElement>(null);

  // Seeds are stable per page load (you can change later if you want “New Conversation” to change them)
  const textSeed = useMemo(() => Math.round(1000000 * Math.random()), []);
  const audioSeed = useMemo(() => Math.round(1000000 * Math.random()), []);

  // ✅ Preset selection state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(AGENT_PRESETS[0]?.id ?? "");
  const selectedPreset = useMemo<AgentPreset | undefined>(
    () => AGENT_PRESETS.find((p) => p.id === selectedPresetId),
    [selectedPresetId]
  );

  // Apply preset => update model params (textPrompt + optional overrides)
  const applyPreset = useCallback(
    (preset: AgentPreset) => {
      modelParams.setTextPrompt(preset.textPrompt);

      if (preset.overrides?.textTemperature !== undefined)
        modelParams.setTextTemperature(preset.overrides.textTemperature);
      if (preset.overrides?.textTopk !== undefined)
        modelParams.setTextTopk(preset.overrides.textTopk);
      if (preset.overrides?.audioTemperature !== undefined)
        modelParams.setAudioTemperature(preset.overrides.audioTemperature);
      if (preset.overrides?.audioTopk !== undefined)
        modelParams.setAudioTopk(preset.overrides.audioTopk);
      if (preset.overrides?.padMult !== undefined)
        modelParams.setPadMult(preset.overrides.padMult);
      if (preset.overrides?.repetitionPenaltyContext !== undefined)
        modelParams.setRepetitionPenaltyContext(preset.overrides.repetitionPenaltyContext);
      if (preset.overrides?.repetitionPenalty !== undefined)
        modelParams.setRepetitionPenalty(preset.overrides.repetitionPenalty);
      if (preset.overrides?.voicePrompt !== undefined)
        modelParams.setVoicePrompt(preset.overrides.voicePrompt);
    },
    [modelParams]
  );

  // Set initial preset on first render
  useEffect(() => {
    if (selectedPreset) applyPreset(selectedPreset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build WS URL from current params
  const WSURL = useMemo(() => {
    return buildURL({
      workerAddr,
      params: modelParams as ModelParamsValues,
      workerAuthId,
      email,
      textSeed,
      audioSeed,
    });
  }, [
    workerAddr,
    workerAuthId,
    email,
    textSeed,
    audioSeed,
    modelParams.textTemperature,
    modelParams.textTopk,
    modelParams.audioTemperature,
    modelParams.audioTopk,
    modelParams.padMult,
    modelParams.repetitionPenaltyContext,
    modelParams.repetitionPenalty,
    modelParams.textPrompt,
    modelParams.voicePrompt,
  ]);

  const stopRecording = useCallback(() => {
    console.log("Stopping recording");
    if (!isRecording.current) return;

    try {
      worklet.current?.disconnect(stereoMerger.current);
    } catch {}
    try {
      stereoMerger.current.disconnect(audioStreamDestination.current);
    } catch {}

    audioRecorder.current.stop();
    isRecording.current = false;
  }, [worklet, stereoMerger, audioStreamDestination, audioRecorder]);

  const onDisconnect = useCallback(() => {
    setIsOver(true);
    console.log("on disconnect!");
    stopRecording();
  }, [stopRecording]);

  const { socketStatus, sendMessage, socket, start, stop } = useSocket({
    uri: WSURL,
    onDisconnect,
  });

  useEffect(() => {
    audioRecorder.current.ondataavailable = (e) => {
      audioChunks.current.push(e.data);
    };

    audioRecorder.current.onstop = async () => {
      let blob: Blob;
      const mimeType = getMimeType("audio");

      if (mimeType.includes("webm")) {
        blob = await fixWebmDuration(new Blob(audioChunks.current, { type: mimeType }));
      } else {
        blob = new Blob(audioChunks.current, { type: mimeType });
      }

      setAudioURL(URL.createObjectURL(blob));
      audioChunks.current = [];
      console.log("Audio Recording and encoding finished");
    };
  }, []);

  useEffect(() => {
    start();
    return () => {
      stop();
    };
  }, [start, stop, workerAuthId]);

  const startRecording = useCallback(() => {
    if (isRecording.current) return;

    console.log(Date.now() % 1000, "Starting recording");

    // Build stereo routing for recording: left = server (worklet), right = user mic (connected in useUserAudio)
    try {
      stereoMerger.current.disconnect();
    } catch {}
    try {
      worklet.current?.disconnect(audioStreamDestination.current);
    } catch {}

    // Route server audio (mono) to left channel of merger
    worklet.current?.connect(stereoMerger.current, 0, 0);

    // Connect merger to the MediaStream destination
    stereoMerger.current.connect(audioStreamDestination.current);

    setAudioURL("");
    audioRecorder.current.start();
    isRecording.current = true;
  }, [worklet, audioStreamDestination, audioRecorder, stereoMerger]);

  const onPressConnect = useCallback(async () => {
    if (isOver) {
      window.location.reload();
      return;
    }

    audioContext.current?.resume();

    if (socketStatus !== "connected") {
      start();
    } else {
      stop();
    }
  }, [socketStatus, isOver, start, stop, audioContext]);

  const socketColor = useMemo(() => {
    if (socketStatus === "connected") return "bg-[#76b900]";
    if (socketStatus === "connecting") return "bg-orange-300";
    return "bg-red-400";
  }, [socketStatus]);

  const socketButtonMsg = useMemo(() => {
    if (isOver) return "New Conversation";
    if (socketStatus === "connected") return "Disconnect";
    return "Connecting...";
  }, [isOver, socketStatus]);

  // ✅ change preset (does NOT auto-reconnect; user should click Connect/Disconnect to restart)
  const onChangePreset = useCallback(
    (nextId: string) => {
      setSelectedPresetId(nextId);
      const preset = AGENT_PRESETS.find((p) => p.id === nextId);
      if (preset) applyPreset(preset);
    },
    [applyPreset]
  );

  // ✅ one-click "Use this agent" button:
  // if connected, reconnect to apply new query params; if not connected, start.
  const onUseThisAgent = useCallback(() => {
    if (socketStatus === "connected") {
      stop();
      // small delay so the socket fully closes before reconnect
      setTimeout(() => start(), 100);
    } else {
      start();
    }
  }, [socketStatus, start, stop]);

  return (
    <SocketContext.Provider value={{ socketStatus, sendMessage, socket }}>
      <div>
        <div className="main-grid h-screen max-h-screen w-screen p-4 max-w-96 md:max-w-screen-lg m-auto">
          {/* ✅ Preset UI block */}
          <div className="mb-4 p-3 rounded-lg border border-white/10">
            <div className="flex flex-col gap-2">
              <div className="text-sm font-semibold">Agent Preset</div>

              <select
                className="w-full p-2 rounded-md bg-black/30 border border-white/10"
                value={selectedPresetId}
                onChange={(e) => onChangePreset(e.target.value)}
              >
                {AGENT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>

              {selectedPreset?.description && (
                <div className="text-xs opacity-80">{selectedPreset.description}</div>
              )}

              <div className="flex gap-2 items-center">
                <Button onClick={onUseThisAgent}>
                  Use this agent
                </Button>
                <div className="text-xs opacity-70">
                  (Reconnects to apply changes)
                </div>
              </div>
            </div>
          </div>

          <div className="controls text-center flex justify-center items-center gap-2">
            <Button onClick={onPressConnect} disabled={socketStatus !== "connected" && !isOver}>
              {socketButtonMsg}
            </Button>
            <div className={`h-4 w-4 rounded-full ${socketColor}`} />
          </div>

          {audioContext.current && worklet.current && (
            <MediaContext.Provider
              value={{
                startRecording,
                stopRecording,
                audioContext: audioContext as MutableRefObject<AudioContext>,
                worklet: worklet as MutableRefObject<AudioWorkletNode>,
                audioStreamDestination,
                stereoMerger,
                micDuration,
                actualAudioPlayed,
              }}
            >
              <div className="relative player h-full max-h-full w-full justify-between gap-3 md:p-12">
                <ServerAudio
                  setGetAudioStats={(callback: () => AudioStats) => (getAudioStats.current = callback)}
                  theme={theme}
                />
                <UserAudio theme={theme} />
                <div className="pt-8 text-sm flex justify-center items-center flex-col download-links">
                  {audioURL && (
                    <div>
                      <a
                        href={audioURL}
                        download={`personaplex_audio.${getExtension("audio")}`}
                        className="pt-2 text-center block"
                      >
                        Download audio
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="scrollbar player-text" ref={textContainerRef}>
                <TextDisplay containerRef={textContainerRef} />
              </div>

              <div className="player-stats hidden md:block">
                <ServerAudioStats getAudioStats={getAudioStats} />
              </div>
            </MediaContext.Provider>
          )}
        </div>

        <div className="max-w-96 md:max-w-screen-lg p-4 m-auto text-center">
          <ServerInfo />
        </div>
      </div>
    </SocketContext.Provider>
  );
};