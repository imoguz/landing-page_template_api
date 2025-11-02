"use strict";

const mongoose = require("mongoose");
const sanitizeHtml = require("sanitize-html");
const Project = require("../models/project.model");
const { createAuditLog } = require("../helpers/audit.helper");
const SectionTemplate = require("../models/sectionTemplate.model");
const fileStorage = require("../helpers/fileStorage");
const { processImages } = require("../helpers/imageProcessor");
const { extractImageUrls } = require("../helpers/extractImageUrls");

// Domain validation function
const validateDomain = (domain) => {
  if (!domain || domain.trim() === "") return true;
  return /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(domain);
};

// Slug validation function
const validateSlug = (slug) => {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
};

// HTML sanitize configuration
const sanitizeConfig = {
  allowedTags: ["b", "i", "em", "strong", "a", "p", "br", "ul", "ol", "li"],
  allowedAttributes: {
    a: ["href", "target", "rel"],
  },
  allowedSchemes: ["http", "https"],
};

// Safe sanitize function
const safeSanitize = (input) => {
  if (typeof input !== "string") return input;
  return sanitizeHtml(input.trim(), sanitizeConfig);
};

// Parse scripts from FormData function
const parseScriptsFromFormData = (body) => {
  if (body.scripts && typeof body.scripts === "object") {
    return body.scripts;
  }

  if (body.scripts && typeof body.scripts === "string") {
    try {
      return JSON.parse(body.scripts);
    } catch (error) {
      console.warn("Failed to parse scripts JSON:", error);
      return {};
    }
  }

  const scriptsData = {};
  if (body["scripts[head]"] !== undefined) {
    scriptsData.head = body["scripts[head]"];
  }
  if (body["scripts[bodyStart]"] !== undefined) {
    scriptsData.bodyStart = body["scripts[bodyStart]"];
  }
  if (body["scripts[bodyEnd]"] !== undefined) {
    scriptsData.bodyEnd = body["scripts[bodyEnd]"];
  }

  return Object.keys(scriptsData).length > 0 ? scriptsData : {};
};

