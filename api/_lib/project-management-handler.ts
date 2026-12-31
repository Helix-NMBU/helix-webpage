import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createBomWeightServices } from "./bom-weight-service.js";
import { bearer } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";
import { createDriveFilesService } from "./drive-files-service.js";
import { createComponentFeedbackService } from "./component-feedback-service.js";
import { createLastYearService } from "./component-last-year-service.js";
import { createComponentFilesService } from "./component-files-service.js";
import { createProjectComponentsService } from "./project-components-service.js";
import { createBomProjectServices } from "./bom-project-service.js";
import { createTestingService } from "./bom-testing-service.js";
import { createStockService } from "./bom-stock-service.js";
import { createInventoryService } from "./inventory-service.js";
import { createScheduleService } from "./schedule-service.js";
import { createSupplyService } from "./bom-supply-service.js";
import { createBomServices } from "./bom-service.js";
import { inProjectTransaction, neonProjectDependencies, neonProjectServices, type ProjectServices } from "./project-management-service.js";
import { createCostingService } from "./bom-costing-service.js";
import { createTaskCommentsService } from "./task-comments-service.js";
import { createVehicleCatalogServices } from "./vehicle-catalog-service.js";

function checkPostSize(req: VercelRequest, maxBytes: number) {
  if (req.method !== "POST") return;
  if (Number(req.headers["content-length"] ?? 0) > maxBytes ||
      Buffer.byteLength(JSON.stringify(req.body ?? null)) > maxBytes) {
    throw new MemberCvError(413, "This request is too large.");
  }
}

export function createProjectHandler(
  getServices: () => ProjectServices = neonProjectServices,
  getVehicleCatalogServices = () => createVehicleCatalogServices(neonProjectDependencies()),
  getBomServices = () => createBomServices({ ...neonProjectDependencies(), transaction: inProjectTransaction }),
  getBomProjectServices = () => createBomProjectServices({ ...neonProjectDependencies(), transaction: inProjectTransaction }),
  getTestingService = () => createTestingService({ ...neonProjectDependencies(), transaction: inProjectTransaction }),
  getTaskComments = () => createTaskCommentsService(neonProjectDependencies()),
) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed." });
    }
    try {
      const token = bearer(req.headers.authorization);
      const { view, projectId } = req.query ?? {};
      if (view === "task-comments") {
        checkPostSize(req, 20000);
        const comments = getTaskComments();
        return res.status(200).json(await comments(token, req.query.taskId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "drive-files") {
        checkPostSize(req, 10000);
        const files = createDriveFilesService(neonProjectDependencies());
        return res.status(200).json(await files(token, { projectId, taskId: req.query.taskId }, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "components" || view === "my-components") {
        checkPostSize(req, 300000);
        const components = createProjectComponentsService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        if (view === "my-components") {
          if (req.method !== "GET") throw new MemberCvError(405, "Method not allowed.");
          return res.status(200).json(await components.mine(token));
        }
        return res.status(200).json(await components.project(token, projectId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "component-feedback") {
        checkPostSize(req, 20000);
        const feedback = createComponentFeedbackService(neonProjectDependencies());
        return res.status(200).json(await feedback(token, req.query.componentId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "component-last-year") {
        checkPostSize(req, 20000);
        const lastYear = createLastYearService(neonProjectDependencies());
        return res.status(200).json(await lastYear(token, req.query.componentId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "component-files") {
        checkPostSize(req, 10000);
        const files = createComponentFilesService(neonProjectDependencies());
        return res.status(200).json(await files(token, req.query.componentId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "schedule") {
        checkPostSize(req, 20000);
        const schedule = createScheduleService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        return res.status(200).json(await schedule(token, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "inventory") {
        checkPostSize(req, 500000);
        const inventory = createInventoryService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        return res.status(200).json(await inventory(token, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "bom-projects") {
        checkPostSize(req, 10000);
        const links = getBomProjectServices();
        return res.status(200).json(req.method === "GET" ? await links.load(token, projectId) : await links.save(token, projectId, req.body));
      }
      if (view === "bom-weight") {
        checkPostSize(req, 10000);
        const weights = createBomWeightServices({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        return res.status(200).json(req.method === "GET" ? await weights.load(token, req.query.buildId) : await weights.save(token, req.query.buildId, req.body));
      }
      if (view === "bom-supply" || view === "bom-stock" || view === "bom-testing") {
        checkPostSize(req, 10000);
        if (view === "bom-testing") {
          const testing = getTestingService();
          return res.status(200).json(await testing(token, req.query.buildId, req.method === "POST" ? req.body ?? null : undefined));
        }
        if (view === "bom-stock") {
          const stock = createStockService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
          return res.status(200).json(await stock(token, req.query.buildId, req.method === "POST" ? req.body ?? null : undefined));
        }
        const supply = createSupplyService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        return res.status(200).json(await supply(token, projectId, req.query.placementId, req.method === "POST" ? req.body ?? null : undefined));
      }
      if (view === "bom") {
        checkPostSize(req, 10000);
        const bom = getBomServices();
        return res.status(200).json(req.method === "GET" ? await bom.load(token) : await bom.save(token, req.body));
      }
      if (view === "bom-costing") {
        checkPostSize(req, 150000);
        const costing = createCostingService({ ...neonProjectDependencies(), transaction: inProjectTransaction });
        const result = await costing(token, req.query.buildId, req.query.reportId, req.method === "POST" ? req.body ?? null : undefined);
        return res.status(200).json(result);
      }
      if (view === "vehicle-catalog" || view === "vehicle-scope") {
        if (req.method === "POST" && Number(req.headers["content-length"] ?? 0) > 10000) throw new MemberCvError(413, "This request is too large.");
        const catalog = getVehicleCatalogServices();
        const result = view === "vehicle-catalog"
          ? req.method === "GET" ? await catalog.load(token) : await catalog.save(token, req.body)
          : req.method === "GET" ? await catalog.loadProject(token, projectId) : await catalog.saveProject(token, projectId, req.body);
        return res.status(200).json(result);
      }
      if (req.method === "POST" && Number(req.headers["content-length"] ?? 0) > (req.body?.action === "save_project" ? 64000 : 20000)) throw new MemberCvError(413, "This request is too large.");
      const services = getServices();
      const result = req.method === "GET" ? await services.load(token) : await services.mutate(token, req.body);
      return res.status(200).json(result);
    } catch (error) {
      return res.status(error instanceof MemberCvError ? error.status : 503).json({
        error: error instanceof MemberCvError ? error.message : "Project management is temporarily unavailable. Try again.",
      });
    }
  };
}
