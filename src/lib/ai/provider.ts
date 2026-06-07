import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { env } from "@/lib/util/env";

let cached: ReturnType<typeof createOpenAICompatible> | null = null;

function chatClient() {
  if (cached) return cached;
  const e = env();
  cached = createOpenAICompatible({
    name: "chat-relay",
    baseURL: e.CHAT_BASE_URL,
    apiKey: e.CHAT_API_KEY,
  });
  return cached;
}

export function chatModel() {
  return chatClient()(env().CHAT_MODEL);
}

export function modelCtxWindow() {
  return env().CHAT_MODEL_CTX;
}

export function maxOutputTokens() {
  return env().CHAT_MAX_OUTPUT_TOKENS;
}

export function imageMode() {
  return env().RELAY_IMAGE_MODE;
}
