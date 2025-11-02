"use strict";

const Project = require("../models/project.model");

const validateSlug = (slug) => {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
};

const sanitizeProject = (project) => {
  if (!project) return null;

  return {
    _id: project._id,
    title: project.title,
    slug: project.slug,
    description: project.description,
    image: project.image,
    domain: project.domain,
    scripts: project.scripts,
    sections: (project.sections || [])
      .filter((section) => section.isActive)
      .sort((a, b) => a.order - b.order)
      .map((section) => ({
        _id: section._id,
        title: section.title,
        order: section.order,
        isActive: section.isActive,
        template: section.template
          ? {
              _id: section.template._id,
              name: section.template.name,
              slug: section.template.slug,
              description: section.template.description,
              icon: section.template.icon,
            }
          : null,
        data: section.data || {},
      })),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
};

module.exports = {
  getPublishedProjectBySlug: async (req, res) => {
    try {
      const { slug } = req.params;

      if (!validateSlug(slug)) {
        return res.status(400).json({
          success: false,
          error: "Invalid slug format.",
        });
      }

      const project = await Project.findOne({
        slug: slug.toLowerCase(),
        isPublished: true,
      }).populate("sections.template", "name slug description icon");

      if (!project) {
        return res.status(404).json({
          success: false,
          error: "Project not found or not published",
        });
      }

      const sanitizedProject = sanitizeProject(project);
      res.json({
        success: true,
        data: sanitizedProject,
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: "Server error",
      });
    }
  },

  getAllPublishedProjects: async (req, res) => {
    try {
      const projects = await Project.find({
        isPublished: true,
      })
        .populate("sections.template", "name slug description icon")
        .select(
          "title slug description image domain scripts sections createdAt updatedAt"
        )
        .sort({ updatedAt: -1 })
        .lean();

      const sanitizedProjects = projects
        .map((project) => sanitizeProject(project))
        .filter((project) => project !== null);

      res.json({
        success: true,
        data: sanitizedProjects,
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: "Server error",
      });
    }
  },
};
