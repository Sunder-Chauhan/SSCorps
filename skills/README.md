# Skills

**Document ID:** SSC-SKL-001  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 5 / `M4`, not approved)

A skill is a versioned, reviewed procedure an AI employee may follow (for example "write a migration", "draft a release note"). Skills are knowledge, not authority: they never grant tools, data scope or approval rights. Those come only from the employee spec and the PDP ([SSC-ARC-001](../TECHNICAL-ARCHITECTURE.md)).

Layout: one folder per skill, `skills/<skill-id>/SKILL.md`, with front matter `id`, `version`, `owner_role`, `required_tools[]` and `review_status`. A skill is usable only after review by its owner role and independent verification, following the knowledge governance in [SSC-KNW-001](../KNOWLEDGE-ARCHITECTURE.md).

Phase 5 creates the structure only. First skills arrive with the Phase 6 department leads.
