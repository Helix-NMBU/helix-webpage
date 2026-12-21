import { ProjectRequestError } from "../../ProjectManagement/repository";
import { localBomRequest } from "../local-repository";
import { BomError } from "../model";
import { buildWeights, updateWeight, withWeight, type Weight, type WeightChange } from "./model";

export async function localWeights(buildId: string, change?: WeightChange) {
  return navigator.locks.request("helix-local-bom-weights", async () => {
    const data = await localBomRequest();
    const key = "helix-local-bom-weights-v1:" + data.season + ":" + buildId;
    const rows: Weight[] = JSON.parse(localStorage.getItem(key) ?? "[]");
    try {
      const current = buildWeights(data, buildId, rows);
      if (!change) return current;
      const next = updateWeight(data, current, change);
      localStorage.setItem(key, JSON.stringify(withWeight({ ...current, records: rows }, next).records));
      return withWeight(current, next);
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
