import { withPerformance } from "./_lib/performance.js";
import { createFinanceHandler } from "./_lib/finance-handler.js";
export default withPerformance("finance", createFinanceHandler());
