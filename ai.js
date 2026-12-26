const GEMINI_MODEL = "gemini-2.5-flash";

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result).split(",")[1] || "";
      resolve({ mimeType: file.type || "application/octet-stream", data: base64 });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function callGemini(apiKey, parts, systemInstruction = "") {
  if (!apiKey) {
    throw new Error("Adicione a sua chave de API do Gemini em Configurações.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [{ role: "user", parts }]
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro na API Gemini (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
  if (!text.trim()) throw new Error("A IA não devolveu conteúdo.");
  return text.trim();
}

function extractJsonArray(rawText) {
  const cleaned = rawText.replace(/```json|```/gi, "").trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1) throw new Error("Não foi possível ler o formato JSON retornado pela IA.");
  return JSON.parse(cleaned.slice(start, end + 1));
}

export const StudyAI = {
  async summarizeMaterial({ apiKey, subject, notesText, mediaFile }) {
    const parts = [];
    if (mediaFile) {
      const media = await fileToBase64(mediaFile);
      parts.push({ inlineData: { mimeType: media.mimeType, data: media.data } });
    }
    parts.push({
      text: `Crie um resumo claro, didático e bem estruturado em português de Portugal para a matéria "${subject || "Geral"}". Use tópicos curtos, conceitos-chave e uma revisão final rápida.\n\nContexto adicional:\n${notesText || "Sem texto extra."}`
    });

    return callGemini(
      apiKey,
      parts,
      "És um assistente de estudos calmo, objetivo e rigoroso."
    );
  },

  async generateFlashcards({ apiKey, subject, topic, mediaFile, count = 6 }) {
    const parts = [];
    if (mediaFile) {
      const media = await fileToBase64(mediaFile);
      parts.push({ inlineData: { mimeType: media.mimeType, data: media.data } });
    }
    parts.push({
      text: `Gera ${count} flashcards de estudo em português de Portugal sobre "${topic || subject || "o material enviado"}". Responde APENAS com um array JSON no formato [{"q":"pergunta","a":"resposta"}].`
    });

    const raw = await callGemini(apiKey, parts, "Responde exclusivamente em JSON válido.");
    return extractJsonArray(raw);
  },

  async generateQuiz({ apiKey, subject, topic, mediaFile, count = 5 }) {
    const parts = [];
    if (mediaFile) {
      const media = await fileToBase64(mediaFile);
      parts.push({ inlineData: { mimeType: media.mimeType, data: media.data } });
    }
    parts.push({
      text: `Gera ${count} questões de escolha múltipla em português de Portugal sobre "${topic || subject || "o material enviado"}". Responde APENAS com um array JSON no formato [{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"..."}].`
    });

    const raw = await callGemini(apiKey, parts, "Responde exclusivamente em JSON válido.");
    return extractJsonArray(raw);
  }
};
