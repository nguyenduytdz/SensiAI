
import express from "express";
import OpenAI from "openai";
import { rateLimit } from "express-rate-limit";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

app.use(
  "/api/chat",
  rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false
  })
);

app.get("/api/status", (req, res) => {
  res.json({
    success: true,
    service: "SensiAi",
    provider: "Cloudflare Workers AI"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
      return res.status(500).json({
        success: false,
        error: "Chưa cấu hình Cloudflare trên Render."
      });
    }

    const messages = req.body.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Tin nhắn không hợp lệ."
      });
    }

    const validMessages = messages
      .slice(-20)
      .filter(m =>
        m &&
        ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
      )
      .map(m => ({
        role: m.role,
        content: m.content.slice(0, 10000)
      }));

    if (!validMessages.length) {
      return res.status(400).json({
        success: false,
        error: "Không tìm thấy nội dung tin nhắn."
      });
    }

    const client = new OpenAI({
      apiKey: apiToken,
      baseURL:
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`
    });

    const completion = await client.chat.completions.create({
      model: "@cf/meta/llama-3.1-8b-instruct",
      messages: [
        {
          role: "system",
          content:
            "Bạn là SensiAi, một trợ lý AI thân thiện. " +
            "Hãy trả lời bằng tiếng Việt khi người dùng nói tiếng Việt. " +
            "Giải thích rõ ràng, chính xác và dễ hiểu."
        },
        ...validMessages
      ],
      temperature: 0.7,
      max_tokens: 1500
    });

    const reply =
      completion.choices?.[0]?.message?.content;

    if (!reply) {
      throw new Error("Cloudflare không trả về nội dung.");
    }

    return res.json({
      success: true,
      reply
    });

  } catch (error) {
    console.error("SENSIAI CLOUDFLARE ERROR:", error);

    const status = Number(error.status || error.statusCode || 0);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        error: "API Token sai hoặc thiếu quyền Workers AI."
      });
    }

    if (status === 429) {
      return res.status(429).json({
        success: false,
        error: "Cloudflare đã đạt giới hạn sử dụng. Hãy thử lại sau."
      });
    }

    if (status === 404) {
      return res.status(502).json({
        success: false,
        error: "Không tìm thấy model hoặc endpoint AI."
      });
    }

    return res.status(500).json({
      success: false,
      error: "SensiAi gặp lỗi kết nối Cloudflare. Kiểm tra Render Logs."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("SensiAi Cloudflare đang chạy tại cổng " + PORT);
});
