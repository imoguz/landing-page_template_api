"use strict";

const request = require("supertest");
const express = require("express");

const xssSanitize = require("../middlewares/xssSanitize");
const sanitize = require("../middlewares/sanitize");
const urlSecurity = require("../middlewares/urlSecurity");
const validate = require("../middlewares/validation");
const { Joi } = require("../middlewares/validation");

// Mock fileUploadSecurity
const fileUploadSecurity = (req, res, next) => {
  next();
};

const createTestApp = () => {
  const app = express();
  app.use(express.json());

  // Security middleware chain
  app.use(urlSecurity);
  app.use(sanitize);
  app.use(fileUploadSecurity);
  app.use(xssSanitize);

  // Error handling
  app.use((error, req, res, next) => {
    res.status(500).json({
      error: true,
      message: "Internal server error",
    });
  });

  // Test routes
  app.post("/test/xss", (req, res) => {
    res.json({
      body: req.body,
      message: "XSS test successful",
    });
  });

  app.get("/test/nosql/:id", (req, res) => {
    const queryToUse = req.sanitizedQuery || req.query;
    res.json({
      params: req.params,
      query: queryToUse,
    });
  });

  app.get("/test/security-check", (req, res) => {
    const queryToUse = req.sanitizedQuery || req.query;
    res.json({
      security: "ok",
      query: queryToUse,
    });
  });

  app.post(
    "/test/validation",
    validate(
      Joi.object({
        name: Joi.string().required().noXss(),
        email: Joi.string().email().required(),
      })
    ),
    (req, res) => {
      res.json({ valid: true, data: req.body });
    }
  );

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: "Route not found", path: req.path });
  });

  return app;
};

describe("Security Middleware Tests", () => {
  let app;

  beforeAll(() => {
    app = createTestApp();
  });

  jest.setTimeout(10000);

  describe("XSS Protection", () => {
    test("should sanitize script tags in body", async () => {
      const maliciousInput = {
        name: '<script>alert("xss")</script>John',
        bio: '<div onload="malicious()">Content</div>',
        html: "<style>body{color:red}</style>",
      };

      const response = await request(app)
        .post("/test/xss")
        .send(maliciousInput)
        .expect(200);

      expect(response.body.body.name).not.toContain("<script>");
      expect(response.body.body.bio).not.toContain("onload");
      expect(response.body.body.html).not.toContain("<style>");
    });

    test("should sanitize nested objects", async () => {
      const nestedInput = {
        user: {
          profile: {
            description: "<script>alert(1)</script>Safe text",
          },
          settings: [
            { name: "<img src=x onerror=alert(1)>" },
            { value: "Normal text" },
          ],
        },
      };

      const response = await request(app)
        .post("/test/xss")
        .send(nestedInput)
        .expect(200);

      expect(response.body.body.user.profile.description).toBe("Safe text");
      expect(response.body.body.user.settings[0].name).not.toContain("onerror");
    });

    test("should allow safe HTML", async () => {
      const safeHtml = {
        content: "<p>Safe <strong>bold</strong> text</p>",
      };

      const response = await request(app)
        .post("/test/xss")
        .send(safeHtml)
        .expect(200);

      expect(response.body.body.content).toContain("<strong>");
    });
  });

  describe("NoSQL Injection Protection", () => {
    test("should handle $where operator", async () => {
      const response = await request(app).get("/test/nosql/123").query({
        $where: 'this.password == "test"',
      });

      if (response.status === 200) {
        expect(response.body.query.$where).toBeUndefined();
      } else {
        expect(response.status).toBe(400);
      }
    });

    test("should handle bracket notation", async () => {
      const response = await request(app).get("/test/nosql/123").query({
        "username[$ne]": "admin",
        "password[$regex]": ".*",
      });

      if (response.status === 200) {
        const queryStr = JSON.stringify(response.body.query);
        expect(queryStr).not.toContain("$ne");
        expect(queryStr).not.toContain("$regex");
      } else {
        expect(response.status).toBe(400);
      }
    });

    test("should allow safe queries", async () => {
      const response = await request(app)
        .get("/test/nosql/123")
        .query({
          status: "active",
          category: "technology",
        })
        .expect(200);

      expect(response.body.query.status).toBe("active");
      expect(response.body.query.category).toBe("technology");
    });
  });

  describe("URL Security", () => {
    test("should block javascript URLs", async () => {
      const response = await request(app)
        .get("/test/security-check")
        .query({ redirect: "javascript:alert(1)" });

      if (response.status === 400) {
        expect(response.body.error).toBe(true);
      } else {
        expect(response.status).toBe(200);
        expect(response.body.query.redirect).toBeUndefined();
      }
    });

    test("should allow normal URLs", async () => {
      const response = await request(app)
        .get("/test/security-check")
        .query({
          url: "https://example.com",
        })
        .expect(200);

      expect(response.body.query.url).toBe("https://example.com");
    });
  });

  describe("Input Validation", () => {
    test("should reject XSS in validated fields", async () => {
      const response = await request(app).post("/test/validation").send({
        name: "<script>alert(1)</script>",
        email: "test@example.com",
      });

      expect(response.status).toBe(400);
    });

    test("should accept valid input", async () => {
      const response = await request(app)
        .post("/test/validation")
        .send({
          name: "John Doe",
          email: "john@example.com",
        })
        .expect(200);

      expect(response.body.valid).toBe(true);
    });
  });
});

module.exports = { createTestApp };
