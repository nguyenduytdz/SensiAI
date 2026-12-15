import express from "express";
import { GoogleGenAI } from "@google/genai";
import { rateLimit } from "express-rate-limit";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.use("/api/chat", limiter);

app.get("/api/status", (req, res) => {
  res.json({
    success: true,
    service: "SensiAi",
    provider: "Google Gemini"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: "Chưa cấu hình GEMINI_API_KEY trên Render."
      });
    }

    const messages = req.body.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Tin nhắn không hợp lệ."
      });
    }

    const contents = messages
      .slice(-20)
      .filter(m =>
        m &&
        ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
      )
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 10000) }]
      }));

    if (contents.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Không tìm thấy nội dung tin nhắn."
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    const model =
      process.env.GEMINI_MODEL || "gemini-3.8-flash";

    const result = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction:
          "Bạn là SensiAi, một trợ lý AI thân thiện, hữu ích. " +
          "Trả lời bằng tiếng Việt khi người dùng sử dụng tiếng Việt. " +
          "Giải thích rõ ràng, chính xác và dễ hiểu."
      }
    });

    const reply = result.text;

    if (!reply) {
      throw new Error("Gemini không trả về nội dung.");
    }

    return res.json({
      success: true,
      reply
    });

  } catch (error) {
    console.error("SENSIAI GEMINI ERROR:", error);

    const status = Number(error.status || error.statusCode || 0);

    if (status === 429) {
      return res.status(429).json({
        success: false,
        error: "Gemini đang giới hạn lượt sử dụng. Hãy thử lại sau."
      });
    }

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        error: "Gemini API Key không hợp lệ hoặc chưa có quyền."
      });
    }

    return res.status(500).json({
      success: false,
      error: "SensiAi chưa xử lý được yêu cầu. Hãy kiểm tra Logs trên Render."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`SensiAi is running on port ${PORT}`);
});
