import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuroraBackground } from "./components/AuroraBackground";
import { ChatInput } from "./components/ChatInput";
import { ChatThread } from "./components/ChatThread";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { TopNav } from "./components/TopNav";
import { WelcomeView } from "./components/WelcomeView";
import { readAttachments, stripMarkdownForSpeech } from "./utils/files";

const STORAGE_KEY = "sportify_conversations_v1";
const VOICE_PREF_KEY = "sportify_autospeak_v1";

function loadSavedConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildConversationTitle(text) {
  const clean = String(text || "").trim().replace(/\s+/g, " ");
  if (!clean) return "Sports Attachment";
  return clean.length > 44 ? `${clean.slice(0, 44)}...` : clean;
}

export default function App() {
  const [conversations, setConversations] = useState(loadSavedConversations);
  const [activeConvId, setActiveConvId] = useState(null);
  const [inputValue, setInputValue] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      const saved = localStorage.getItem(VOICE_PREF_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [voiceBanner, setVoiceBanner] = useState("");

  const recognitionRef = useRef(null);
  const isVoiceModeRef = useRef(false);

  useEffect(() => {
    isVoiceModeRef.current = isVoiceMode;
  }, [isVoiceMode]);

  useEffect(() => {
    try {
      const serializable = conversations.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) => ({
          id: msg.id,
          role: msg.role,
          text: msg.text,
          isError: Boolean(msg.isError),
          attachments: Array.isArray(msg.attachments)
            ? msg.attachments.map((att) => ({ name: att.name, mimeType: att.mimeType }))
            : [],
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable.slice(0, 30)));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_PREF_KEY, String(autoSpeak));
    } catch {
      // Ignore storage errors
    }
  }, [autoSpeak]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const messages = activeConversation?.messages || [];

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopRecognition();
      stopSpeech();
    };
  }, [stopRecognition, stopSpeech]);

  const speakReply = useCallback(
    (text) => {
      if (!autoSpeak || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      const clean = stripMarkdownForSpeech(text);
      if (!clean) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean.slice(0, 1200));
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [autoSpeak]
  );

  const sendMessage = useCallback(
    async (overrideText, overrideVoiceTriggered = false) => {
      const trimmed = (typeof overrideText === "string" ? overrideText : inputValue).trim();
      const pendingAttachments = typeof overrideText === "string" ? [] : attachments;

      if (!trimmed && pendingAttachments.length === 0) return;
      if (isLoading) return;

      stopSpeech();
      setVoiceBanner("");

      const targetConvId = activeConvId || createId();
      const userMessage = {
        id: createId(),
        role: "user",
        text: trimmed || "Analyze this sports attachment.",
        attachments: pendingAttachments.map((att) => ({
          name: att.name,
          mimeType: att.mimeType,
          previewUrl: att.previewUrl || null,
        })),
      };

      const priorMessages = activeConversation?.messages || [];
      const historyPayload = priorMessages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, text: m.text }));

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === targetConvId);
        if (!exists) {
          const newConv = {
            id: targetConvId,
            title: buildConversationTitle(userMessage.text),
            updatedAt: Date.now(),
            messages: [userMessage],
          };
          return [newConv, ...prev];
        }

        return prev
          .map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  title: c.messages.length === 0 ? buildConversationTitle(userMessage.text) : c.title,
                  updatedAt: Date.now(),
                  messages: [...c.messages, userMessage],
                }
              : c
          )
          .sort((a, b) => b.updatedAt - a.updatedAt);
      });

      setActiveConvId(targetConvId);
      if (typeof overrideText !== "string") {
        setInputValue("");
        setAttachments([]);
      }
      setIsLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stream: true,
            message: trimmed,
            history: historyPayload,
            attachments: pendingAttachments.map((att) => ({
              name: att.name,
              mimeType: att.mimeType,
              data: att.data,
            })),
          }),
        });

        const contentType = res.headers.get("content-type") || "";
        if (res.ok && contentType.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          const assistantId = createId();
          let buffer = "";
          let fullText = "";
          let messageCreated = false;

          const upsertAssistantText = (nextText) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== targetConvId) return c;
                const hasMsg = c.messages.some((m) => m.id === assistantId);
                const nextMessages = hasMsg
                  ? c.messages.map((m) => (m.id === assistantId ? { ...m, text: nextText } : m))
                  : [...c.messages, { id: assistantId, role: "assistant", text: nextText }];
                return { ...c, updatedAt: Date.now(), messages: nextMessages };
              })
            );
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const frames = buffer.split("\n\n");
            buffer = frames.pop() || "";

            for (const frame of frames) {
              const dataLine = frame
                .split("\n")
                .find((line) => line.startsWith("data: "));
              if (!dataLine) continue;

              const payload = JSON.parse(dataLine.slice(6));
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.chunk) {
                if (!messageCreated) {
                  messageCreated = true;
                  setIsLoading(false);
                }
                fullText += payload.chunk;
                upsertAssistantText(fullText);
              }
            }
          }

          if (!fullText.trim()) {
            throw new Error("Sportify AI returned an empty response. Please try again.");
          }

          if (overrideVoiceTriggered || isVoiceModeRef.current) {
            speakReply(fullText);
          }
          return;
        }

        const rawText = await res.text();
        let data = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          data = {};
        }

        if (!res.ok) {
          throw new Error(
            data.error ||
              `Backend returned HTTP ${res.status}${
                res.status === 404
                  ? " (/api/chat route not found — make sure the backend or serverless API is deployed)"
                  : ""
              }.`
          );
        }

        const assistantMessage = {
          id: createId(),
          role: "assistant",
          text: data.reply,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: [...c.messages, assistantMessage],
                }
              : c
          )
        );

        if (overrideVoiceTriggered || isVoiceModeRef.current) {
          speakReply(data.reply);
        }
      } catch (error) {
        const errorMessage = {
          id: createId(),
          role: "assistant",
          isError: true,
          text: error?.message || "Something went wrong connecting to the Gemini API backend.",
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: [...c.messages, errorMessage],
                }
              : c
          )
        );
      } finally {
        setIsLoading(false);
      }
    },
    [activeConvId, activeConversation, attachments, inputValue, isLoading, speakReply, stopSpeech]
  );

  const startVoiceCapture = useCallback(
    (autoSendOnResult) => {
      const SpeechRecognition =
        typeof window !== "undefined"
          ? window.SpeechRecognition || window.webkitSpeechRecognition
          : null;

      if (!SpeechRecognition) {
        setVoiceBanner("Voice input is not supported in this browser. Try Chrome or Edge.");
        setIsVoiceMode(false);
        return;
      }

      stopRecognition();
      stopSpeech();
      setVoiceBanner("");

      const recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = false;

      let latestTranscript = "";

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let combined = "";
        let isFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            isFinal = true;
          }
        }
        latestTranscript = combined.trim();
        setInputValue(combined);

        if (isFinal && autoSendOnResult && latestTranscript) {
          stopRecognition();
          setInputValue("");
          sendMessage(latestTranscript, true);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error !== "aborted" && event.error !== "no-speech") {
          setVoiceBanner(`Microphone notice: ${event.error}`);
        }
        if (autoSendOnResult && event.error === "not-allowed") {
          setIsVoiceMode(false);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setIsListening(false);
      }
    },
    [sendMessage, stopRecognition, stopSpeech]
  );

  const handleToggleMic = useCallback(() => {
    if (isListening) {
      stopRecognition();
      return;
    }
    setIsVoiceMode(false);
    startVoiceCapture(false);
  }, [isListening, startVoiceCapture, stopRecognition]);

  const handleToggleVoiceMode = useCallback(() => {
    if (isVoiceMode) {
      setIsVoiceMode(false);
      stopRecognition();
      stopSpeech();
      return;
    }
    setIsVoiceMode(true);
    startVoiceCapture(true);
  }, [isVoiceMode, startVoiceCapture, stopRecognition, stopSpeech]);

  const handleAttachFiles = useCallback(async (fileList) => {
    try {
      setVoiceBanner("");
      const parsed = await readAttachments(fileList);
      setAttachments((prev) => [...prev, ...parsed].slice(0, 4));
    } catch (error) {
      setVoiceBanner(error?.message || "Could not read attached file.");
    }
  }, []);

  const handleRemoveAttachment = useCallback((index) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const handleNewChat = useCallback(() => {
    stopRecognition();
    stopSpeech();
    setIsVoiceMode(false);
    setActiveConvId(null);
    setInputValue("");
    setAttachments([]);
    setDrawerOpen(false);
  }, [stopRecognition, stopSpeech]);

  const handleSelectConversation = useCallback(
    (id) => {
      stopRecognition();
      stopSpeech();
      setIsVoiceMode(false);
      setActiveConvId(id);
      setDrawerOpen(false);
    },
    [stopRecognition, stopSpeech]
  );

  const handleDeleteConversation = useCallback(
    (id) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        setActiveConvId(null);
      }
    },
    [activeConvId]
  );

  return (
    <div className="sportify-shell">
      <AuroraBackground />

      <TopNav onOpenHistory={() => setDrawerOpen(true)} onGoHome={handleNewChat} />

      <main className="main-stage">
        {messages.length === 0 ? (
          <WelcomeView onSelectAction={(prompt) => sendMessage(prompt)} />
        ) : (
          <ChatThread messages={messages} isLoading={isLoading} />
        )}
      </main>

      {voiceBanner && (
        <div className="floating-status-strip" style={{ position: "relative", zIndex: 25, marginBottom: 4 }}>
          <span className="status-pill">
            <span>{voiceBanner}</span>
            <button
              type="button"
              className="status-pill-remove"
              onClick={() => setVoiceBanner("")}
              aria-label="Dismiss notice"
            >
              ×
            </button>
          </span>
        </div>
      )}

      <ChatInput
        value={inputValue}
        onChange={setInputValue}
        onSubmit={() => sendMessage()}
        onAttachFiles={handleAttachFiles}
        attachments={attachments}
        onRemoveAttachment={handleRemoveAttachment}
        isListening={isListening}
        isVoiceMode={isVoiceMode}
        isSpeaking={isSpeaking}
        onToggleMic={handleToggleMic}
        onToggleVoiceMode={handleToggleVoiceMode}
        disabled={isLoading}
      />

      <HistoryDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        conversations={conversations}
        activeId={activeConvId}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
      />
    </div>
  );
}
