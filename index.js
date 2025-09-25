import express from "express";
import multer from "multer";
import PDFDocument from "pdfkit";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const app = express();

// __dirname workaround in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadFolder = path.join(__dirname, "pdf-maker");
if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder, { recursive: true });
}

const allowedTypes = /jpeg|jpg|png/;

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadFolder);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimetypeOk = allowedTypes.test(file.mimetype);
  const extOk = allowedTypes.test(ext);

  if (mimetypeOk && extOk) {
    cb(null, true);
  } else {
    cb(new Error("Only .png, .jpg and .jpeg format allowed!"), false);
  }
};

const upload = multer({ storage, fileFilter });

app.use(cors());
app.use(express.json()); // For parsing JSON rotation data

app.post("/api/create-pdf", upload.array("images"), async (req, res) => {
  try {
    const files = req.files || [];

    if (!files.length) {
      return res.status(400).json({ error: "No valid image files uploaded" });
    }

    console.log("📂 Accepted files:", files.map(f => f.path));

    // Parse rotations from form data
    let rotations = [];
    if (req.body.rotations) {
      try {
        rotations = JSON.parse(req.body.rotations);
      } catch (err) {
        console.warn("⚠️ Failed to parse rotations:", err.message);
      }
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="images.pdf"');

    const doc = new PDFDocument({ autoFirstPage: false });
    doc.pipe(res);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const imgPath = file.path;

      const pageWidth = 595.28; // A4 width
      const pageHeight = 841.89; // A4 height
      doc.addPage({ size: "A4" });

      try {
        const img = doc.openImage(imgPath);

        const margin = 40;
        const maxW = pageWidth - margin * 2;
        const maxH = pageHeight - margin * 2;

        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;

        const x = (pageWidth - drawW) / 2;
        const y = (pageHeight - drawH) / 2;

        const rotationAngle = rotations[i] || 0;

        doc.save(); // Save the current state
        doc.rotate(rotationAngle, { origin: [pageWidth / 2, pageHeight / 2] });
        doc.image(imgPath, x, y, { width: drawW, height: drawH });
        doc.restore(); // Restore state so other pages are unaffected

      } catch (err) {
        console.warn("⚠️ Skipping invalid image:", file.originalname, err.message);
      }
    }

    doc.end();
  } catch (err) {
    console.error("❌ Error:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () =>
  console.log(`🚀 Server running at http://localhost:${PORT}`)
);