module.exports = {
  createProject: async (req, res) => {
    try {
      const { title, slug, description, domain } = req.body;
      const scripts = parseScriptsFromFormData(req.body);

      if (domain && !validateDomain(domain)) {
        return res.status(400).json({
          error: "Invalid domain format.",
        });
      }

      if (!validateSlug(slug)) {
        return res.status(400).json({
          error:
            "Invalid slug format. Use only lowercase letters, numbers, and hyphens.",
        });
      }

      const cleanSlug = safeSanitize(slug).toLowerCase();
      const existingProject = await Project.findOne({
        slug: cleanSlug,
      });

      if (existingProject) {
        return res.status(409).json({
          error: "A project with this slug already exists.",
        });
      }

      let imageUrl = null;

      if (req.file) {
        try {
          imageUrl = await fileStorage.uploadFile(
            req.file.buffer,
            safeSanitize(req.file.originalname),
            req.file.mimetype,
            true
          );
        } catch (fileError) {
          return res.status(400).json({
            error: fileError.message,
          });
        }
      }

      const project = await Project.create({
        title: safeSanitize(title),
        slug: cleanSlug,
        description: description ? safeSanitize(description) : "",
        domain: domain ? safeSanitize(domain) : undefined,
        scripts: scripts,
        image: imageUrl ? { url: imageUrl } : null,
        createdBy: req.user?._id,
      });

      res.status(201).json(project);
    } catch (err) {
      console.error("Create project error:", err);
      // Duplicate key error
      if (err.code === 11000) {
        return res.status(409).json({
          error: "A project with this slug already exists.",
        });
      }

      res.status(500).json({ error: "Failed to create project" });
    }
  },

  listProjects: async (req, res) => {
    try {
      const projects = await Project.find()
        .select(
          "title slug description domain scripts isPublished image createdAt updatedAt sections._id"
        )
        .sort({ updatedAt: -1 });

      const formattedProjects = projects.map((project) => ({
        _id: project._id,
        title: project.title,
        slug: project.slug,
        description: project.description,
        image: project.image,
        domain: project.domain,
        scripts: project.scripts,
        isPublished: project.isPublished,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        sectionCount: project.sections ? project.sections.length : 0,
      }));

      res.json({ data: formattedProjects });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  },

  getProject: async (req, res) => {
    try {
      const project = await Project.findById(req.params.id).populate(
        "sections.template",
        "name slug description icon"
      );

      if (!project) return res.status(404).json({ error: "Project not found" });
      res.json({ data: project });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  },

  getProjectBySlug: async (req, res) => {
    try {
      const { slug } = req.params;

      const project = await Project.findOne({ slug }).populate(
        "sections.template",
        "name slug description icon"
      );

      if (!project) return res.status(404).json({ error: "Project not found" });

      res.json({ data: project });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  },

  updateProject: async (req, res) => {
    try {
      const removeImage = req.body.removeImage;
      const body = req.body || {};
      const { title, slug, description, domain } = body;
      const scripts = parseScriptsFromFormData(req.body);
      const projectId = req.params.id;

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const updates = {};

      // Domain validation and update
      if (domain !== undefined) {
        if (domain && !validateDomain(domain)) {
          return res.status(400).json({
            error: "Invalid domain format.",
          });
        }
        updates.domain = domain ? safeSanitize(domain) : null;
      }

      // Scripts update
      if (Object.keys(scripts).length > 0 || body.scripts === "") {
        updates.scripts = scripts;
      }

      // Update only provided fields
      if (title !== undefined) updates.title = safeSanitize(title);
      if (slug !== undefined) {
        const cleanSlug = safeSanitize(slug).toLowerCase();

        if (!validateSlug(cleanSlug)) {
          return res.status(400).json({
            error: "Invalid slug format.",
          });
        }

        const existingProject = await Project.findOne({
          slug: cleanSlug,
          _id: { $ne: projectId },
        });

        if (existingProject) {
          return res.status(409).json({
            error: "A project with this slug already exists.",
          });
        }

        updates.slug = cleanSlug;
      }
      if (description !== undefined) {
        updates.description = safeSanitize(description);
      }

      const shouldRemoveImage = removeImage === "true" || removeImage === true;

      if (shouldRemoveImage) {
        if (project.image?.url) {
          await fileStorage.deleteFileByUrl(project.image.url);
          console.log("Deleted image file by URL:", project.image.url);
        }
        updates.image = null;
      } else if (req.file) {
        if (project.image?.url) {
          await fileStorage.deleteFileByUrl(project.image.url);
        }

        const imageUrl = await fileStorage.uploadFile(
          req.file.buffer,
          safeSanitize(req.file.originalname),
          req.file.mimetype,
          true
        );

        updates.image = {
          url: imageUrl,
        };
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({
          error: "No valid fields to update",
        });
      }

      const updatedProject = await Project.findByIdAndUpdate(
        projectId,
        updates,
        { new: true, runValidators: true }
      ).populate("sections.template", "name slug description icon");

      res.json({
        success: true,
        data: updatedProject,
      });
    } catch (err) {
      console.error("Update project error:", err);

      // Duplicate key error
      if (err.code === 11000) {
        return res.status(409).json({
          error: "A project with this slug already exists.",
        });
      }

      // Validation error
      if (err.name === "ValidationError") {
        return res.status(400).json({
          error: "Validation failed",
          details: err.errors,
        });
      }

      res.status(500).json({
        error: "Failed to update project",
        message: err.message,
      });
    }
  },

  deleteProject: async (req, res) => {
    try {
      const project = await Project.findById(req.params.id);

      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      // Delete project image
      if (project.image?.url) {
        await fileStorage.deleteFileByUrl(project.image.url);
      }

      // Delete all images in the sections of the project
      if (Array.isArray(project.sections) && project.sections.length > 0) {
        const allSectionImages = extractImageUrls(project.sections);

        for (const url of allSectionImages) {
          try {
            await fileStorage.deleteFileByUrl(url);
          } catch (err) {
            console.warn(`Failed to delete section image: ${url}`, err.message);
          }
        }
      }

      await project.deleteOne();

      res.json({ message: "Project deleted successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete project" });
    }
  },

  addSection: async (req, res) => {
    try {
      const { template, title = "", data = {} } = req.body;

      const templateExists = await SectionTemplate.findOne({
        _id: template,
        isActive: true,
      });

      if (!templateExists) {
        return res.status(400).json({
          error: "Invalid template or template is not active",
        });
      }

      const project = await Project.findById(req.params.id);
      if (!project) return res.status(404).json({ error: "Project not found" });

      const sectionId = new mongoose.Types.ObjectId();
      const order = project.sections.length;
      const section = {
        _id: sectionId,
        template,
        title: safeSanitize(title),
        data,
        order,
      };

      project.sections.push(section);
      await project.save();
      await project.populate("sections.template", "name slug description icon");

      res.status(201).json({
        data: project.sections.id(sectionId),
      });
    } catch (err) {
      console.error(err);
      res.status(400).json({ error: err.message });
    }
  },

  updateSection: async (req, res) => {
    try {
      const { id: projectId, sectionId } = req.params;
      const { isActive, title } = req.body;
      let { data } = req.body;
      if (data === undefined || data === null) {
        data = {};
      }

      // Parse JSON if string
      if (typeof data === "string") {
        try {
          data = data.trim() === "" ? {} : JSON.parse(data);
        } catch (err) {}
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const section = project.sections.id(sectionId);
      if (!section) {
        return res.status(404).json({ error: "Section not found" });
      }

      const oldImages = extractImageUrls(section.data);

      const processedData = await processImages({
        data,
        files: req.files || [],
        fileStorage,
      });
      console.log("processedData", processedData);
      // Update section
      if (isActive !== undefined) section.isActive = Boolean(isActive);
      if (title !== undefined) section.title = title;

      if (processedData !== undefined) {
        try {
          if (JSON.stringify(processedData).length > 500000) {
            return res.status(400).json({
              error: "Section data too large. Maximum 500KB allowed.",
            });
          }
        } catch {
          // Continue if size check fails
        }
        section.data = processedData;
      }

      await project.save();

      // delete unused images
      const newImages = extractImageUrls(processedData);
      const deleted = oldImages.filter((url) => !newImages.includes(url));

      for (const url of deleted) {
        await fileStorage.deleteFileByUrl(url);
      }

      await project.populate("sections.template", "name slug description icon");

      res.json({ data: project.sections.id(sectionId) });
    } catch (err) {
      console.error("Update section error:", err);

      if (err.message.includes("Invalid file type")) {
        return res.status(400).json({ error: err.message });
      }

      res.status(400).json({ error: err.message });
    }
  },

  deleteSection: async (req, res) => {
    try {
      const { id: projectId, sectionId } = req.params;
      const project = await Project.findById(projectId);
      if (!project) return res.status(404).json({ error: "Project not found" });

      const section = project.sections.id(sectionId);
      if (!section) return res.status(404).json({ error: "Section not found" });

      // Delete images
      const sectionImages = extractImageUrls(section.data);
      for (const url of sectionImages) {
        await fileStorage.deleteFileByUrl(url);
      }

      project.sections.pull({ _id: sectionId });

      // Reindex order
      project.sections.forEach((sec, idx) => {
        sec.order = idx;
      });

      await project.save();
      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  },

  reorderSections: async (req, res) => {
    try {
      const { id } = req.params;
      const { order } = req.body;

      if (!Array.isArray(order)) {
        return res.status(400).json({ error: "order must be an array" });
      }

      const project = await Project.findById(id);
      if (!project) return res.status(404).json({ error: "Project not found" });

      const map = {};
      project.sections.forEach((sec) => {
        map[sec._id.toString()] = sec.toObject();
      });

      const newSections = [];
      order.forEach((sid, idx) => {
        if (map[sid]) {
          const sec = map[sid];
          sec.order = idx;
          newSections.push(sec);
          delete map[sid];
        }
      });

      Object.values(map).forEach((sec) => {
        sec.order = newSections.length;
        newSections.push(sec);
      });

      project.sections = newSections;
      await project.save();
      await project.populate("sections.template", "name slug description icon");

      res.json({ data: project.sections });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  },
};
