import { withPerformance } from "./_lib/performance.js";
import { createMemberAccessHandler } from "./_lib/member-access-handler.js";
export default withPerformance("access", createMemberAccessHandler());
