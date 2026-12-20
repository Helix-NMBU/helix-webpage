import { RecordTransfer } from "./RecordTransfer";
import { exportView, importRecords, templates } from "./directory-csv";
import type { Kind, Column, Row } from "./directory-model";
import type { DirectoryActions } from "./DirectoryProperty";
import type { PipelineData } from "./types";
export function DirectoryTransfer({
  kind,
  rows,
  visible,
  actions,
  data,
}: {
  kind: Kind;
  rows: Row[];
  visible: Column[];
  actions: DirectoryActions;
  data: PipelineData;
}) {
  const title = kind === "company" ? "companies" : "contacts";
  return (
    <RecordTransfer
      kind={kind}
      title={title}
      template={templates[kind]}
      description={
        kind === "company"
          ? "Each new company needs a unique name."
          : "Include a name, email and existing company name for each person."
      }
      parse={(source) => importRecords(source, kind, data)}
      preview={(r) => (
        <>
          {r.name} <span className="text-muted-foreground">{"email" in r ? r.email : r.domain}</span>
        </>
      )}
      saveRecord={(record) =>
        "organizationId" in record ? actions.repo.saveContact(record) : actions.repo.saveCompany(record)
      }
      refresh={actions.refresh}
      onDenied={actions.onDenied}
      exportCsv={rows.length ? () => exportView(rows, visible, data.seasons) : undefined}
    />
  );
}
