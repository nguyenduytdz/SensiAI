import express from "express";
import OpenAI from "openai";
import rateLimit from "express-rate-limit";

const app = express();
const PORT = process.env.PORT || 3000;

// Kiểm tra API Key
if (!process.env.OPENAI_API_KEY) {
    console.error("ERROR: Missing OPENAI_API_KEY");
    process.exit(1);
}

// Kết nối OpenAI
const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

// Cấu hình Express
app.use(express.json({ limit: "100kb" }));

// Giới hạn yêu cầu API
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false
});

app.use("/api/", apiLimiter);

// Phục vụ giao diện HTML
app.use(express.static("public"));

// Trang kiểm tra máy chủ
app.get("/api/status", (req, res) => {
    res.json({
        name: "SensiAi",
        status: "online",
        version: "1.0.0"
    });
});

// API CHAT AI
app.post("/api/chat", async (req, res) => {
    try {
        const { messages } = req.body;

        // Kiểm tra dữ liệu
        if (
            !Array.isArray(messages) ||
            messages.length === 0 ||
            messages.length > 20
        ) {
            return res.status(400).json({
                success: false,
                error: "Lịch sử tin nhắn không hợp lệ."
            });
        }

        const validMessages = [];

        for (const msg of messages) {
            if (
                !msg ||
                !["user", "assistant"].includes(msg.role) ||
                typeof msg.content !== "string" ||
                msg.content.length === 0 ||
                msg.content.length > 12000
            ) {
                return res.status(400).json({
                    success: false,
                    error: "Tin nhắn không hợp lệ."
                });
            }

            validMessages.push({
                role: msg.role,
                content: msg.content
            });
        }

        if (validMessages.at(-1).role !== "user") {
            return res.status(400).json({
                success: false,
                error: "Tin nhắn cuối phải là câu hỏi."
            });
        }

        // Gửi nội dung đến AI
        const response = await client.responses.create({
            model: process.env.OPENAI_MODEL || "gpt-4.1-mini",

            instructions: `
Bạn là SensiAi, một trợ lý trí tuệ nhân tạo.

QUY TẮC:
- Giao tiếp bằng tiếng Việt khi người dùng dùng tiếng Việt.
- Trả lời tự nhiên, rõ ràng, dễ hiểu.
- Hỗ trợ học tập, công nghệ và lập trình.
- Hỗ trợ HTML, CSS, JavaScript, Python và Lua.
- Khi viết code, ưu tiên code hoàn chỉnh.
- Giải thích từng bước nếu người dùng cần.
- Không tự nhận mình là con người.
- Không bịa đặt thông tin.
- Nếu không chắc chắn, hãy nói rõ.
- Sử dụng Markdown để trình bày câu trả lời.
            `,

            input: validMessages,

            max_output_tokens: 2000
        });

        const reply = response.output_text;

        if (!reply) {
            return res.status(502).json({
                success: false,
                error: "AI chưa tạo được câu trả lời."
            });
        }

        res.json({
            success: true,
            name: "SensiAi",
            reply: reply
        });

    } catch (error) {
        console.error("SENSIAI ERROR:", error);

        let message = "Không thể kết nối AI. Vui lòng thử lại.";

        if (error.status === 401) {
            message = "API Key không hợp lệ.";
        } else if (error.status === 429) {
            message = "API đang quá tải hoặc đã hết hạn mức sử dụng.";
        } else if (error.status === 404) {
            message = "Không tìm thấy model AI. Hãy kiểm tra OPENAI_MODEL.";
        }

        res.status(500).json({
            success: false,
            error: message
        });
    }
});

// Xử lý đường dẫn không tồn tại
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "Không tìm thấy trang."
    });
});

// Khởi động máy chủ
app.listen(PORT, "0.0.0.0", () => {
    console.log("================================");
    console.log("       SENSIAI AI SERVER");
    console.log("================================");
    console.log("Status: ONLINE");
    console.log("Port:", PORT);
    console.log("================================");
});
