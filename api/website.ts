import { withPerformance } from "./_lib/performance.js";
import { createWebsiteHandler } from "./_lib/website-handler.js";
export default withPerformance("recruitment", createWebsiteHandler());
