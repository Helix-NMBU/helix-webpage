import { useCallback } from "react";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";

const nb: Record<string, string> = {
  "Weight": "Vekt",
  "Build weight": "Bilens vekt",
  "Target": "Mål",
  "Current": "Nåværende",
  "Variance": "Avvik",
  "Measured": "Målt",
  "Estimated": "Anslått",
  "Unknown": "Ukjent",
  "Coverage": "Dekning",
  "{count} unmeasured": "{count} uten måling",
  "Coverage counts placements with no children. A measured assembly covers its contents. Estimates use target weights where measurements are missing.":
    "Dekningen teller plasseringer uten underdeler. En målt sammenstilling dekker innholdet sitt. Anslag bruker målvekten når målinger mangler.",
  "Edit weight · {name} · {id}": "Rediger vekt · {name} · {id}",
  "Edit weight": "Rediger vekt",
  "Mass unit": "Måleenhet",
  "Target weight": "Målvekt",
  "Measured weight": "Målt vekt",
  "Per {unit} for all uses of this revision in this build. Leave a field blank to clear it.":
    "Per {unit} for alle plasseringer av denne revisjonen i denne bilen. La et felt stå tomt for å fjerne verdien.",
  "Check the weight fields.": "Sjekk vektfeltene.",
  "Enter a non-negative weight to the nearest milligram or leave the field blank.":
    "Oppgi en vekt på minst null til nærmeste milligram, eller la feltet stå tomt.",
  "Could not save weights": "Kunne ikke lagre vektene",
  "Could not load weights": "Kunne ikke hente vektene",
  "This build is no longer available.": "Denne bilen er ikke lenger tilgjengelig.",
  "The build or its weights changed. Reload before saving.": "Bilen eller vektene er endret. Last inn på nytt før du lagrer.",
  "Editing requires access to every branch using this revision and unit.": "Redigering krever tilgang til alle grenene som bruker denne revisjonen og enheten.",
  "Saved target": "Lagret målvekt",
  "Saved measurement": "Lagret måling",
};

export function useWeightText() {
  const { language, t } = useMemberLanguage();
  return useCallback((key: string, values?: Record<string, string | number>) =>
    t(language === "nb" ? nb[key] ?? key : key, values), [language, t]);
}
