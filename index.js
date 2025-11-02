"use strict";

const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 8000;

// Environment Validation
try {
  require("./src/configs/env-validation");
} catch (error) {
  console.error("Environment validation failed:", error.message);
  process.exit(1);
}

// Security Headers
// const isDevelopment = process.env.NODE_ENV === "development";

// app.use(
//   helmet({
//     crossOriginEmbedderPolicy: false,
//     contentSecurityPolicy: isDevelopment
//       ? false
//       : {
//           directives: {
//             defaultSrc: ["'self'"],
//             styleSrc: ["'self'", "'unsafe-inline'"],
//             scriptSrc: ["'self'"],
//             imgSrc: ["'self'", "data:", "http:", "https:"],
//             fontSrc: ["'self'"],
//             connectSrc: ["'self'"],
//           },
//         },
//   })
// );

// Database Connection
require("./src/configs/dbConnection")();

// HTTP Logging
if (process.env.NODE_ENV === "development") {
  app.use(require("morgan")("dev"));
}

// Middlewares
app.use(express.json({ limit: "1mb" }));

// CORS Configuration
const allowedOrigins =
  process.env.ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()) || [];
const corsOptions = {
  origin: allowedOrigins.length > 0 ? allowedOrigins : true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));

// Security Middlewares
app.use(require("./src/middlewares/rateLimiter").globalLimiter);
app.use(require("./src/middlewares/urlSecurity"));
app.use(require("./src/middlewares/queryHandler"));
app.use(require("./src/middlewares/sanitize"));
app.use(require("./src/middlewares/fileUploadSecurity"));
app.use(require("./src/middlewares/xssSanitize"));

// Static File Serving
const staticConfig = {
  maxAge: "1d",
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Frame-Options", "DENY");

    if (filePath.match(/\.(jpg|jpeg|png|gif|webp)$/)) {
      res.set("Cache-Control", "public, max-age=86400");
    }
  },
};

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), staticConfig)
);

app.use(
  "/api/v1/uploads",
  express.static(path.join(__dirname, "uploads"), staticConfig)
);

// Additional Middlewares
app.use(require("./src/middlewares/logger"));
app.use(require("./src/helpers/audit.helper").auditMiddleware);

// Routes
app.use("/api/v1", require("./src/routes"));

// Error Handling
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use(require("./src/middlewares/errorHandler"));

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
