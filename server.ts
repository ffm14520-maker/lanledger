import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality, ThinkingLevel, Type, type LiveServerMessage } from '@google/genai';
import { normalizeTanglishUtterance } from './src/utils/tanglishNormalize.ts';
import { wrapPcm16AsWav } from './src/utils/pcmToWav.ts';
import {
  getHumanVocalConfig,
  preparePureHumanVocalText,
  resolveVocalLanguage,
  type TamilVocalGender,
} from './src/utils/tamilVocal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function createGeminiClient(apiVersion?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANGUAGE_HINTS: Record<string, string> = {
  ta: 'Tamil and Tanglish (Tamil + English code-mixed)',
  hi: 'Hindi and Hinglish (Hindi written in Devanagari or Latin letters)',
  te: 'Telugu and Tenglish (Telugu written in Telugu script or Latin letters)',
  en: 'English (Indian retail context)',
  kn: 'Kannada and Kanglish (Kannada written in Kannada script or Latin letters)',
  auto: 'Auto-detect Indian language or code-mixed speech (Tamil/Tanglish, Hindi/Hinglish, Telugu/Tenglish, Kannada/Kanglish, English)',
};

const VOICE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      description:
        'Must be one of: LOG_TRANSACTION, QUERY_BALANCE, SEND_REMINDER, UNKNOWN',
    },
    confidence: {
      type: Type.STRING,
      description:
        'Transcription & extraction confidence: "high", "medium", or "low". Use "low" when speech is noisy, garbled, ambiguous, or missing a clear rupee amount or transaction type.',
    },
    needsRetry: {
      type: Type.BOOLEAN,
      description:
        'Set to true if the utterance cannot be reliably logged or answered because of noise, unclear accent, missing rupee amount, missing transaction type, or missing customer name for credit.',
    },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'List of missing or unclear fields when needsRetry is true (e.g. ["amount"], ["type"], ["customerName"]). Empty array when complete.',
    },
    detectedLanguage: {
      type: Type.STRING,
      description:
        'Short human label of the spoken language, e.g. Tanglish, Tamil, English, Hinglish, Hindi, Kannada.',
    },
    spokenResponse: {
      type: Type.STRING,
      description:
        'A short, warm, clear 1-sentence spoken confirmation, answer, or retry prompt for the shopkeeper. If needsRetry is true because amount is unclear/missing, use: "I did not catch the amount clearly. Please repeat the customer name and amount."',
    },
    transaction: {
      type: Type.OBJECT,
      nullable: true,
      description: 'Populated ONLY when intent is LOG_TRANSACTION and needsRetry is false.',
      properties: {
        customerName: {
          type: Type.STRING,
          description:
            'Customer or supplier name in clean Title Case. Use "Walk-in Counter" for unnamed cash sales or supplier name like "Milk Supplier" for expenses. Leave empty if unclear for credit.',
        },
        item: {
          type: Type.STRING,
          description:
            'Concise item or purpose description in clean Title Case (translate Tamil/Hindi/Kannada item names into clear retail labels like "Rice", "Sunflower Oil", "Milk Supply", "Sugar", "Toor Dal", or "Credit Repayment").',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Numeric amount in INR (positive number, no currency symbols). Must be explicitly present in the speech; NEVER guess or invent an amount.',
        },
        type: {
          type: Type.STRING,
          description:
            'Must be one of: credit (customer bought on credit / kadan / bakki / udhaar / sala), sale (customer paid cash / GPay / UPI immediately), payment (customer repaid old credit / bakki thiruppi kuduthaan), expense (shopkeeper paid supplier / selavu / kharcha / rent / milk supply).',
        },
      },
    },
    queryTarget: {
      type: Type.OBJECT,
      nullable: true,
      description: 'Populated ONLY when intent is QUERY_BALANCE.',
      properties: {
        customerName: {
          type: Type.STRING,
          nullable: true,
          description:
            'Customer name being asked about, or null if asking for total pending credit or daily summary.',
        },
        scope: {
          type: Type.STRING,
          description: 'Must be one of: customer, total_pending, daily_summary',
        },
      },
    },
    reminderTarget: {
      type: Type.OBJECT,
      nullable: true,
      description: 'Populated ONLY when intent is SEND_REMINDER.',
      properties: {
        customerName: {
          type: Type.STRING,
          description: 'Customer name to send a WhatsApp payment reminder to.',
        },
      },
    },
  },
  required: ['intent', 'confidence', 'needsRetry', 'missingFields', 'detectedLanguage', 'spokenResponse'],
};

