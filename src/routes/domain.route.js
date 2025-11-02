"use strict";

const router = require("express").Router();
const Project = require("../models/project.model");

router.get("/resolve", async (req, res) => {
  try {
    const { domain } = req.query;
    if (!domain)
      return res.status(400).json({ error: "Domain query is required" });

    const project = await Project.findOne({
      domain: domain.toLowerCase(),
      isPublished: true,
    }).select("slug domain");

    if (!project)
      return res.status(404).json({ error: "No project found for domain" });

    res.json({ slug: project.slug });
  } catch (err) {
    console.error("Domain resolve error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/projects/domain/:domain", async (req, res) => {
  try {
    const { domain } = req.params;

    const project = await Project.findOne({
      $or: [
        { domain: domain },
        { domain: { $regex: new RegExp(domain, "i") } },
      ],
      isPublished: true,
    })
      .populate("sections")
      .select("-__v -createdAt -updatedAt");

    if (!project) {
      return res.status(404).json({
        success: false,
        error: "Project not found for this domain",
      });
    }

    res.json({
      success: true,
      data: project,
    });
  } catch (error) {
    console.error("Domain project fetch error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

module.exports = router;