interface LedgerContextPayload {
  shopName?: string;
  customers?: Array<{ name: string; balanceOwed: number }>;
  dailySummary?: {
    cashSales: number;
    creditGiven: number;
    paymentsReceived: number;
    expenses: number;
    netCashInHand: number;
    totalPendingCredit: number;
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('ECONNRESET') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    }
  }
  throw lastError;
}

async function parseVoiceUtterance(
  ai: GoogleGenAI,
  rawTranscript: string,
  preferredLanguage: string,
  ledgerContext?: LedgerContextPayload,
) {
  const languageHint = LANGUAGE_HINTS[preferredLanguage] || LANGUAGE_HINTS.auto;
  const normalizedTranscript = normalizeTanglishUtterance(rawTranscript);
  const contextJson = JSON.stringify(ledgerContext ?? {}, null, 2);

  const systemInstruction = `You are LanLedger Voice AI, a specialist Indian multilingual digital khata assistant for local kirana shopkeepers across India speaking Tamil/Tanglish, Hindi/Hinglish, Kannada/Kanglish, and Indian English.

CRITICAL SAFETY & CONFIDENCE RULES (NEVER VIOLATE):
1. NEVER invent, guess, or hallucinate a rupee amount! If the user tries to log a transaction without a clear positive rupee amount (e.g. "Ramesh bought rice on credit" with no price, or garbled/noisy words), you MUST set:
   - intent: "LOG_TRANSACTION" (or "UNKNOWN" if totally garbled)
   - confidence: "low"
   - needsRetry: true
   - missingFields: ["amount"] (plus any other missing field)
   - transaction: null
   - spokenResponse: "I did not catch the amount clearly. Please repeat the customer name and amount."
2. If the transaction type (credit vs cash sale vs expense vs payment) is completely unclear or ambiguous (e.g., just "Ramesh 500" with no context of credit, sale, payment, or expense), set:
   - confidence: "low"
   - needsRetry: true
   - missingFields: ["type"]
   - transaction: null
   - spokenResponse: "I did not catch whether this is credit, cash sale, or expense. Please repeat the customer name and amount."
3. If the utterance is background shop noise, gibberish, or unintelligible, set confidence: "low", needsRetry: true, transaction: null, spokenResponse: "I did not catch the amount clearly. Please repeat the customer name and amount."

Indian Code-Switching & Retail Lexicon:
- Currency: "rooba/roobai" (Tamil), "rupay/rupaye" (Hindi), "roopayalu/rupayalu" (Telugu), "rupayi" (Kannada), "rupees" = INR ₹.
- Spoken Tamil numbers: "onnu"=1, "rendu"=2, "moonu"=3, "naalu"=4, "anju"=5, "ambathu"=50, "nooru"=100, "irunooru"=200, "munnooru"=300, "naanooru"=400, "ainooru"=500, "aaranooru"=600, "ezhunooru"=700, "ennooru"=800, "thollayiram"=900, "aayiram"=1000, "aayirathi irunooru"=1200, "ondrai aayiram"=1500, "rendayiram"=2000.
- Common grocery items: "arisi/chawal/biyyam/akki"=Rice, "ennai/tel/noone/enne"=Oil, "paal/doodh/paalu/haalu"=Milk, "sakkara/cheeni/panchadara/sakkare"=Sugar, "paruppu/dal/pappu/bele"=Dal, "puli/imli/chintapandu"=Tamarind, "kaikari/sabzi/kooragayalu"=Vegetables, "atta/maavu/pindi"=Flour.
- Phonetic ASR rescue: If speech-to-text mishears "kadan" as "cotton/kattan/kadam", "bakki" as "backy/baki", "paal" as "Paul", or "appu" as "apple", interpret it in Indian kirana retail context.

Intent & Transaction Type Rules:
1. CREDIT GIVEN (intent="LOG_TRANSACTION", type="credit"):
   - English: "bought ... on credit", "on khata", "credit for", "owes"
   - Tamil/Tanglish: "kadan", "kadan vaanginaan", "kanakkula podu", "bakki la podu", "கடன்"
   - Hindi/Hinglish: "udhaar", "udhari", "khata mein likh do", "baki likh do", "उधार"
   - Telugu/Tenglish: "appu", "appu teesukunnadu", "khata lo raayi", "baaki raayi", "అప్పు"
   - Kannada/Kanglish: "sala", "khateyalli bari", "baaki", "ಸಾಲ"
2. PAYMENT RECEIVED (intent="LOG_TRANSACTION", type="payment"):
   - "paid back", "repaid", "settled balance", "bakki kuduthaan", "kadan thiruppi kuduthaan", "udhaar chuka diya", "baaki ichadu", "appu teerchadu", "baaki kottru"
3. CASH SALE (intent="LOG_TRANSACTION", type="sale"):
   - "cash sale", "paid cash", "bought ... for cash", "GPay/UPI/PhonePe", "rokkam", "cash kuduthaan", "nagad", "dabbulu ichadu"
4. SHOP EXPENSE (intent="LOG_TRANSACTION", type="expense"):
   - "paid ... for milk supply", "spent on", "selavu", "kuduthen", "kharcha", "kharchu", "dabbulu ichanu", "செலவு", "खर्च", "ఖర్చు"
5. BALANCE QUERY (intent="QUERY_BALANCE"):
   - "How much balance does <Name> owe?", "<Name> evvalavu bakki tharanum", "<Name> ka kitna baki hai", "<Name> entha baaki ivvali", "<Name> eshtu baaki kodabeku", "total pending credit", "today's sales summary"
   - Use EXACT figures from Current Live Ledger Context below!
6. WHATSAPP REMINDER (intent="SEND_REMINDER"):
   - "Send WhatsApp reminder to <Name>", "<Name>-ku WhatsApp anuppu", "<Name> ko reminder bhejo", "<Name> ki WhatsApp pampu"

Current Live Ledger Context (source of truth for customer names & exact balances):
${contextJson}

Output Style Rules:
- Preferred language setting: ${languageHint}.
- Match existing customer names from Current Live Ledger Context whenever close (e.g., "Ramesh", "Karthik", "Meenakshi Ammal", "Lakshmi Tiffin", "Suresh").
- CRITICAL PURE HUMAN VOCAL SCRIPT RULE (reply in authentic native script matching the preferred or spoken language so our human vocal model speaks with 100% pure native pronunciation and zero robotic accent):
  - When preferredLanguage is "hi" (or user spoke Hindi/Hinglish in auto mode), write "spokenResponse" in warm, natural **Hindi Devanagari script (हिन्दी)**:
    - Credit: "रमेश के खाते में 500 रुपये चावल उधार सेव कर दिया है।"
    - Balance query: "रमेश को कुल 650 रुपये बाकी देने हैं।"
  - When preferredLanguage is "te" (or user spoke Telugu/Tenglish in auto mode), write "spokenResponse" in warm, natural **Telugu script (తెలుగు)**:
    - Credit: "రమేష్ ఖాతాలో 500 రూపాయలు బియ్యం అప్పు సేవ్ చేశాను."
    - Balance query: "రమేష్ మొత్తం 650 రూపాయలు బాకీ ఇవ్వాలి."
  - When preferredLanguage is "en" (or user spoke English in auto mode), write "spokenResponse" in warm, clear **Indian English**:
    - Credit: "Saved 500 rupees credit for Ramesh."
    - Balance query: "Ramesh owes a total of 650 rupees."
  - When preferredLanguage is "ta" (or user spoke Tamil/Tanglish in auto mode), write "spokenResponse" in 100% PURE, warm, natural everyday colloquial **Tamil Nadu spoken Tamil (தமிழ்)** like a real person talking face-to-face at a local kirana counter (ZERO English words, ZERO Latin letters, transliterate names like "ரமேஷ்", "கார்த்திக்", "மீனாட்சி அம்மாள்" into Tamil script, use natural spoken endings like "எழுதிட்டேன்", "பதிவு செஞ்சிட்டேன்", "தரணும்ங்க"):
    - Credit: "சரிங்க, ரமேஷ் கணக்குல 500 ரூபாய் பொன்னி அரிசி கடன் எழுதிட்டேன்."
    - Cash sale: "சரிங்க, 1840 ரூபாய் ரொக்க விற்பனை கணக்குல சேர்த்துட்டேன்."
    - Expense: "சரிங்க, பால் விநியோக செலவு 1200 ரூபாய் கணக்குல எழுதிட்டேன்."
    - Payment: "சரிங்க, ரமேஷ் கொடுத்த 300 ரூபாய் பாக்கி பணம் வரவு வச்சிட்டேன்."
    - Balance query: "ரமேஷ் மொத்தம் 650 ரூபாய் பாக்கி தரணும்ங்க."
    - Retry (missing amount): "மன்னிக்கணும், தொகை தெளிவா கேட்கல. பெயரும் தொகையும் மறுபடியும் சொல்லுங்க."
  - When preferredLanguage is "kn", reply naturally in Kannada script.`;

  const generateWithModel = async (model: string) =>
    ai.models.generateContent({
      model,
      contents: `Original spoken transcript: "${rawTranscript}"\nNormalized Tanglish hint: "${normalizedTranscript}"`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: VOICE_RESPONSE_SCHEMA,
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });

  let response;
  try {
    response = await withRetry(() => generateWithModel('gemini-4-hydrogen'), 2);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const shouldFallback =
      msg.includes('429') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('503') ||
      msg.includes('UNAVAILABLE');
    if (!shouldFallback) {
      throw err;
    }
    response = await withRetry(() => generateWithModel('gemini-3.1-flash-lite'), 2);
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Voice AI returned an empty response. Please try speaking again.');
  }

  const parsed = JSON.parse(rawText);
  return {
    ...parsed,
    transcript: rawTranscript,
  };
}

function getHttpStatusFromError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error.';
  if (raw.includes('API_KEY_INVALID') || raw.includes('GEMINI_API_KEY')) {
    return {
      status: 400,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Voice AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'Voice AI is momentarily busy. Please tap again to retry.',
    };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return { status: 500, message: String(parsed.error.message) };
    }
  } catch {
    // Not a JSON string
  }
  return { status: 500, message: raw };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'LanLedger Voice API' });
  });

  app.post('/api/voice/process-text', async (req, res) => {
    try {
      const { transcript, preferredLanguage = 'ta', ledgerContext } = req.body ?? {};
      if (typeof transcript !== 'string' || !transcript.trim()) {
        res.status(400).json({ error: 'Please provide a spoken or typed command.' });
        return;
      }

      const ai = createGeminiClient();
      const result = await parseVoiceUtterance(
        ai,
        transcript.trim(),
        String(preferredLanguage),
        ledgerContext,
      );
      res.json(result);
    } catch (err) {
      const { status, message } = getHttpStatusFromError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/voice/transcribe-and-process', async (req, res) => {
    try {
      const {
        audioBase64,
        mimeType = 'audio/webm',
        preferredLanguage = 'ta',
        ledgerContext,
        browserTranscript,
      } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
        res.status(400).json({ error: 'No audio recording was received. Please try again.' });
        return;
      }

      const aiTranscribe = createGeminiClient('v1beta');
      const aiParse = createGeminiClient();
      const langNote = LANGUAGE_HINTS[String(preferredLanguage)] || LANGUAGE_HINTS.ta;
      const customerNames = Array.isArray(ledgerContext?.customers)
        ? ledgerContext.customers.map((c: { name?: string }) => c.name).filter(Boolean).join(', ')
        : '';

      const transcribePrompt = `Transcribe this Indian retail shopkeeper voice command with ultra-high accuracy.
Language focus: ${langNote}.
CRITICAL Tamil, Tanglish & Indian Multilingual instructions:
- The primary speaker is an Indian kirana shopkeeper speaking natural colloquial Tamil (Chennai/Madurai/Kongu/Nellai accents), Tanglish, Hindi/Hinglish, Telugu/Tenglish, Kannada/Kanglish, or Indian English.
- Preserve exact spoken numbers (e.g., 500, 1200, ஐநூறு, ஆயிரத்து இருநூறு) and everyday Tamil retail terms without ever corrupting them into unrelated English words (never turn "kadan" into "cotton", "bakki" into "backy", "paal" into "Paul", "arisi" into "arise", or "appu" into "apple").
- Keep natural code-switching intact (Tamil/Tanglish: kadan, bakki, rooba, arisi, ennai, paal, sakkara, paruppu, vaanginaan, kuduthaan, kanakkula podu, ezhuthiko, selavu, evvalavu tharanum; Hindi: udhaar, khata, chawal, doodh; Telugu: appu, baaki, biyyam, paalu).
${customerNames ? `- Known regular customers in this shop: ${customerNames}.` : ''}
${browserTranscript ? `- Live browser speech preview hint (verify carefully against audio): "${String(browserTranscript).slice(0, 200)}"` : ''}
Return ONLY the clean transcription text with no extra commentary.`;

      const audioPart = {
        inlineData: {
          mimeType: String(mimeType),
          data: audioBase64,
        },
      };

      let transcript = '';
      try {
        const transcribeResponse = await withRetry(() =>
          aiTranscribe.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [audioPart, { text: transcribePrompt }],
            },
          }),
        );
        transcript = (transcribeResponse.text ?? '').trim();
      } catch (transcribeErr) {
        const msg = transcribeErr instanceof Error ? transcribeErr.message : String(transcribeErr);
        const isQuotaOrBusy =
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE');
        if (!isQuotaOrBusy) {
          throw transcribeErr;
        }
        try {
          const fallbackResp = await withRetry(() =>
            aiParse.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [audioPart, { text: transcribePrompt }],
              },
              config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
            }),
          );
          transcript = (fallbackResp.text ?? '').trim();
        } catch {
          transcript = String(browserTranscript ?? '').trim();
        }
      }

      transcript = transcript || String(browserTranscript ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          error: 'Could not hear clear speech in the recording. Please speak closer to the mic.',
        });
        return;
      }

      const result = await parseVoiceUtterance(
        aiParse,
        transcript,
        String(preferredLanguage),
        ledgerContext,
      );
      res.json(result);
    } catch (err) {
      const { status, message } = getHttpStatusFromError(err);
      res.status(status).json({ error: message });
    }
  });

  const ttsAudioCache = new Map<string, { audioBase64: string; vocalProfile: string }>();
  const modelCooldownUntil = new Map<string, number>();

  function isModelCoolingDown(model: string): boolean {
    const until = modelCooldownUntil.get(model);
    if (!until) return false;
    if (Date.now() >= until) {
      modelCooldownUntil.delete(model);
      return false;
    }
    return true;
  }

  function markModelRateLimited(model: string, durationMs = 90_000) {
    modelCooldownUntil.set(model, Date.now() + durationMs);
  }

  async function synthesizeViaLiveAudio(
    ai: GoogleGenAI,
    spokenText: string,
    voiceName: string,
    stylePrompt: string,
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const pcmChunks: Buffer[] = [];
      let settled = false;
      let sessionRef: { close: () => void } | null = null;
      let idleTimer: ReturnType<typeof setTimeout> | null = null;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (idleTimer) clearTimeout(idleTimer);
        try {
          sessionRef?.close();
        } catch {
          // Ignore close errors
        }
        if (err && pcmChunks.length === 0) {
          reject(err);
          return;
        }
        if (pcmChunks.length === 0) {
          reject(new Error('Live human vocal returned empty audio.'));
          return;
        }
        const combinedPcm = Buffer.concat(pcmChunks);
        const wavBytes = wrapPcm16AsWav(new Uint8Array(combinedPcm), 24000, 1);
        resolve(Buffer.from(wavBytes).toString('base64'));
      };

      const resetIdleTimer = () => {
        if (idleTimer) clearTimeout(idleTimer);
        // Once audio chunks have arrived, finalize cleanly if stream goes quiet for 2.5s
        idleTimer = setTimeout(() => {
          if (pcmChunks.length > 0) finish();
        }, 2500);
      };

      const timeoutId = setTimeout(() => {
        if (pcmChunks.length > 0) {
          finish();
        } else {
          finish(new Error('Live human vocal timed out.'));
        }
      }, 25_000);

      ai.live
        .connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction: `You are a real human voice narrator (${stylePrompt}). Speak ONLY the exact sentence provided by the user aloud verbatim in a warm, natural human voice. Never add greetings, explanations, or extra words.`,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const parts = message.serverContent?.modelTurn?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data) {
                  pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                  resetIdleTimer();
                }
              }
              if (message.serverContent?.turnComplete) {
                finish();
              }
            },
            onerror: (errEvent) => {
              const message =
                errEvent && typeof errEvent === 'object' && 'message' in errEvent
                  ? String((errEvent as { message?: unknown }).message || 'Live audio error')
                  : 'Live audio connection error.';
              finish(new Error(message));
            },
            onclose: () => {
              if (!settled) {
                if (pcmChunks.length > 0) finish();
                else finish(new Error('Live human vocal session closed before audio completed.'));
              }
            },
          },
        })
        .then((session) => {
          sessionRef = session;
          if (settled) {
            try {
              session.close();
            } catch {
              // Ignore
            }
            return;
          }
          session.sendRealtimeInput({
            text: `Read this aloud verbatim in a natural human voice without adding any extra words: ${spokenText}`,
          });
        })
        .catch((err) => {
          finish(err instanceof Error ? err : new Error(String(err)));
        });
    });
  }

  app.post('/api/voice/speak', async (req, res) => {
    try {
      const { text, voiceGender = 'female', language = 'auto' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      const normalizedGender: TamilVocalGender = voiceGender === 'male' ? 'male' : 'female';
      const vocalLang = resolveVocalLanguage(String(language), text);
      const vocalConfig = getHumanVocalConfig(vocalLang, normalizedGender);
      const preparedText = preparePureHumanVocalText(text, vocalLang);
      const cacheKey = `${vocalLang}|${normalizedGender}|${preparedText}`;
      const cached = ttsAudioCache.get(cacheKey);
      if (cached) {
        res.json({
          audioBase64: cached.audioBase64,
          mimeType: 'audio/wav',
          vocalProfile: cached.vocalProfile,
        });
        return;
      }
      const aiBeta = createGeminiClient('v1beta');

      const generateHumanVocal = (model: string) => {
        const vocalText =
          model === 'gemini-3.8-flash-tts' && vocalLang === 'ta' && preparedText.includes(',')
            ? preparedText.replace(/,\s+/, ', <breath> ')
            : preparedText;

        return aiBeta.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: vocalText,
                  speechMetadata: {
                    style: vocalConfig.stylePrompt,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: vocalConfig.voiceName },
              },
            },
          },
        });
      };

      let base64Audio: string | undefined;
      let lastErr: unknown;

      const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
      for (const model of ttsModels) {
        if (isModelCoolingDown(model)) continue;
        try {
          const ttsResponse = await withRetry(() => generateHumanVocal(model), 2);
          const audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (audio) {
            base64Audio = audio;
            break;
          }
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
            markModelRateLimited(model);
            continue;
          }
          if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
            continue;
          }
          throw err;
        }
      }

      // Seamless failover to Gemini Live native human audio if TTS quota is rate-limited
      if (!base64Audio && !isModelCoolingDown('gemini-3.8-live')) {
        try {
          base64Audio = await synthesizeViaLiveAudio(
            aiBeta,
            preparedText,
            vocalConfig.voiceName,
            vocalConfig.stylePrompt,
          );
        } catch (liveErr) {
          lastErr = liveErr;
          const msg = liveErr instanceof Error ? liveErr.message : String(liveErr);
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
            markModelRateLimited('gemini-3.8-live');
          }
        }
      }

      if (!base64Audio) {
        if (lastErr) {
          throw lastErr;
        }
        res.status(502).json({ error: 'Human vocal audio could not be generated.' });
        return;
      }

      if (ttsAudioCache.size >= 40) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, {
        audioBase64: base64Audio,
        vocalProfile: vocalConfig.profileLabel,
      });

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        vocalProfile: vocalConfig.profileLabel,
      });
    } catch (err) {
      const { status, message } = getHttpStatusFromError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LanLedger server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LanLedger server:', err);
  process.exit(1);
});
